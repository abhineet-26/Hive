#pragma once

#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/Metrics.hpp"
#include "hive/Replay.hpp"
#include <vector>
#include <memory>
#include <set>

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
    std::shared_ptr<Metrics> getMetrics() const { return m_metrics; }
    
    // Fault Injection API
    void killDrone(uint32_t droneId);
    void killLeader();
    void failMotor(uint32_t droneId);
    void degradeBattery(uint32_t droneId, double multiplier);
    void failGPS(uint32_t droneId);
    void failSensors(uint32_t droneId);
    
    // Set a replay recorder to capture states
    void setReplayRecorder(std::shared_ptr<ReplayRecorder> recorder) { m_recorder = recorder; }

private:
    Environment m_environment;
    std::vector<std::unique_ptr<DroneAgent>> m_agents;
    std::shared_ptr<Metrics> m_metrics;
    std::shared_ptr<ReplayRecorder> m_recorder;
    std::set<std::pair<uint32_t, uint32_t>> m_collidingPairs;
};

} // namespace hive
