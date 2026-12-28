#include "hive/HiveProtocol.hpp"
#include <nlohmann/json.hpp>
#include <algorithm>
#include <cmath>
#include <unordered_set>

namespace hive::protocol {

using json = nlohmann::json;

namespace {

const std::unordered_set<std::string>& allowedCommands() {
    static const std::unordered_set<std::string> kCommands = {
        "play",
        "pause",
        "resume",
        "stop",
        "reset",
        "get_status",
        "spawn_drones",
        "spawn_drone",
        "remove_drone",
        "kill_leader",
        "kill_drone",
        "fail_motor",
        "fail_gps",
        "fail_sensors",
        "degrade_battery",
        "select_scenario",
        "set_formation",
        "set_speed",
        "set_weather",
        "set_sensor_config",
        "inject_network_fault",
        "clear_faults",
        "replay_start",
        "replay_stop",
        "replay_clear",
        "replay_save"
    };
    return kCommands;
}

const std::unordered_set<std::string>& allowedScenarios() {
    static const std::unordered_set<std::string> kScenarios = {
        "GRID-07", "IND-TF3", "VAL-B9", "MAR-16", "BENCH-01"
    };
    return kScenarios;
}

const std::unordered_set<std::string>& allowedFormations() {
    static const std::unordered_set<std::string> kFormations = {
        "HEXAGONAL_LATTICE", "LINEAR_PERIMETER", "CONCENTRIC_VORTEX", "COLUMN_TACTICAL"
    };
    return kFormations;
}

const std::unordered_set<std::string>& allowedWeatherConditions() {
    static const std::unordered_set<std::string> kConditions = {
        "clear", "rainy", "foggy"
    };
    return kConditions;
}

bool validateOptionalBoundedDouble(const json& payload, const char* key,
                                   double minVal, double maxVal,
                                   const char* rangeErrCode,
                                   std::string& errCode, std::string& errMsg) {
    if (!payload.contains(key)) {
        return true;
    }
    if (!payload[key].is_number()) {
        errCode = "INVALID_PAYLOAD";
        errMsg = std::string("payload.") + key + " must be numeric";
        return false;
    }
    double val = payload[key].get<double>();
    if (!std::isfinite(val) || val < minVal || val > maxVal) {
        errCode = rangeErrCode;
        errMsg = std::string("payload.") + key + " must be a finite number between " +
                 std::to_string(minVal) + " and " + std::to_string(maxVal);
        return false;
    }
    return true;
}

bool isFiniteDouble(const json& value) {
    return value.is_number() && std::isfinite(value.get<double>());
}

bool validateOptionalDroneId(const json& payload, std::string& errCode, std::string& errMsg) {
    if (!payload.contains("droneId")) {
        return true;
    }
    if (!payload["droneId"].is_number_integer() && !payload["droneId"].is_number_unsigned()) {
        errCode = "INVALID_PAYLOAD";
        errMsg = "payload.droneId must be a non-negative integer";
        return false;
    }
    int64_t id = payload["droneId"].get<int64_t>();
    if (id < 0 || id > static_cast<int64_t>(UINT32_MAX)) {
        errCode = "OUT_OF_RANGE";
        errMsg = "payload.droneId is out of uint32 range";
        return false;
    }
    return true;
}

bool validateCommandPayload(const std::string& cmd, const json& payload,
                            std::string& errCode, std::string& errMsg) {
    if (!payload.is_object()) {
        errCode = "INVALID_PAYLOAD";
        errMsg = "payload must be a JSON object";
        return false;
    }

    if (cmd == "spawn_drones" || cmd == "spawn_drone") {
        if (payload.contains("count")) {
            if (!payload["count"].is_number_integer()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.count must be an integer";
                return false;
            }
            int64_t count = payload["count"].get<int64_t>();
            if (count < MIN_SPAWN_COUNT || count > MAX_SPAWN_COUNT) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.count must be between 1 and 250";
                return false;
            }
        } else if (cmd == "spawn_drones") {
            errCode = "INVALID_PAYLOAD";
            errMsg = "spawn_drones requires payload.count";
            return false;
        }
        return true;
    }

