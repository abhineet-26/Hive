#pragma once

#include "hive/DroneState.hpp"
#include "hive/Metrics.hpp"
#include <array>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace hive {

inline constexpr int PROTOCOL_VERSION = 1;
inline constexpr const char* WS_ROUTE = "/ws";
inline constexpr int MIN_SPAWN_COUNT = 1;
inline constexpr int MAX_SPAWN_COUNT = 250;
inline constexpr double MIN_BATTERY_MULTIPLIER = 0.1;
inline constexpr double MAX_BATTERY_MULTIPLIER = 50.0;
inline constexpr double MIN_WIND_SPEED = -30.0;
inline constexpr double MAX_WIND_SPEED = 30.0;
inline constexpr double MIN_GPS_NOISE = 0.0;
inline constexpr double MAX_GPS_NOISE = 50.0;
inline constexpr double MIN_IMU_NOISE = 0.0;
inline constexpr double MAX_IMU_NOISE = 10.0;
inline constexpr double MIN_COMPASS_NOISE = 0.0;
inline constexpr double MAX_COMPASS_NOISE = 1.5;
inline constexpr double MIN_BAROMETER_NOISE = 0.0;
inline constexpr double MAX_BAROMETER_NOISE = 20.0;
inline constexpr double MIN_SENSOR_RANGE = 5.0;
inline constexpr double MAX_SENSOR_RANGE = 500.0;
inline constexpr size_t MAX_SNAPSHOT_TRAIL_POINTS = 20;

struct ProtocolError {
    std::string code;
    std::string message;
};

struct ControlCommand {
    int version = PROTOCOL_VERSION;
    std::string requestId;
    std::string command;
    std::string payload;  // canonical JSON object string, e.g. "{}" or "{\"count\":10}"
};

struct CommandResult {
    int version = PROTOCOL_VERSION;
    std::string requestId;
    std::string command;
    bool accepted = false;
    std::optional<ProtocolError> error;

    static CommandResult accept(const std::string& reqId, const std::string& cmd) {
        CommandResult r;
        r.requestId = reqId;
        r.command = cmd;
        r.accepted = true;
        return r;
    }

    static CommandResult reject(const std::string& reqId, const std::string& cmd,
                                const std::string& code, const std::string& message) {
        CommandResult r;
        r.requestId = reqId;
        r.command = cmd;
        r.accepted = false;
        r.error = ProtocolError{code, message};
        return r;
    }
};

struct BridgeEvent {
    std::string id;
    uint64_t tick = 0;
    std::string timestamp;
    std::string severity;   // "INFO" | "WARN" | "CRIT" | "DEBUG" | "TRACE"
    std::string subsystem;  // "SIM-CORE" | "MESH-UDP" | "RAFT-P2P" | "LLM-GATE" | "GPWS-FAILSAFE"
    std::string nodeId;
    std::string message;
};

struct BridgeFault {
    std::string id;
    std::string category;   // "Network" | "Leader" | "Sensor" | "Actuator"
    std::string target;
    std::string parameter;
    std::string status;     // "ACTIVE" | "RESOLVED"
    std::optional<uint32_t> droneId;
};

struct BridgeNetworkFault {
    double latencyMs = 0.0;
    double packetLossPercent = 0.0;
    double duplicateRatePercent = 0.0;
    bool blackout = false;
};

struct BridgeReplayStatus {
    bool recording = false;
    size_t frameCount = 0;
    uint64_t latestTick = 0;
};

struct BridgeWeatherState {
    std::string condition = "clear";  // "clear" | "rainy" | "foggy"
    std::array<double, 3> wind = {0.0, 0.0, 0.0};
    double visibilityMeters = 1000.0;
    double dragMultiplier = 1.0;
    double batteryMultiplier = 1.0;
    bool isNight = false;
};

struct BridgeSensorConfig {
    double gpsNoise = 1.5;
    double imuNoise = 0.2;
    double compassNoise = 0.05;
    double barometerNoise = 0.5;
    double lidarRange = 100.0;
    double cameraRange = 200.0;
};

struct BridgeSnapshot {
    uint64_t simulationTick = 0;
    double simulationTimeSeconds = 0.0;
    std::string status = "running";   // "running" | "paused" | "stopped"
    std::string scenarioId = "GRID-07";
    std::string formation = "HEXAGONAL_LATTICE";
    double speedMultiplier = 1.0;
    BridgeNetworkFault networkFault;
    BridgeReplayStatus replay;
    BridgeWeatherState weather;
    BridgeSensorConfig sensorConfig;
    std::vector<DroneState> drones;
    std::shared_ptr<Metrics> metrics;
    std::vector<BridgeEvent> events;
    std::vector<BridgeFault> faults;
};

struct ParseCommandOutcome {
    bool ok = false;
    ControlCommand command;
    CommandResult errorResult;
};

namespace protocol {

const char* roleToString(DroneRole role);
const char* behaviorStateToString(BehavioralState state);

// Strictly validates version, type, requestId, allow-listed command name, and payload bounds.
ParseCommandOutcome parseAndValidateCommand(const std::string& rawJson);

// Serializes outbound protocol v1 JSON envelopes.
std::string serializeSnapshot(const BridgeSnapshot& snapshot);
std::string serializeCommandResult(const CommandResult& result);

// Validates an inbound snapshot JSON (primarily used in contract tests).
bool isValidSnapshotJson(const std::string& rawJson, std::string* errorOut = nullptr);

} // namespace protocol
} // namespace hive
