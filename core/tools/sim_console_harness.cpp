#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include <iostream>
#include <memory>
#include <thread>
#include <chrono>

using namespace hive;

int main() {
    Environment env;
    SimEngine engine(env);

    // Spawn 10 drones
    for (int i = 1; i <= 10; ++i) {
        auto agent = std::make_unique<DroneAgent>(i, Vec3{i * 10.0, i * 10.0, 0.0});
        agent->setWaypoint(Vec3{0.0, 0.0, 0.0});
        engine.addAgent(std::move(agent));
    }

    std::cout << "Starting Simulation Console Harness...\n";

    double dt = 0.1;
    for (int tick = 0; tick < 100; ++tick) {
        engine.tick(dt);
        
        std::cout << "Tick " << tick << ":\n";
        for (const auto& agent : engine.getAgents()) {
            const DroneState& state = agent->getState();
            std::cout << "  Drone " << state.id 
                      << " Pos: (" << state.position.x << ", " << state.position.y << ", " << state.position.z << ")"
                      << " Vel: (" << state.velocity.x << ", " << state.velocity.y << ", " << state.velocity.z << ")\n";
        }
        std::cout << "----------------------------------------\n";
        
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }

    std::cout << "Simulation finished.\n";
    return 0;
}