    if (cmd == "reset") {
        if (payload.contains("count")) {
            if (!payload["count"].is_number_integer()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.count must be an integer";
                return false;
            }
            int64_t count = payload["count"].get<int64_t>();
            if (count < MIN_SPAWN_COUNT || count > MAX_SPAWN_COUNT) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.count must be between 1 and 250";
                return false;
            }
        }
        return true;
    }

    if (cmd == "degrade_battery") {
        if (!validateOptionalDroneId(payload, errCode, errMsg)) {
            return false;
        }
        if (!payload.contains("multiplier") || !payload["multiplier"].is_number()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "degrade_battery requires numeric payload.multiplier";
            return false;
        }
        double mult = payload["multiplier"].get<double>();
        if (!std::isfinite(mult) || mult < MIN_BATTERY_MULTIPLIER || mult > MAX_BATTERY_MULTIPLIER) {
            errCode = "OUT_OF_RANGE";
            errMsg = "payload.multiplier must be between 0.1 and 50.0";
            return false;
        }
        return true;
    }

    if (cmd == "select_scenario") {
        if (!payload.contains("scenarioId") || !payload["scenarioId"].is_string()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "select_scenario requires string payload.scenarioId";
            return false;
        }
        const std::string sid = payload["scenarioId"].get<std::string>();
        if (allowedScenarios().find(sid) == allowedScenarios().end()) {
            errCode = "OUT_OF_RANGE";
            errMsg = "unknown scenarioId (allowed: GRID-07, IND-TF3, VAL-B9, MAR-16, BENCH-01)";
            return false;
        }
        return true;
    }

