#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/FaultInjector.hpp"
#include "hive/HiveBridge.hpp"
#include "hive/HiveProtocol.hpp"
#include "hive/InProcessMessageBus.hpp"
#include "hive/Replay.hpp"
#include "hive/SimEngine.hpp"
#include <nlohmann/json.hpp>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <csignal>
#include <ctime>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <memory>
#include <sstream>
#include <thread>
#include <vector>

using namespace hive;

namespace {

std::atomic<bool> g_shutdownRequested{false};

void signalHandler(int /*sig*/) {
    g_shutdownRequested.store(true);
}

std::string utcNowIso() {
    auto now = std::chrono::system_clock::now();
    std::time_t t = std::chrono::system_clock::to_time_t(now);
    std::tm tmBuf{};
    gmtime_r(&t, &tmBuf);
    std::ostringstream oss;
    oss << std::put_time(&tmBuf, "%Y-%m-%dT%H:%M:%SZ");
    return oss.str();
}

const char* weatherConditionToString(WeatherCondition cond) {
    switch (cond) {
        case WeatherCondition::CLEAR: return "clear";
        case WeatherCondition::RAINY: return "rainy";
        case WeatherCondition::FOGGY: return "foggy";
    }
    return "clear";
}

Environment buildEnvironmentForScenario(const std::string& scenarioId) {
    WorldBounds bounds;
    if (scenarioId == "IND-TF3") {
        bounds = {-500.0, 500.0, -500.0, 500.0, 0.0, 220.0};
    } else if (scenarioId == "VAL-B9") {
        bounds = {-600.0, 600.0, -600.0, 600.0, 0.0, 350.0};
    } else if (scenarioId == "MAR-16") {
        bounds = {-700.0, 700.0, -700.0, 700.0, 0.0, 280.0};
    } else if (scenarioId == "BENCH-01") {
        bounds = {-500.0, 500.0, -500.0, 500.0, 0.0, 200.0};
    } else {
        bounds = {-500.0, 500.0, -500.0, 500.0, 0.0, 250.0};
    }
    Environment env(bounds);
    if (scenarioId == "GRID-07") {
        env.addObstacle({Vec3{80.0, 80.0, 40.0}, 20.0});
        env.addObstacle({Vec3{-90.0, 70.0, 45.0}, 18.0});
        env.addObstacle({Vec3{60.0, -100.0, 35.0}, 22.0});
        env.addObstacle({Vec3{-80.0, -80.0, 50.0}, 16.0});
    } else if (scenarioId == "IND-TF3") {
        env.addObstacle({Vec3{100.0, 0.0, 20.0}, 24.0});
        env.addObstacle({Vec3{-100.0, 0.0, 20.0}, 24.0});
    } else if (scenarioId == "VAL-B9") {
        env.addObstacle({Vec3{0.0, 140.0, 80.0}, 45.0});
        env.addObstacle({Vec3{-160.0, -110.0, 70.0}, 40.0});
    } else if (scenarioId == "MAR-16") {
        env.addObstacle({Vec3{120.0, 120.0, 50.0}, 12.0});
        env.addObstacle({Vec3{-120.0, -120.0, 50.0}, 12.0});
    }
    return env;
}

Vec3 formationWaypointForIndex(const std::string& formation, int index, int total, double spacing) {
    constexpr double kTwoPi = 6.283185307179586;
    if (formation == "LINEAR_PERIMETER") {
        double x = (index - total / 2.0) * spacing;
        return Vec3{x, 0.0, 28.0};
    }
    if (formation == "CONCENTRIC_VORTEX") {
        double ring = 1.0 + std::floor(index / 8.0);
        double angle = (static_cast<double>(index % 8) / 8.0) * kTwoPi;
        double r = ring * spacing * 2.0;
        return Vec3{std::cos(angle) * r, std::sin(angle) * r, 26.0 + ring * 2.0};
    }
    if (formation == "COLUMN_TACTICAL") {
        int col = index % 4;
        int row = index / 4;
        return Vec3{(col - 1.5) * spacing, (row - 4.0) * spacing, 26.0};
    }
    // HEXAGONAL_LATTICE (default)
    double angle = (static_cast<double>(index) / std::max(1, total)) * kTwoPi;
    double r = spacing * 2.5 + ((index % 5) * spacing * 0.8);
    return Vec3{std::cos(angle) * r, std::sin(angle) * r, 26.0 + ((index % 3) * 3.0)};
}

struct ServerState {
    bool isRunning = true;
    bool isPaused = false;
    uint64_t tick = 0;
    double timestamp = 0.0;
    std::string scenarioId = "GRID-07";
    std::string formation = "HEXAGONAL_LATTICE";
    double formationSpacing = 14.0;
    double speedMultiplier = 1.0;
    BridgeNetworkFault networkFault;
    std::shared_ptr<InProcessMessageBus> rawBus = std::make_shared<InProcessMessageBus>();
    std::shared_ptr<FaultInjector> faultInjector = std::make_shared<FaultInjector>(rawBus);
    std::shared_ptr<ReplayRecorder> recorder = std::make_shared<ReplayRecorder>();
    bool isRecording = true;

