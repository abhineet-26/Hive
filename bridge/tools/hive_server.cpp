#include "hive/HiveBridge.hpp"
#include "hive/SimEngine.hpp"
#include "hive/Environment.hpp"
#include "hive/DroneAgent.hpp"
#include <iostream>
#include <thread>
#include <chrono>

using namespace hive;

void processCommand(SimEngine& engine, const ControlCommand& cmd, bool& isPaused, bool& isRunning) {
    if (cmd.type == "play") {
        isPaused = false;
        std::cout << "Simulation PLAY" << std::endl;
    } else if (cmd.type == "pause") {
        isPaused = true;
        std::cout << "Simulation PAUSED" << std::endl;
    } else if (cmd.type == "stop") {
        isRunning = false;
        std::cout << "Simulation STOP" << std::endl;
    } else if (cmd.type == "spawn_drone") {
        // Just extract an ID or randomly generate
        static uint32_t nextId = 1000;
        auto agent = std::make_unique<DroneAgent>(nextId++, Vec3{0.0, 0.0, 10.0});
        engine.addAgent(std::move(agent));
        std::cout << "Spawned new drone: " << (nextId - 1) << std::endl;
    } else if (cmd.type == "remove_drone") {
        // Ideally we'd parse the payload, but for now we'll just remove the last one
        auto& agents = engine.getAgents();
        if (!agents.empty()) {
            uint32_t id = agents.back()->getState().id;
            engine.removeAgent(id);
            std::cout << "Removed drone: " << id << std::endl;
        }
    } else if (cmd.type == "kill_leader") {
        engine.killLeader();
        std::cout << "Fault Injected: Kill Leader" << std::endl;
    } else if (cmd.type == "kill_drone") {
        // Find a random follower to kill
        auto& agents = engine.getAgents();
        if (!agents.empty()) {
            uint32_t id = agents.back()->getState().id;
            engine.killDrone(id);
            std::cout << "Fault Injected: Kill Drone " << id << std::endl;
        }
    } else if (cmd.type == "fail_motor") {
        auto& agents = engine.getAgents();
        if (!agents.empty()) {
            uint32_t id = agents.front()->getState().id;
            engine.failMotor(id);
            std::cout << "Fault Injected: Fail Motor " << id << std::endl;
        }
    } else if (cmd.type == "fail_gps") {
        auto& agents = engine.getAgents();
        if (!agents.empty()) {
            uint32_t id = agents.front()->getState().id;
            engine.failGPS(id);
            std::cout << "Fault Injected: Fail GPS " << id << std::endl;
        }
    } else if (cmd.type == "fail_sensors") {
        auto& agents = engine.getAgents();
        if (!agents.empty()) {
            uint32_t id = agents.front()->getState().id;
            engine.failSensors(id);
            std::cout << "Fault Injected: Fail Sensors " << id << std::endl;
        }
    }
}

int main(int argc, char** argv) {
    int port = 9002;
    if (argc > 1) {
        port = std::stoi(argv[1]);
    }

    Environment env;
    auto engine = std::make_shared<SimEngine>(env);

    // Initial drones
    for (int i = 1; i <= 10; ++i) {
        auto agent = std::make_unique<DroneAgent>(i, Vec3{i * 10.0, i * 10.0, 10.0});
        engine->addAgent(std::move(agent));
    }

    HiveBridge bridge(engine, port);
    bridge.start();

    std::cout << "HIVE Server started on ws://localhost:" << port << "/hive\n";

    bool isRunning = true;
    bool isPaused = false;
    double dt = 0.016; // ~60 FPS
    uint64_t tick = 0;
    double timestamp = 0.0;

    while (isRunning) {
        // Process commands
        while (bridge.hasCommands()) {
            auto cmd = bridge.popCommand();
            processCommand(*engine, cmd, isPaused, isRunning);
        }

        if (!isPaused) {
            engine->tick(dt);
            tick++;
            timestamp += dt;

            // Extract states for broadcast
            std::vector<DroneState> states;
            const auto& agents = engine->getAgents();
            states.reserve(agents.size());
            for (const auto& a : agents) {
                states.push_back(a->getState());
            }

            bridge.broadcastSnapshot(tick, timestamp, states);
        }

        // Sleep to roughly match simulation time
        std::this_thread::sleep_for(std::chrono::milliseconds(static_cast<int>(dt * 1000)));
    }

    bridge.stop();
    return 0;
}