    if (cmd == "set_formation") {
        if (!payload.contains("formation") || !payload["formation"].is_string()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "set_formation requires string payload.formation";
            return false;
        }
        const std::string fmt = payload["formation"].get<std::string>();
        if (allowedFormations().find(fmt) == allowedFormations().end()) {
            errCode = "OUT_OF_RANGE";
            errMsg = "unknown formation";
            return false;
        }
        if (payload.contains("spacing")) {
            if (!payload["spacing"].is_number()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.spacing must be numeric";
                return false;
            }
            double spacing = payload["spacing"].get<double>();
            if (!std::isfinite(spacing) || spacing < 4.0 || spacing > 40.0) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.spacing must be between 4 and 40";
                return false;
            }
        }
        return true;
    }

    if (cmd == "set_speed") {
        if (!payload.contains("multiplier") || !payload["multiplier"].is_number()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "set_speed requires numeric payload.multiplier";
            return false;
        }
        double mult = payload["multiplier"].get<double>();
        if (!std::isfinite(mult) || mult < 0.25 || mult > 5.0) {
            errCode = "OUT_OF_RANGE";
            errMsg = "payload.multiplier must be between 0.25 and 5.0";
            return false;
        }
        return true;
    }

    if (cmd == "set_weather") {
        if (!payload.contains("condition") || !payload["condition"].is_string()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "set_weather requires string payload.condition";
            return false;
        }
        const std::string cond = payload["condition"].get<std::string>();
        if (allowedWeatherConditions().find(cond) == allowedWeatherConditions().end()) {
            errCode = "OUT_OF_RANGE";
            errMsg = "unknown weather condition (allowed: clear, rainy, foggy)";
            return false;
        }
        if (!validateOptionalBoundedDouble(payload, "windX", MIN_WIND_SPEED, MAX_WIND_SPEED, "OUT_OF_RANGE", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "windY", MIN_WIND_SPEED, MAX_WIND_SPEED, "OUT_OF_RANGE", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "windZ", MIN_WIND_SPEED, MAX_WIND_SPEED, "OUT_OF_RANGE", errCode, errMsg)) {
            return false;
        }
        if (payload.contains("isNight") && !payload["isNight"].is_boolean()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "payload.isNight must be a boolean";
            return false;
        }
        return true;
    }

    if (cmd == "set_sensor_config") {
        if (!validateOptionalBoundedDouble(payload, "gpsNoise", MIN_GPS_NOISE, MAX_GPS_NOISE, "INVALID_PAYLOAD", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "imuNoise", MIN_IMU_NOISE, MAX_IMU_NOISE, "INVALID_PAYLOAD", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "compassNoise", MIN_COMPASS_NOISE, MAX_COMPASS_NOISE, "INVALID_PAYLOAD", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "barometerNoise", MIN_BAROMETER_NOISE, MAX_BAROMETER_NOISE, "INVALID_PAYLOAD", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "lidarRange", MIN_SENSOR_RANGE, MAX_SENSOR_RANGE, "INVALID_PAYLOAD", errCode, errMsg) ||
            !validateOptionalBoundedDouble(payload, "cameraRange", MIN_SENSOR_RANGE, MAX_SENSOR_RANGE, "INVALID_PAYLOAD", errCode, errMsg)) {
            return false;
        }
        return true;
    }

    if (cmd == "inject_network_fault") {
        if (payload.contains("packetLossPercent")) {
            if (!payload["packetLossPercent"].is_number()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.packetLossPercent must be numeric";
                return false;
            }
            double loss = payload["packetLossPercent"].get<double>();
            if (!std::isfinite(loss) || loss < 0.0 || loss > 100.0) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.packetLossPercent must be between 0 and 100";
                return false;
            }
        }
        if (payload.contains("latencyMs")) {
            if (!payload["latencyMs"].is_number()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.latencyMs must be numeric";
                return false;
            }
            double lat = payload["latencyMs"].get<double>();
            if (!std::isfinite(lat) || lat < 0.0 || lat > 1000.0) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.latencyMs must be between 0 and 1000";
                return false;
            }
        }
        if (payload.contains("duplicateRatePercent")) {
            if (!payload["duplicateRatePercent"].is_number()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.duplicateRatePercent must be numeric";
                return false;
            }
            double dup = payload["duplicateRatePercent"].get<double>();
            if (!std::isfinite(dup) || dup < 0.0 || dup > 100.0) {
                errCode = "OUT_OF_RANGE";
                errMsg = "payload.duplicateRatePercent must be between 0 and 100";
                return false;
            }
        }
        if (payload.contains("blackout") && !payload["blackout"].is_boolean()) {
            errCode = "INVALID_PAYLOAD";
            errMsg = "payload.blackout must be a boolean";
            return false;
        }
        return true;
    }

    if (cmd == "replay_save") {
        if (payload.contains("filename")) {
            if (!payload["filename"].is_string()) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "payload.filename must be a string";
                return false;
            }
            const std::string name = payload["filename"].get<std::string>();
            if (name.empty() || name.size() > 64 || name.find("..") != std::string::npos) {
                errCode = "INVALID_PAYLOAD";
                errMsg = "invalid replay filename";
                return false;
            }
            for (char c : name) {
                const bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
                                (c >= '0' && c <= '9') || c == '_' || c == '-' || c == '.';
                if (!ok) {
                    errCode = "INVALID_PAYLOAD";
                    errMsg = "replay filename may only contain [a-zA-Z0-9_.-]";
                    return false;
                }
            }
        }
        return true;
    }

    if (cmd == "remove_drone" || cmd == "kill_drone" ||
        cmd == "fail_motor" || cmd == "fail_gps" || cmd == "fail_sensors") {
        return validateOptionalDroneId(payload, errCode, errMsg);
    }

    // play, pause, resume, stop, get_status, kill_leader take empty object (or ignored extra keys rejected? allow empty)
    return true;
}

} // namespace

const char* roleToString(DroneRole role) {
    switch (role) {
        case DroneRole::LEADER:   return "LEADER";
        case DroneRole::FOLLOWER: return "FOLLOWER";
    }
    return "FOLLOWER";
}

const char* behaviorStateToString(BehavioralState state) {
    switch (state) {
        case BehavioralState::IDLE:       return "IDLE";
        case BehavioralState::AVOIDING:   return "AVOIDING";
        case BehavioralState::FOLLOWING:  return "FOLLOWING";
        case BehavioralState::PATROLLING: return "PATROLLING";
        case BehavioralState::SEARCHING:  return "SEARCHING";
    }
    return "IDLE";
}

