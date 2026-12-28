#pragma once

#include "hive/CoverageGrid.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/Metrics.hpp"
#include "hive/Replay.hpp"
#include <vector>
#include <memory>
#include <set>
#include <optional>

namespace hive {

class SimEngine {
public:
    SimEngine(const Environment& env);

    void addAgent(std::unique_ptr<DroneAgent> agent);
    void removeAgent(uint32_t agentId);
    
    // Perform one fixed timestep update
    void tick(double dt);

    const std::vector<std::unique_ptr<DroneAgent>>& getAgents() const { return m_agents; }
    const Environment& getEnvironment() const { return m_environment; }
    void setEnvironment(const Environment& env);
    const CoverageGrid& getCoverageGrid() const { return m_coverageGrid; }
    void setAgentWaypoint(uint32_t droneId, const Vec3& waypoint);
    std::shared_ptr<Metrics> getMetrics() const { return m_metrics; }
    
    // Fault Injection API
    void killDrone(uint32_t droneId);
    void killLeader();
    void failMotor(uint32_t droneId);
    void degradeBattery(uint32_t droneId, double multiplier);
    void failGPS(uint32_t droneId);
    void failSensors(uint32_t droneId);
    void clearAllFaults();
    
    // Set a replay recorder to capture states
    void setReplayRecorder(std::shared_ptr<ReplayRecorder> recorder) { m_recorder = recorder; }
    std::shared_ptr<ReplayRecorder> getReplayRecorder() const { return m_recorder; }

    // Deterministic RNG seeding for existing and future agents
    void setDeterministicSeed(uint64_t seed);

    // Sensor config applied to existing and future agents
    void setSensorConfig(const SensorConfig& config);
    const SensorConfig& getSensorConfig() const;

    // Weather delegation to Environment
    void setWeatherState(const WeatherState& state);
    void setWeatherCondition(WeatherCondition cond, bool isNight = false);
    const WeatherState& getWeatherState() const;

    // Optional peer MessageBus attached to existing and future agents (null restores direct peers)
    void setPeerBus(std::shared_ptr<MessageBus> bus);

private:
    Environment m_environment;
    CoverageGrid m_coverageGrid;
    SensorConfig m_sensorConfig;
    std::shared_ptr<Metrics> m_metrics;
    std::shared_ptr<MessageBus> m_peerBus;
    std::vector<std::unique_ptr<DroneAgent>> m_agents;
    std::shared_ptr<ReplayRecorder> m_recorder;
    std::optional<uint64_t> m_deterministicSeed;
    std::set<std::pair<uint32_t, uint32_t>> m_collidingPairs;
};

} // namespace hive
