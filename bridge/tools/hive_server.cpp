#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/HiveBridge.hpp"
#include "hive/HiveProtocol.hpp"
#include "hive/SimEngine.hpp"
#include <nlohmann/json.hpp>
#include <atomic>
#include <chrono>
#include <cmath>
#include <csignal>
#include <ctime>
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

struct ServerState {
    bool isRunning = true;
    bool isPaused = false;
    uint64_t tick = 0;
    double timestamp = 0.0;
    std::string scenarioId = "GRID-07";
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
        if (events.size() > 50) {
            events.pop_back();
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

void spawnInitialSwarm(SimEngine& engine, ServerState& state, int count) {
    constexpr double kTwoPi = 6.283185307179586;
    for (int i = 0; i < count; ++i) {
        uint32_t id = state.nextDroneId++;
        double angle = (static_cast<double>(i) / std::max(1, count)) * kTwoPi;
        double radius = 35.0 + ((i * 19) % 120);
        double x = std::cos(angle) * radius;
        double y = std::sin(angle) * radius;
        double z = 20.0 + ((i * 3) % 14);
        auto agent = std::make_unique<DroneAgent>(id, Vec3{x, y, z});
        agent->setWaypoint(Vec3{std::cos(angle + 0.5) * 90.0, std::sin(angle + 0.5) * 90.0, 26.0});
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

CommandResult processCommand(std::shared_ptr<SimEngine>& engine, const Environment& env,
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
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "pause") {
        state.isPaused = true;
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation paused via command " + cmd.requestId);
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

    if (cmd.command == "reset") {
        int count = payload.contains("count")
            ? payload["count"].get<int>()
            : static_cast<int>(engine->getAgents().size());
        if (count < 1) count = 16;
        engine = std::make_shared<SimEngine>(env);
        state.tick = 0;
        state.timestamp = 0.0;
        state.nextDroneId = 1;
        state.faults.clear();
        state.isPaused = false;
        spawnInitialSwarm(*engine, state, count);
        state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "Simulation reset with " + std::to_string(count) + " drones.");
        sendImmediateSnapshot = true;
        return CommandResult::accept(cmd.requestId, cmd.command);
    }

    if (cmd.command == "spawn_drones" || cmd.command == "spawn_drone") {
        int count = payload.contains("count") ? payload["count"].get<int>() : 1;
        spawnInitialSwarm(*engine, state, count);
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

    Environment env;
    auto engine = std::make_shared<SimEngine>(env);

    ServerState state;
    spawnInitialSwarm(*engine, state, initialDrones);
    state.pushEvent("INFO", "SIM-CORE", "HOST-DAEMON", "HIVE authoritative bridge initialized with " + std::to_string(initialDrones) + " drones.");

    HiveBridge bridge(engine, port);
    bridge.start();

    std::cout << "HIVE Server (protocol v" << PROTOCOL_VERSION << ") listening on:\n"
              << "  WebSocket: ws://localhost:" << port << WS_ROUTE << "\n"
              << "  Health:    http://localhost:" << port << "/health\n";

    constexpr double kSimDt = 0.02;         // 50 Hz fixed simulation timestep
    constexpr auto kBroadcastInterval = std::chrono::milliseconds(50); // ~20 Hz snapshots
    auto lastBroadcast = std::chrono::steady_clock::now() - kBroadcastInterval;

    while (state.isRunning && !g_shutdownRequested.load()) {
        bool sendImmediate = false;
        while (bridge.hasCommands()) {
            auto cmd = bridge.popCommand();
            auto result = processCommand(engine, env, state, cmd, sendImmediate);
            if (!result.accepted) {
                state.pushEvent("WARN", "SIM-CORE", "BRIDGE-GATE", "Rejected " + cmd.command + " (" + result.requestId + "): " + result.error->code);
            }
            bridge.broadcastCommandResult(result);
        }

        if (!state.isPaused) {
            engine->tick(kSimDt);
            state.tick++;
            state.timestamp += kSimDt;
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