ParseCommandOutcome parseAndValidateCommand(const std::string& rawJson) {
    ParseCommandOutcome outcome;

    json doc;
    try {
        doc = json::parse(rawJson);
    } catch (const json::parse_error& e) {
        outcome.errorResult = CommandResult::reject("", "", "INVALID_JSON", e.what());
        return outcome;
    }

    if (!doc.is_object()) {
        outcome.errorResult = CommandResult::reject("", "", "INVALID_JSON", "message must be a JSON object");
        return outcome;
    }

    const std::string reqId = (doc.contains("requestId") && doc["requestId"].is_string())
        ? doc["requestId"].get<std::string>()
        : "";
    const std::string cmd = (doc.contains("command") && doc["command"].is_string())
        ? doc["command"].get<std::string>()
        : "";

    if (!doc.contains("version") || !doc["version"].is_number_integer()) {
        outcome.errorResult = CommandResult::reject(reqId, cmd, "UNSUPPORTED_VERSION", "missing or non-integer protocol version");
        return outcome;
    }
    int version = doc["version"].get<int>();
    if (version != PROTOCOL_VERSION) {
        outcome.errorResult = CommandResult::reject(reqId, cmd, "UNSUPPORTED_VERSION", "only protocol version 1 is supported");
        return outcome;
    }

    if (!doc.contains("type") || !doc["type"].is_string() || doc["type"].get<std::string>() != "control_command") {
        outcome.errorResult = CommandResult::reject(reqId, cmd, "INVALID_TYPE", "message type must be 'control_command'");
        return outcome;
    }

    if (reqId.empty()) {
        outcome.errorResult = CommandResult::reject("", cmd, "MISSING_REQUEST_ID", "non-empty requestId is required");
        return outcome;
    }

    if (cmd.empty() || allowedCommands().find(cmd) == allowedCommands().end()) {
        outcome.errorResult = CommandResult::reject(reqId, cmd, "UNKNOWN_COMMAND", "command is not in allow-list");
        return outcome;
    }

    json payload = doc.contains("payload") ? doc["payload"] : json::object();
    std::string errCode;
    std::string errMsg;
    if (!validateCommandPayload(cmd, payload, errCode, errMsg)) {
        outcome.errorResult = CommandResult::reject(reqId, cmd, errCode, errMsg);
        return outcome;
    }

    outcome.ok = true;
    outcome.command.version = version;
    outcome.command.requestId = reqId;
    outcome.command.command = cmd;
    outcome.command.payload = payload.dump();
    return outcome;
}