    uint32_t nextDroneId = 1;
    uint64_t nextEventId = 1;
    uint64_t nextFaultId = 1;
    std::vector<BridgeEvent> events;
    std::vector<BridgeFault> faults;

    void pushEvent(const std::string& severity, const std::string& subsystem,
                   const std::string& nodeId, const std::string& msg) {
        BridgeEvent ev;
        ev.id = "EVT-" + std::to_string(nextEventId++);
        ev.tick = tick;
        ev.timestamp = utcNowIso();
        ev.severity = severity;
        ev.subsystem = subsystem;
        ev.nodeId = nodeId;
        ev.message = msg;
        events.insert(events.begin(), std::move(ev));
        if (events.size() > 80) {
            events.pop_back();
        }
        if (isRecording && recorder) {
            recorder->recordEventMarker({tick, timestamp, severity, msg});
        }
    }

    void pushFault(const std::string& category, const std::string& target,
                   const std::string& param, std::optional<uint32_t> droneId = std::nullopt) {
        BridgeFault f;
        f.id = "FLT-" + std::to_string(nextFaultId++);
        f.category = category;
        f.target = target;
        f.parameter = param;
        f.status = "ACTIVE";
        f.droneId = droneId;
        faults.push_back(std::move(f));
        if (faults.size() > 50) {
            faults.erase(faults.begin());
        }
    }
};

void applyFormationWaypoints(SimEngine& engine, const ServerState& state) {
    const auto& agents = engine.getAgents();
    const int total = static_cast<int>(agents.size());
    for (int i = 0; i < total; ++i) {
        Vec3 wp = formationWaypointForIndex(state.formation, i, total, state.formationSpacing);
        engine.setAgentWaypoint(agents[i]->getState().id, wp);
    }
}

void spawnInitialSwarm(SimEngine& engine, ServerState& state, int count) {
    constexpr double kTwoPi = 6.283185307179586;
    for (int i = 0; i < count; ++i) {
        uint32_t id = state.nextDroneId++;
        double angle = (static_cast<double>(i) / std::max(1, count)) * kTwoPi;
        double radius = 35.0 + ((i * 19) % 120);
        double x = std::cos(angle) * radius;
        double y = std::sin(angle) * radius;
        double z = (state.scenarioId == "VAL-B9" ? 55.0 : 20.0) + ((i * 3) % 14);
        auto agent = std::make_unique<DroneAgent>(id, Vec3{x, y, z});
        agent->setWaypoint(formationWaypointForIndex(state.formation, i, count, state.formationSpacing));
        engine.addAgent(std::move(agent));
    }
}

std::optional<uint32_t> pickTargetDroneId(const SimEngine& engine, const nlohmann::json& payload, bool preferAlive) {
    if (payload.contains("droneId") && payload["droneId"].is_number_unsigned()) {
        return payload["droneId"].get<uint32_t>();
    }
    const auto& agents = engine.getAgents();
    if (agents.empty()) return std::nullopt;
    if (preferAlive) {
        for (auto it = agents.rbegin(); it != agents.rend(); ++it) {
            if ((*it)->getState().isAlive) {
                return (*it)->getState().id;
            }
        }
    }
    return agents.back()->getState().id;
}

BridgeSnapshot buildSnapshot(const SimEngine& engine, const ServerState& state) {
    BridgeSnapshot snap;
    snap.simulationTick = state.tick;
    snap.simulationTimeSeconds = state.timestamp;
    snap.status = !state.isRunning ? "stopped" : (state.isPaused ? "paused" : "running");
    snap.scenarioId = state.scenarioId;
    snap.formation = state.formation;
    snap.speedMultiplier = state.speedMultiplier;
    snap.networkFault = state.networkFault;
    snap.replay.recording = state.isRecording;
    if (state.recorder) {
        snap.replay.frameCount = state.recorder->getFrames().size();
        if (snap.replay.frameCount > 0) {
            snap.replay.latestTick = state.recorder->getFrames().back().tick;
        }
    }
    const WeatherState ws = engine.getWeatherState();
    snap.weather.condition = weatherConditionToString(ws.condition);
    snap.weather.wind = { ws.wind.x, ws.wind.y, ws.wind.z };
    snap.weather.visibilityMeters = ws.visibilityMeters;
    snap.weather.dragMultiplier = ws.dragMultiplier;
    snap.weather.batteryMultiplier = ws.batteryMultiplier;
    snap.weather.isNight = ws.isNight;

    const SensorConfig sc = engine.getSensorConfig();
    snap.sensorConfig.gpsNoise = sc.gpsNoise;
    snap.sensorConfig.imuNoise = sc.imuNoise;
    snap.sensorConfig.compassNoise = sc.compassNoise;
    snap.sensorConfig.barometerNoise = sc.barometerNoise;
    snap.sensorConfig.lidarRange = sc.lidarRange;
    snap.sensorConfig.cameraRange = sc.cameraRange;

    snap.metrics = engine.getMetrics();
    snap.events = state.events;
    snap.faults = state.faults;

    const auto& agents = engine.getAgents();
    snap.drones.reserve(agents.size());
    for (const auto& a : agents) {
        snap.drones.push_back(a->getState());
    }
    return snap;
}

CommandResult processCommand(std::shared_ptr<SimEngine>& engine, Environment& env,
                             ServerState& state, const ControlCommand& cmd, bool& sendImmediateSnapshot) {
    nlohmann::json payload = nlohmann::json::object();
    if (!cmd.payload.empty()) {
        payload = nlohmann::json::parse(cmd.payload, nullptr, false);
        if (payload.is_discarded() || !payload.is_object()) {
            return CommandResult::reject(cmd.requestId, cmd.command, "INVALID_PAYLOAD", "payload could not be parsed");
        }
    }

    if (cmd.command == "play" || cmd.command == "resume") {
        state.isPaused = false;
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation resumed via command " + cmd.requestId);
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "pause") {
        state.isPaused = true;
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation paused via command " + cmd.requestId);
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "stop") {
        state.isRunning = false;
        state.pushEvent("WARN", "SIM-CORE", "HOST-DAEMON", "Simulation stop requested via " + cmd.requestId);
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "get_status") {
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "set_speed") {
        state.speedMultiplier = payload["multiplier"].get<double>();
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation speed multiplier set to " + std::to_string(state.speedMultiplier) + "x");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "select_scenario") {
        const WeatherState prevWeather = engine->getWeatherState();
        state.scenarioId = payload["scenarioId"].get<std::string>();
        env = buildEnvironmentForScenario(state.scenarioId);
        engine->setEnvironment(env);
        engine->setWeatherState(prevWeather);
        applyFormationWaypoints(*engine, state);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Scenario switched to " + state.scenarioId + " (" + std::to_string(env.getObstacles().size()) + " obstacle hulls).");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "set_weather") {
        const std::string condStr = payload["condition"].get<std::string>();
        WeatherCondition cond = WeatherCondition::CLEAR;
        if (condStr == "rainy") {
            cond = WeatherCondition::RAINY;
        } else if (condStr == "foggy") {
            cond = WeatherCondition::FOGGY;
        }
        const bool isNight = payload.contains("isNight")
            ? payload["isNight"].get<bool>()
            : engine->getWeatherState().isNight;

        engine->setWeatherCondition(cond, isNight);

        if (payload.contains("windX") || payload.contains("windY") || payload.contains("windZ")) {
            WeatherState ws = engine->getWeatherState();
            if (payload.contains("windX")) ws.wind.x = payload["windX"].get<double>();
            if (payload.contains("windY")) ws.wind.y = payload["windY"].get<double>();
            if (payload.contains("windZ")) ws.wind.z = payload["windZ"].get<double>();
            engine->setWeatherState(ws);
        }

        const WeatherState applied = engine->getWeatherState();
        std::ostringstream desc;
        desc << "Weather set to " << condStr
             << (applied.isNight ? " (night)" : " (day)")
             << ", wind=[" << applied.wind.x << ", " << applied.wind.y << ", " << applied.wind.z << "]"
             << ", visibility=" << applied.visibilityMeters << "m";
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", desc.str());
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "set_sensor_config") {
        SensorConfig cfg = engine->getSensorConfig();
        if (payload.contains("gpsNoise")) cfg.gpsNoise = payload["gpsNoise"].get<double>();
        if (payload.contains("imuNoise")) cfg.imuNoise = payload["imuNoise"].get<double>();
        if (payload.contains("compassNoise")) cfg.compassNoise = payload["compassNoise"].get<double>();
        if (payload.contains("barometerNoise")) cfg.barometerNoise = payload["barometerNoise"].get<double>();
        if (payload.contains("lidarRange")) cfg.lidarRange = payload["lidarRange"].get<double>();
        if (payload.contains("cameraRange")) cfg.cameraRange = payload["cameraRange"].get<double>();
        engine->setSensorConfig(cfg);

        const SensorConfig applied = engine->getSensorConfig();
        std::ostringstream desc;
        desc << "Sensor config updated: gps=" << applied.gpsNoise
             << ", imu=" << applied.imuNoise
             << ", compass=" << applied.compassNoise
             << ", baro=" << applied.barometerNoise
             << ", lidar=" << applied.lidarRange << "m"
             << ", camera=" << applied.cameraRange << "m";
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", desc.str());
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "set_formation") {
        state.formation = payload["formation"].get<std::string>();
        if (payload.contains("spacing")) {
            state.formationSpacing = payload["spacing"].get<double>();
        }
        applyFormationWaypoints(*engine, state);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Formation updated to " + state.formation + " (spacing " + std::to_string(static_cast<int>(state.formationSpacing)) + "m).");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "reset") {
        int count = payload.contains("count")
            ? payload["count"].get<int>()
            : static_cast<int>(engine->getAgents().size());
        if (count < 1) count = 16;
        engine = std::make_shared<SimEngine>(env);
        state.rawBus = std::make_shared<InProcessMessageBus>();
        state.faultInjector = std::make_shared<FaultInjector>(state.rawBus);
        state.faultInjector->setDropRate(0.0);
        state.faultInjector->setLatency(std::chrono::milliseconds(0));
        state.faultInjector->setMetrics(engine->getMetrics());
        engine->setPeerBus(state.faultInjector);
        if (state.isRecording && state.recorder) {
            state.recorder->clear();
            engine->setReplayRecorder(state.recorder);
        }
        state.tick = 0;
        state.timestamp = 0.0;
        state.nextDroneId = 1;
        state.faults.clear();
        state.networkFault = {};
        state.isPaused = false;
        spawnInitialSwarm(*engine, state, count);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation reset with " + std::to_string(count) + " drones.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "spawn_drones" || cmd.command == "spawn_drone") {
        int count = payload.contains("count") ? payload["count"].get<int>() : 1;
        spawnInitialSwarm(*engine, state, count);
        applyFormationWaypoints(*engine, state);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Spawned " + std::to_string(count) + " drone(s).");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "remove_drone") {
        auto idOpt = pickTargetDroneId(*engine, payload, false);
        if (!idOpt.has_value()) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "no drones available to remove");
        }
        engine->removeAgent(*idOpt);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Removed drone #" + std::to_string(*idOpt));
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "kill_leader") {
        uint32_t leaderId = 0;
        for (const auto& a : engine->getAgents()) {
            if (a->getState().role == DroneRole::LEADER && a->getState().isAlive) {
                leaderId = a->getState().id;
                break;
            }
        }
        engine->killLeader();
        state.pushFault("Leader", leaderId ? ("Drone #" + std::to_string(leaderId)) : "Leader", "killed", leaderId ? std::optional<uint32_t>(leaderId) : std::nullopt);
        state.pushEvent("CRIT", "SIM-CORE", leaderId ? ("#" + std::to_string(leaderId) + "-LEADER") : "LEADER", "Fault injected: kill_leader");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "kill_drone") {
        auto idOpt = pickTargetDroneId(*engine, payload, true);
        if (!idOpt.has_value()) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "no drones available");
        }
        engine->killDrone(*idOpt);
        state.pushFault("Actuator", "Drone #" + std::to_string(*idOpt), "killed", *idOpt);
        state.pushEvent("CRIT", "SIM-CORE", "#" + std::to_string(*idOpt), "Fault injected: kill_drone");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "fail_motor" || cmd.command == "fail_gps" || cmd.command == "fail_sensors") {
        auto idOpt = pickTargetDroneId(*engine, payload, true);
        if (!idOpt.has_value()) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "no drones available");
        }
        if (cmd.command == "fail_motor") {
            engine->failMotor(*idOpt);
            state.pushFault("Actuator", "Drone #" + std::to_string(*idOpt), "motorFailed", *idOpt);
        } else if (cmd.command == "fail_gps") {
            engine->failGPS(*idOpt);
            state.pushFault("Sensor", "Drone #" + std::to_string(*idOpt), "gpsFailed", *idOpt);
        } else {
            engine->failSensors(*idOpt);
            state.pushFault("Sensor", "Drone #" + std::to_string(*idOpt), "sensorsFailed", *idOpt);
        }
        state.pushEvent("WARN", "SIM-CORE", "#" + std::to_string(*idOpt), "Fault injected: " + cmd.command);
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "degrade_battery") {
        auto idOpt = pickTargetDroneId(*engine, payload, true);
        if (!idOpt.has_value()) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "no drones available");
        }
        double mult = payload["multiplier"].get<double>();
        engine->degradeBattery(*idOpt, mult);
        state.pushFault("Actuator", "Drone #" + std::to_string(*idOpt), "batteryDegrade x" + std::to_string(mult), *idOpt);
        state.pushEvent("WARN", "SIM-CORE", "#" + std::to_string(*idOpt), "Battery degradation set to x" + std::to_string(mult));
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "inject_network_fault") {
        if (payload.contains("packetLossPercent")) {
            state.networkFault.packetLossPercent = std::clamp(payload["packetLossPercent"].get<double>(), 0.0, 100.0);
        }
        if (payload.contains("latencyMs")) {
            state.networkFault.latencyMs = std::max(0.0, payload["latencyMs"].get<double>());
        }
        if (payload.contains("duplicateRatePercent")) {
            state.networkFault.duplicateRatePercent = std::clamp(payload["duplicateRatePercent"].get<double>(), 0.0, 100.0);
        }
        if (payload.contains("blackout")) {
            state.networkFault.blackout = payload["blackout"].get<bool>();
        }
        state.faultInjector->setDropRate(state.networkFault.packetLossPercent / 100.0);
        state.faultInjector->setLatency(std::chrono::milliseconds(static_cast<long long>(state.networkFault.latencyMs)));
        state.faultInjector->setDuplicateRate(state.networkFault.duplicateRatePercent / 100.0);
        state.faultInjector->setBlackout(state.networkFault.blackout);
        std::ostringstream desc;
        desc << "+" << state.networkFault.latencyMs << "ms / "
             << state.networkFault.packetLossPercent << "% loss / "
             << state.networkFault.duplicateRatePercent << "% dup"
             << (state.networkFault.blackout ? " / BLACKOUT" : "");
        state.pushFault("Network", "Swarm Mesh", desc.str());
        state.pushEvent("WARN", "MESH-UDP", "FLEET-ALL", "Network fault profile configured: " + desc.str());
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "clear_faults") {
        engine->clearAllFaults();
        state.faults.clear();
        state.networkFault = {};
        state.faultInjector->setDropRate(0.0);
        state.faultInjector->setLatency(std::chrono::milliseconds(0));
        state.faultInjector->setDuplicateRate(0.0);
        state.faultInjector->setBlackout(false);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "All active faults cleared and drones restored.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "replay_clear") {
        if (state.recorder) {
            state.recorder->clear();
        }
        state.pushEvent("INFO", "SIM-CORE", "REPLAY-REC", "Replay buffer cleared.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "replay_save") {
        if (!state.recorder) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "no replay recorder active");
        }
        std::string fname = payload.contains("filename")
            ? payload["filename"].get<std::string>()
            : ("hive_rec_" + state.scenarioId + ".json");
        std::filesystem::create_directories("/tmp/hive_replays");
        const std::string outPath = "/tmp/hive_replays/" + fname;
        state.recorder->setMetadata(0, 0.02, state.scenarioId);
        if (!state.recorder->saveToFile(outPath)) {
            return CommandResult::reject(cmd.requestId, cmd.command, "EXECUTION_FAILED", "failed to save replay file");
        }
        state.pushEvent("INFO", "SIM-CORE", "REPLAY-REC", "Saved HIVE-REC v2 replay to " + outPath);
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "replay_start") {
        state.isRecording = true;
        if (!state.recorder) state.recorder = std::make_shared<ReplayRecorder>();
        engine->setReplayRecorder(state.recorder);
        state.pushEvent("INFO", "SIM-CORE", "REPLAY-REC", "Replay recording enabled.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "replay_stop") {
        state.isRecording = false;
        engine->setReplayRecorder(nullptr);
        state.pushEvent("INFO", "SIM-CORE", "REPLAY-REC", "Replay recording paused.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    return CommandResult::reject(cmd.requestId, cmd.command, "UNKNOWN_COMMAND", "unhandled command");
}

} // namespace

int main(int argc, char** argv) {
    int port = 9002;
    int initialDrones = 16;
    if (argc > 1) {
        port = std::stoi(argv[1]);
    }
    if (argc > 2) {
        initialDrones = std::clamp(std::stoi(argv[2]), 1, MAX_SPAWN_COUNT);
    }

    std::signal(SIGINT, signalHandler);
    std::signal(SIGTERM, signalHandler);

    ServerState state;
    Environment env = buildEnvironmentForScenario(state.scenarioId);
    auto engine = std::make_shared<SimEngine>(env);
    state.faultInjector->setMetrics(engine->getMetrics());
    engine->setPeerBus(state.faultInjector);
    engine->setReplayRecorder(state.recorder);

    spawnInitialSwarm(*engine, state, initialDrones);
    state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "HIVE authoritative bridge initialized with " + std::to_string(initialDrones) + " drones.");

    HiveBridge bridge(engine, port);
    bridge.start();

    std::cout << "HIVE Server (protocol v" << PROTOCOL_VERSION << ") listening on:\n"
              << "  WebSocket: ws://localhost:" << port << WS_ROUTE << "\n"
              << "  Health:    http://localhost:" << port << "/health\n";

    constexpr double kBaseSimDt = 0.02;         // 50 Hz fixed simulation timestep
    constexpr auto kBroadcastInterval = std::chrono::milliseconds(50); // ~20 Hz snapshots
    auto lastBroadcast = std::chrono::steady_clock::now() - kBroadcastInterval;

    while (state.isRunning && !g_shutdownRequested.load()) {
        bool sendImmediate = false;
        while (bridge.hasCommands()) {
            auto cmd = bridge.popCommand();
            auto result = processCommand(engine, env, state, cmd, sendImmediate);
            if (!result.accepted) {
                state.pushEvent("WARN", "SIM-CORE", "BRIDGE-GATE", "Rejected " + cmd.command + " (" + result.requestId + "): " + result.error->code);
            } else if (state.isRecording && state.recorder && cmd.command != "get_status") {
                state.recorder->recordCommandInput({state.tick, state.timestamp, cmd.requestId, cmd.command, cmd.payload});
            }
            bridge.broadcastCommandResult(result);
        }

        if (!state.isPaused) {
            const double scaledDt = kBaseSimDt * state.speedMultiplier;
            engine->tick(scaledDt);
            state.tick++;
            state.timestamp += scaledDt;
        }

        auto now = std::chrono::steady_clock::now();
        if (sendImmediate || (now - lastBroadcast) >= kBroadcastInterval) {
            bridge.broadcastSnapshot(buildSnapshot(*engine, state));
            lastBroadcast = now;
        }

        std::this_thread::sleep_for(std::chrono::milliseconds(20));
    }

    bridge.stop();
    std::cout << "HIVE Server shut down cleanly.\n";
    return 0;
}
