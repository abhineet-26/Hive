#include <gtest/gtest.h>
#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include <memory>
#include <cmath>
#include <iostream>

using namespace hive;

TEST(ScenarioTest, CollisionStressHighDensity) {
    Environment env;
    SimEngine engine(env);

    // Spawn 50 drones very close to each other
    int idCounter = 1;
    for (int x = 0; x < 7; ++x) {
        for (int y = 0; y < 7; ++y) {
            Vec3 pos{x * 2.0, y * 2.0, 0.0};
            auto agent = std::make_unique<DroneAgent>(idCounter++, pos);
            engine.addAgent(std::move(agent));
        }
    }
    
    // Total spawned is 49 drones.

    double dt = 0.1;
    
    // Simulate for 200 ticks (20 seconds) to allow the swarm to spread out via separation
    for (int i = 0; i < 200; ++i) {
        engine.tick(dt);
    }

    // Check invariants and collision distances
    // The separation radius is approx 60m per HIVE_RULES.md, but drones might be closer 
    // depending on the balance of seeking vs separation. 
    // We want to ensure no two drones are at the exact same position (distance near 0).
    // Let's assert distance > 0.5m for all pairs as a hard collision limit.
    const auto& agents = engine.getAgents();
    
    for (size_t i = 0; i < agents.size(); ++i) {
        for (size_t j = i + 1; j < agents.size(); ++j) {
            Vec3 p1 = agents[i]->getState().position;
            Vec3 p2 = agents[j]->getState().position;
            
            double dx = p1.x - p2.x;
            double dy = p1.y - p2.y;
            double dz = p1.z - p2.z;
            double distSq = dx*dx + dy*dy + dz*dz;
            
            EXPECT_GT(distSq, 0.25) << "Drones " << agents[i]->getState().id 
                                    << " and " << agents[j]->getState().id 
                                    << " are too close! distSq=" << distSq;
        }
    }
}
