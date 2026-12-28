#include "hive/DroneAgent.hpp"
#include "hive/Avoider.hpp"
#include "hive/Motion.hpp"
#include <optional>
#include <cstring>
#include <algorithm>

namespace hive {

DroneAgent::DroneAgent(uint32_t id, const Vec3& initialPosition) {
    m_state.id = id;
    m_state.position = initialPosition;
    m_waypoint = initialPosition;
}

void DroneAgent::setWaypoint(const Vec3& waypoint) {
    m_waypoint = waypoint;
}

void DroneAgent::tick(double dt, const std::vector<DroneState>& peers, const Environment& env) {
    m_currentTime += dt;
    
    // Battery drain (approximate)
    const WeatherState& weather = env.getWeatherState();
    m_state.battery -= 0.1 * m_state.batteryDegradeRate * weather.batteryMultiplier * dt;
    if (m_state.battery <= 0.0) {
        m_state.battery = 0.0;
        m_state.isAlive = false;
    }

    if (!m_state.isAlive) {
        // Dead drone just drifts/falls and stops communicating
        if (m_bus) {
            m_bus->receive(m_state.id); // flush queue
        }
        Vec3 desiredAcceleration(0, 0, 0);
        m_state = Motion::integrate(m_state, desiredAcceleration, dt, env);
        return;
    }

    // Fallback: If we don't have a bus, use the direct peers list, filtering out dead ones.
    std::vector<DroneState> activePeers;
    activePeers.reserve(peers.size());
    for (const auto& p : peers) {
        if (p.isAlive) {
            activePeers.push_back(p);
        }
    }
    
    if (m_bus) {
        // 1. Receive from bus
        std::vector<Message> msgs = m_bus->receive(m_state.id);
        for (const auto& msg : msgs) {
            if (msg.version != 1) {
                continue;
            }
            if (msg.type == MessageType::TAG_BEACON && msg.payload.size() >= 120) {
                DroneState state;
                size_t offset = 0;
                const uint8_t* data = msg.payload.data();
                
                std::memcpy(&state.id, data + offset, sizeof(uint32_t)); offset += 4;
                std::memcpy(&state.position, data + offset, sizeof(Vec3)); offset += 24;
                std::memcpy(&state.velocity, data + offset, sizeof(Vec3)); offset += 24;
                std::memcpy(&state.acceleration, data + offset, sizeof(Vec3)); offset += 24;
                std::memcpy(&state.orientation, data + offset, sizeof(Vec3)); offset += 24;
                
                uint32_t roleInt;
                std::memcpy(&roleInt, data + offset, sizeof(uint32_t)); offset += 4;
                state.role = static_cast<DroneRole>(roleInt);
                
                std::memcpy(&state.leaderId, data + offset, sizeof(uint32_t)); offset += 4;
                std::memcpy(&state.battery, data + offset, sizeof(double)); offset += 8;
                
                uint32_t stateInt;
                std::memcpy(&stateInt, data + offset, sizeof(uint32_t)); offset += 4;
                state.state = static_cast<BehavioralState>(stateInt);

                // Update cache
                bool found = false;
                for (auto& peer : m_peerCache) {
                    if (peer.state.id == state.id) {
                        found = true;
                        if (msg.sequence > 0 && peer.lastSequence >= msg.sequence) {
                            break;
                        }
                        peer.state = state;
                        peer.lastSeenTime = m_currentTime;
                        if (msg.sequence > 0) {
                            peer.lastSequence = msg.sequence;
                        }
                        break;
                    }
                }
                if (!found) {
                    m_peerCache.push_back({state, m_currentTime, msg.sequence});
                }
            }
        }
        
        // Evict stale peers (> 2 seconds)
        m_peerCache.erase(std::remove_if(m_peerCache.begin(), m_peerCache.end(),
            [this](const PeerInfo& p) { return m_currentTime - p.lastSeenTime > 2.0; }), 
            m_peerCache.end());
            
        activePeers.clear();
        for (const auto& p : m_peerCache) {
            activePeers.push_back(p.state);
        }
    }

    // --- SENSOR PERCEPTION ---
    DroneState perceivedSelf = m_sensors.perceiveSelf(m_state);
    PerceivedEnvironment perceivedEnv = m_sensors.perceiveEnvironment(m_state, activePeers, env);

    // 2. Coordinate using perceived state
    m_coordinator.receivePeerStates(perceivedEnv.peers);
    DroneState updatedRoleState = m_coordinator.update(perceivedSelf, dt);
    
    // Apply logical state changes (role, leader, behavioral state) back to true state
    m_state.role = updatedRoleState.role;
    m_state.leaderId = updatedRoleState.leaderId;
    m_state.state = updatedRoleState.state;

    // Target depends on role
    Vec3 targetPosition = m_waypoint;
    if (m_state.role == DroneRole::FOLLOWER) {
        std::optional<Vec3> followTarget = m_coordinator.getTargetPosition();
        if (followTarget.has_value()) {
            targetPosition = followTarget.value();
        }
    }

    // 3. Avoid based on perceived environment
    Vec3 desiredAcceleration(0, 0, 0);
    if (!m_state.motorFailed) {
        Vec3 steering = Avoider::computeSteering(perceivedSelf.position, targetPosition, perceivedEnv.peers, perceivedEnv.obstacles);
        
        // Scale normalized steering by max acceleration
        desiredAcceleration = steering * Motion::MAX_ACCELERATION;

        // Weather wind & extra drag damping (no-op for default CLEAR weather)
        desiredAcceleration = desiredAcceleration + weather.wind;
        if (weather.dragMultiplier != 1.0) {
            desiredAcceleration = desiredAcceleration - (m_state.velocity * ((weather.dragMultiplier - 1.0) * 0.5));
        }

        // Smooth radial repulsion from no-fly mission zones
        desiredAcceleration = desiredAcceleration + env.noFlyZoneRepulsion(perceivedSelf.position);
    }

    // 4. Integrate
    m_state = Motion::integrate(m_state, desiredAcceleration, dt, env);

    // Metrics tracking
    if (m_metrics) {
        if (m_state.state == BehavioralState::SEARCHING) {
            if (m_timeInSearch < 0.0) m_timeInSearch = 0.0;
            m_timeInSearch += dt;
        } else {
            if (m_timeInSearch > 0.0) {
                m_metrics->addRecoveryTime(m_timeInSearch);
                m_timeInSearch = -1.0;
            }
        }

        bool isLeader = (m_state.role == DroneRole::LEADER);
        if (isLeader && !m_wasLeader) {
            m_metrics->incrementLeaderChanges();
        }
        m_wasLeader = isLeader;
    }

    // 5. Broadcast
    if (m_bus) {
        Message outMsg;
        outMsg.version = 1;
        outMsg.senderId = m_state.id;
        outMsg.sequence = ++m_txSequence;
        outMsg.timestamp = m_currentTime;
        outMsg.type = MessageType::TAG_BEACON;
        
        // Serialize
        outMsg.payload.resize(120);
        uint8_t* data = outMsg.payload.data();
        size_t offset = 0;
        
        std::memcpy(data + offset, &m_state.id, sizeof(uint32_t)); offset += 4;
        std::memcpy(data + offset, &m_state.position, sizeof(Vec3)); offset += 24;
        std::memcpy(data + offset, &m_state.velocity, sizeof(Vec3)); offset += 24;
        std::memcpy(data + offset, &m_state.acceleration, sizeof(Vec3)); offset += 24;
        std::memcpy(data + offset, &m_state.orientation, sizeof(Vec3)); offset += 24;
        
        uint32_t roleInt = static_cast<uint32_t>(m_state.role);
        std::memcpy(data + offset, &roleInt, sizeof(uint32_t)); offset += 4;
        
        std::memcpy(data + offset, &m_state.leaderId, sizeof(uint32_t)); offset += 4;
        std::memcpy(data + offset, &m_state.battery, sizeof(double)); offset += 8;
        
        uint32_t stateInt = static_cast<uint32_t>(m_state.state);
        std::memcpy(data + offset, &stateInt, sizeof(uint32_t)); offset += 4;
        
        m_bus->send(outMsg);
        if (m_metrics) {
            m_metrics->incrementMessages();
        }
    }
}

} // namespace hive