std::string serializeSnapshot(const BridgeSnapshot& snapshot) {
    json root;
    root["version"] = PROTOCOL_VERSION;
    root["type"] = "snapshot";
    root["simulationTick"] = snapshot.simulationTick;
    root["simulationTimeSeconds"] = snapshot.simulationTimeSeconds;
    root["status"] = snapshot.status;
    root["scenarioId"] = snapshot.scenarioId;
    root["formation"] = snapshot.formation;
    root["speedMultiplier"] = snapshot.speedMultiplier;
    root["networkFault"] = {
        { "latencyMs", snapshot.networkFault.latencyMs },
        { "packetLossPercent", snapshot.networkFault.packetLossPercent },
        { "duplicateRatePercent", snapshot.networkFault.duplicateRatePercent },
        { "blackout", snapshot.networkFault.blackout }
    };
    root["replay"] = {
        { "recording", snapshot.replay.recording },
        { "frameCount", snapshot.replay.frameCount },
        { "latestTick", snapshot.replay.latestTick }
    };
    root["weather"] = {
        { "condition", snapshot.weather.condition },
        { "wind", { snapshot.weather.wind[0], snapshot.weather.wind[1], snapshot.weather.wind[2] } },
        { "visibilityMeters", snapshot.weather.visibilityMeters },
        { "dragMultiplier", snapshot.weather.dragMultiplier },
        { "batteryMultiplier", snapshot.weather.batteryMultiplier },
        { "isNight", snapshot.weather.isNight }
    };
    root["sensorConfig"] = {
        { "gpsNoise", snapshot.sensorConfig.gpsNoise },
        { "imuNoise", snapshot.sensorConfig.imuNoise },
        { "compassNoise", snapshot.sensorConfig.compassNoise },
        { "barometerNoise", snapshot.sensorConfig.barometerNoise },
        { "lidarRange", snapshot.sensorConfig.lidarRange },
        { "cameraRange", snapshot.sensorConfig.cameraRange }
    };

    json dronesArr = json::array();
    for (const auto& state : snapshot.drones) {
        json d;
        d["id"] = state.id;
        d["role"] = roleToString(state.role);
        d["leaderId"] = state.leaderId;
        d["position"] = { state.position.x, state.position.y, state.position.z };
        d["velocity"] = { state.velocity.x, state.velocity.y, state.velocity.z };
        d["acceleration"] = { state.acceleration.x, state.acceleration.y, state.acceleration.z };
        d["orientation"] = { state.orientation.x, state.orientation.y, state.orientation.z };
        d["battery"] = state.battery;
        d["state"] = behaviorStateToString(state.state);
        d["isAlive"] = state.isAlive;
        d["faults"] = {
            { "motorFailed", state.motorFailed },
            { "gpsFailed", state.gpsFailed },
            { "sensorsFailed", state.sensorsFailed },
            { "batteryDegradeRate", state.batteryDegradeRate }
        };

        json trailArr = json::array();
        const size_t total = state.trail.size();
        const size_t start = total > MAX_SNAPSHOT_TRAIL_POINTS ? total - MAX_SNAPSHOT_TRAIL_POINTS : 0;
        for (size_t i = start; i < total; ++i) {
            trailArr.push_back({ state.trail[i].x, state.trail[i].y, state.trail[i].z });
        }
        d["trail"] = std::move(trailArr);
        dronesArr.push_back(std::move(d));
    }
    root["drones"] = std::move(dronesArr);

    if (snapshot.metrics) {
        root["metrics"] = {
            { "activeDrones", snapshot.metrics->getActiveDrones() },
            { "collisions", snapshot.metrics->getCollisions() },
            { "messages", snapshot.metrics->getMessages() },
            { "packetLoss", snapshot.metrics->getPacketLoss() },
            { "leaderChanges", snapshot.metrics->getLeaderChanges() },
            { "averageBattery", snapshot.metrics->getAverageBattery() },
            { "coveragePercentage", snapshot.metrics->getCoveragePercentage() },
            { "resolvedCells", snapshot.metrics->getResolvedCells() },
            { "totalCells", snapshot.metrics->getTotalCells() },
            { "averageTickDurationMs", snapshot.metrics->getAverageTickDuration() },
            { "averageRecoveryTimeMs", snapshot.metrics->getAverageRecoveryTime() },
            { "tickCount", snapshot.metrics->getTickCount() }
        };
    } else {
        root["metrics"] = {
            { "activeDrones", snapshot.drones.size() },
            { "collisions", 0 },
            { "messages", 0 },
            { "packetLoss", 0 },
            { "leaderChanges", 0 },
            { "averageBattery", 0.0 },
            { "coveragePercentage", 0.0 },
            { "averageTickDurationMs", 0.0 },
            { "averageRecoveryTimeMs", 0.0 },
            { "tickCount", snapshot.simulationTick }
        };
    }

    json eventsArr = json::array();
    for (const auto& ev : snapshot.events) {
        eventsArr.push_back({
            { "id", ev.id },
            { "tick", ev.tick },
            { "timestamp", ev.timestamp },
            { "severity", ev.severity },
            { "subsystem", ev.subsystem },
            { "nodeId", ev.nodeId },
            { "message", ev.message }
        });
    }
    root["events"] = std::move(eventsArr);

    json faultsArr = json::array();
    for (const auto& f : snapshot.faults) {
        json fo = {
            { "id", f.id },
            { "category", f.category },
            { "target", f.target },
            { "parameter", f.parameter },
            { "status", f.status }
        };
        if (f.droneId.has_value()) {
            fo["droneId"] = *f.droneId;
        }
        faultsArr.push_back(std::move(fo));
    }
    root["faults"] = std::move(faultsArr);

    return root.dump();
}

std::string serializeCommandResult(const CommandResult& result) {
    json root;
    root["version"] = PROTOCOL_VERSION;
    root["type"] = "command_result";
    root["requestId"] = result.requestId;
    root["command"] = result.command;
    root["status"] = result.accepted ? "accepted" : "rejected";
    if (result.error.has_value()) {
        root["error"] = {
            { "code", result.error->code },
            { "message", result.error->message }
        };
    } else {
        root["error"] = nullptr;
    }
    return root.dump();
}

