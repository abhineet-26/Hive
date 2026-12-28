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
    : m_environment(env), m_coverageGrid(env.getBounds(), 40, 40), m_metrics(std::make_shared<Metrics>()) {
}

void SimEngine::setEnvironment(const Environment& env) {
    m_environment = env;
    m_coverageGrid.setBounds(env.getBounds());
}

void SimEngine::addAgent(std::unique_ptr<DroneAgent> agent) {
    if (!agent) {
        throw std::invalid_argument("Cannot add null agent to SimEngine");
    }
    agent->setMetrics(m_metrics);
    if (m_deterministicSeed.has_value()) {
        agent->setSeed(*m_deterministicSeed + agent->getState().id);
    }
    agent->setSensorConfig(m_sensorConfig);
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

    // Tick each agent (reuse buffers to avoid per-agent heap allocations)
    std::vector<DroneState> peers;
    peers.reserve(32);
    for (auto& agent : m_agents) {
        peers.clear();
        if (!m_peerBus) {
            std::vector<DroneState> nearby = partition.getNearbyDrones(agent->getState().position, 60.0);
            const uint32_t selfId = agent->getState().id;
            for (auto& state : nearby) {
                if (state.id != selfId) {
                    peers.push_back(std::move(state));
                }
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
            const auto& st = m_agents[i]->getState();
            totalBattery += st.battery;
            if (st.isAlive) {
                m_coverageGrid.markVisited(st.position);
            }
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

        m_metrics->setCoverageCells(
            static_cast<uint32_t>(m_coverageGrid.getVisitedCells()),
            static_cast<uint32_t>(m_coverageGrid.getTotalCells())
        );
        m_metrics->setCoveragePercentage(m_coverageGrid.getCoveragePercentage());

        if (!m_agents.empty()) {
            m_metrics->setAverageBattery(totalBattery / m_agents.size());
        } else {
            m_metrics->setAverageBattery(0.0);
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

void SimEngine::setSensorConfig(const SensorConfig& config) {
    m_sensorConfig = config;
    m_sensorConfig.gpsNoise = std::max(0.0, m_sensorConfig.gpsNoise);
    m_sensorConfig.imuNoise = std::max(0.0, m_sensorConfig.imuNoise);
    m_sensorConfig.compassNoise = std::max(0.0, m_sensorConfig.compassNoise);
    m_sensorConfig.barometerNoise = std::max(0.0, m_sensorConfig.barometerNoise);
    m_sensorConfig.lidarRange = std::max(1.0, m_sensorConfig.lidarRange);
    m_sensorConfig.cameraRange = std::max(1.0, m_sensorConfig.cameraRange);
    for (auto& agent : m_agents) {
        agent->setSensorConfig(m_sensorConfig);
    }
}

const SensorConfig& SimEngine::getSensorConfig() const {
    return m_sensorConfig;
}

void SimEngine::setWeatherState(const WeatherState& state) {
    m_environment.setWeatherState(state);
}

void SimEngine::setWeatherCondition(WeatherCondition cond, bool isNight) {
    m_environment.setWeatherCondition(cond, isNight);
}

const WeatherState& SimEngine::getWeatherState() const {
    return m_environment.getWeatherState();
}

void SimEngine::setPeerBus(std::shared_ptr<MessageBus> bus) {
    m_peerBus = std::move(bus);
    for (auto& agent : m_agents) {
        agent->setMessageBus(m_peerBus.get());
    }
}

} // namespace hive
