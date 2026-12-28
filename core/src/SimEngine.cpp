#include "hive/SimEngine.hpp"
#include <stdexcept>
#include <algorithm>
#include <chrono>
#include <cmath>
#include "hive/SpatialPartition.hpp"
namespace hive {

namespace {

DroneState stripTrail(const DroneState& src) {
    DroneState dst;
    dst.id = src.id;
    dst.position = src.position;
    dst.velocity = src.velocity;
    dst.acceleration = src.acceleration;
    dst.orientation = src.orientation;
    dst.role = src.role;
    dst.leaderId = src.leaderId;
    dst.battery = src.battery;
    dst.state = src.state;
    dst.isAlive = src.isAlive;
    dst.motorFailed = src.motorFailed;
    dst.gpsFailed = src.gpsFailed;
    dst.sensorsFailed = src.sensorsFailed;
    dst.batteryDegradeRate = src.batteryDegradeRate;
    return dst;
}

} // namespace

SimEngine::SimEngine(const Environment& env)
    : m_environment(env), m_metrics(std::make_shared<Metrics>()) {
}

void SimEngine::addAgent(std::unique_ptr<DroneAgent> agent) {
    if (!agent) {
        throw std::invalid_argument("Cannot add null agent to SimEngine");
    }
    agent->setMetrics(m_metrics);
    if (m_deterministicSeed.has_value()) {
        agent->setSeed(*m_deterministicSeed + agent->getState().id);
    }
    if (m_peerBus) {
        agent->setMessageBus(m_peerBus.get());
    }
    m_agents.push_back(std::move(agent));
}

void SimEngine::removeAgent(uint32_t agentId) {
    m_agents.erase(
        std::remove_if(m_agents.begin(), m_agents.end(),
            [agentId](const std::unique_ptr<DroneAgent>& agent) {
                return agent->getState().id == agentId;
            }),
        m_agents.end()
    );
}

void SimEngine::tick(double dt) {
    auto tickStart = std::chrono::high_resolution_clock::now();

    // Gather lightweight peer states (without trails) for SpatialPartition
    std::vector<DroneState> allStates;
    allStates.reserve(m_agents.size());
    for (const auto& agent : m_agents) {
        allStates.push_back(stripTrail(agent->getState()));
    }

    SpatialPartition partition(60.0); // 60m baseline sensing/separation radius (HIVE_RULES.md §7)
    partition.build(allStates);

    // Tick each agent
    for (auto& agent : m_agents) {
        // Exclude the agent itself from its peer list, only query nearby drones
        std::vector<DroneState> nearby = partition.getNearbyDrones(agent->getState().position, 60.0);
        std::vector<DroneState> peers;
        peers.reserve(nearby.size());
        for (const auto& state : nearby) {
            if (state.id != agent->getState().id) {
                peers.push_back(state);
            }
        }
        
        agent->tick(dt, peers, m_environment);
    }

    // Metrics updates
    if (m_metrics) {
        m_metrics->setActiveDrones(static_cast<uint32_t>(m_agents.size()));

        double totalBattery = 0.0;
        std::set<std::pair<uint32_t, uint32_t>> currentCollisions;

        for (size_t i = 0; i < m_agents.size(); ++i) {
            totalBattery += m_agents[i]->getState().battery;
        }

        // Check collisions (O(N) using SpatialPartition)
        auto collisions = partition.getCollisions(0.5); // Collision threshold
        for (const auto& pair : collisions) {
            currentCollisions.insert(pair);
            if (m_collidingPairs.find(pair) == m_collidingPairs.end()) {
                m_metrics->incrementCollisions(); // edge-trigger
            }
        }
        m_collidingPairs = std::move(currentCollisions);

        if (!m_agents.empty()) {
            m_metrics->setAverageBattery(totalBattery / m_agents.size());
            
            // Basic coverage estimation: number of active drones / total possible area
            // Since environment dimensions aren't explicitly bounding drones strictly,
            // we will approximate coverage as 1 grid unit (100 sqm) per drone up to 100%
            // In a real system this would map drone positions to a grid.
            double expectedCoverageArea = m_agents.size() * 100.0; // Assume each drone covers 10x10m
            auto bounds = m_environment.getBounds();
            double envArea = (bounds.xMax - bounds.xMin) * (bounds.yMax - bounds.yMin);
            double coverage = envArea > 0 ? (expectedCoverageArea / envArea) * 100.0 : 0.0;
            if (coverage > 100.0) coverage = 100.0;
            m_metrics->setCoveragePercentage(coverage);
        } else {
            m_metrics->setAverageBattery(0.0);
            m_metrics->setCoveragePercentage(0.0);
        }

        auto tickEnd = std::chrono::high_resolution_clock::now();
        std::chrono::duration<double, std::milli> durationMs = tickEnd - tickStart;
        m_metrics->addTickDuration(durationMs.count());
    }

    if (m_recorder) {
        // We need all current states. We already have them at the start of the tick, 
        // but we should probably record the state *after* the tick completes.
        std::vector<DroneState> currentStates;
        currentStates.reserve(m_agents.size());
        for (const auto& agent : m_agents) {
            currentStates.push_back(agent->getState());
        }
        
        uint64_t currentTick = 0;
        if (m_metrics) currentTick = m_metrics->getTickCount();
        
        // Use currentTick * dt for timestamp simulation
        m_recorder->recordFrame(currentTick, currentTick * dt, currentStates);
    }
}

void SimEngine::killDrone(uint32_t droneId) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->kill();
            break;
        }
    }
}

void SimEngine::killLeader() {
    for (auto& agent : m_agents) {
        if (agent->getState().role == DroneRole::LEADER && agent->getState().isAlive) {
            agent->kill();
            break;
        }
    }
}

void SimEngine::failMotor(uint32_t droneId) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->failMotor();
            break;
        }
    }
}

void SimEngine::degradeBattery(uint32_t droneId, double multiplier) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->degradeBattery(multiplier);
            break;
        }
    }
}

void SimEngine::failGPS(uint32_t droneId) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->failGPS();
            break;
        }
    }
}

void SimEngine::failSensors(uint32_t droneId) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->failSensors();
            break;
        }
    }
}

void SimEngine::clearAllFaults() {
    for (auto& agent : m_agents) {
        agent->clearFaults();
    }
    m_collidingPairs.clear();
}

void SimEngine::setAgentWaypoint(uint32_t droneId, const Vec3& waypoint) {
    for (auto& agent : m_agents) {
        if (agent->getState().id == droneId) {
            agent->setWaypoint(waypoint);
            break;
        }
    }
}

void SimEngine::setDeterministicSeed(uint64_t seed) {
    m_deterministicSeed = seed;
    for (auto& agent : m_agents) {
        agent->setSeed(seed + agent->getState().id);
    }
}

void SimEngine::setPeerBus(std::shared_ptr<MessageBus> bus) {
    m_peerBus = std::move(bus);
    for (auto& agent : m_agents) {
        agent->setMessageBus(m_peerBus.get());
    }
}

} // namespace hive