bool isValidSnapshotJson(const std::string& rawJson, std::string* errorOut) {
    auto fail = [&](const std::string& msg) {
        if (errorOut) *errorOut = msg;
        return false;
    };

    json doc;
    try {
        doc = json::parse(rawJson);
    } catch (const json::parse_error& e) {
        return fail(std::string("invalid JSON: ") + e.what());
    }

    if (!doc.is_object()) return fail("snapshot must be an object");
    if (!doc.contains("version") || doc["version"] != PROTOCOL_VERSION) return fail("invalid version");
    if (!doc.contains("type") || doc["type"] != "snapshot") return fail("invalid type");
    if (!doc.contains("simulationTick") || !doc["simulationTick"].is_number_unsigned()) return fail("missing simulationTick");
    if (!doc.contains("simulationTimeSeconds") || !doc["simulationTimeSeconds"].is_number()) return fail("missing simulationTimeSeconds");
    if (!doc.contains("status") || !doc["status"].is_string()) return fail("missing status");
    if (!doc.contains("drones") || !doc["drones"].is_array()) return fail("missing drones array");
    if (!doc.contains("metrics") || !doc["metrics"].is_object()) return fail("missing metrics object");
    if (!doc.contains("events") || !doc["events"].is_array()) return fail("missing events array");
    if (!doc.contains("faults") || !doc["faults"].is_array()) return fail("missing faults array");

    if (doc.contains("weather")) {
        const auto& w = doc["weather"];
        if (!w.is_object()) return fail("weather must be an object");
        if (!w.contains("condition") || !w["condition"].is_string() ||
            allowedWeatherConditions().find(w["condition"].get<std::string>()) == allowedWeatherConditions().end()) {
            return fail("weather.condition must be one of clear, rainy, foggy");
        }
        if (!w.contains("wind") || !w["wind"].is_array() || w["wind"].size() != 3 ||
            !isFiniteDouble(w["wind"][0]) || !isFiniteDouble(w["wind"][1]) || !isFiniteDouble(w["wind"][2])) {
            return fail("weather.wind must be an array of 3 finite numbers");
        }
        if (!w.contains("visibilityMeters") || !isFiniteDouble(w["visibilityMeters"]) || w["visibilityMeters"].get<double>() < 0.0 ||
            !w.contains("dragMultiplier") || !isFiniteDouble(w["dragMultiplier"]) || w["dragMultiplier"].get<double>() < 0.0 ||
            !w.contains("batteryMultiplier") || !isFiniteDouble(w["batteryMultiplier"]) || w["batteryMultiplier"].get<double>() < 0.0 ||
            !w.contains("isNight") || !w["isNight"].is_boolean()) {
            return fail("weather missing or invalid numeric/boolean fields");
        }
    }

    if (doc.contains("sensorConfig")) {
        const auto& s = doc["sensorConfig"];
        if (!s.is_object()) return fail("sensorConfig must be an object");
        auto checkRange = [&](const char* key, double minVal, double maxVal) {
            if (!s.contains(key) || !isFiniteDouble(s[key])) return false;
            double v = s[key].get<double>();
            return v >= minVal && v <= maxVal;
        };
        if (!checkRange("gpsNoise", MIN_GPS_NOISE, MAX_GPS_NOISE) ||
            !checkRange("imuNoise", MIN_IMU_NOISE, MAX_IMU_NOISE) ||
            !checkRange("compassNoise", MIN_COMPASS_NOISE, MAX_COMPASS_NOISE) ||
            !checkRange("barometerNoise", MIN_BAROMETER_NOISE, MAX_BAROMETER_NOISE) ||
            !checkRange("lidarRange", MIN_SENSOR_RANGE, MAX_SENSOR_RANGE) ||
            !checkRange("cameraRange", MIN_SENSOR_RANGE, MAX_SENSOR_RANGE)) {
            return fail("sensorConfig missing or out-of-range fields");
        }
    }

    for (const auto& d : doc["drones"]) {
        if (!d.contains("id") || !d.contains("role") || !d.contains("leaderId") ||
            !d.contains("position") || !d["position"].is_array() || d["position"].size() != 3 ||
            !d.contains("velocity") || !d["velocity"].is_array() || d["velocity"].size() != 3 ||
            !d.contains("orientation") || !d["orientation"].is_array() || d["orientation"].size() != 3 ||
            !d.contains("battery") || !d.contains("state") || !d.contains("isAlive") ||
            !d.contains("faults") || !d["faults"].is_object()) {
            return fail("drone entry missing required protocol v1 fields");
        }
    }

    return true;
}

} // namespace hive::protocol
