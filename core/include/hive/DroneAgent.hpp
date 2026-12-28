#pragma once

#include "hive/DroneState.hpp"
#include "hive/Coordinator.hpp"
#include "hive/Environment.hpp"
#include "hive/MessageBus.hpp"
#include "hive/Metrics.hpp"
#include "hive/SensorSuite.hpp"
#include <vector>
#include <memory>

namespace hive {

class DroneAgent {
public:
    DroneAgent(uint32_t id, const Vec3& initialPosition);

    // Set a waypoint for the agent. If it is the leader, it will fly here.
    void setWaypoint(const Vec3& waypoint);

    // The main tick pipeline
    void tick(double dt, const std::vector<DroneState>& peers, const Environment& env);

    // Optional MessageBus for network IO
    void setMessageBus(MessageBus* bus) { m_bus = bus; }

    // Deterministic RNG seeding for sensor noise
    void setSeed(uint64_t seed) { m_sensors.setSeed(seed); }

    // Sensor noise & range configuration
    void setSensorConfig(const SensorConfig& config) { m_sensors.setConfig(config); }
    const SensorConfig& getSensorConfig() const { return m_sensors.getConfig(); }

    const DroneState& getState() const { return m_state; }

    // Add metrics reference
    void setMetrics(std::shared_ptr<Metrics> metrics) { m_metrics = metrics; }

    // Fault Injection
    void kill() { m_state.isAlive = false; }
    void failMotor() { m_state.motorFailed = true; }
    void degradeBattery(double multiplier) { m_state.batteryDegradeRate = multiplier; }
    void failGPS() { m_state.gpsFailed = true; }
    void failSensors() { m_state.sensorsFailed = true; }
    void clearFaults() {
        m_state.isAlive = true;
        m_state.motorFailed = false;
        m_state.gpsFailed = false;
        m_state.sensorsFailed = false;
        m_state.batteryDegradeRate = 1.0;
        if (m_state.battery <= 0.0) {
            m_state.battery = 100.0;
        }
    }

private:
    DroneState m_state;
    Coordinator m_coordinator;
    Vec3 m_waypoint;
    MessageBus* m_bus = nullptr;
    std::shared_ptr<Metrics> m_metrics;
    SensorSuite m_sensors;
    
    // Recovery time tracking
    double m_timeInSearch = -1.0;
    bool m_wasLeader = false;
    
    // For peer tracking when using MessageBus
    struct PeerInfo {
        DroneState state;
        double lastSeenTime;
        uint64_t lastSequence = 0;
    };
    std::vector<PeerInfo> m_peerCache;
    double m_currentTime = 0.0;
    uint64_t m_txSequence = 0;
};

} // namespace hive
