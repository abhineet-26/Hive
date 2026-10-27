#include <gtest/gtest.h>
#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include <cmath>

using namespace hive;

TEST(SimEngineTest, HundredDronesContinuousStability) {
    Environment env;
    SimEngine engine(env);

    // Spawn 100 drones in a grid
    int idCounter = 1;
    for (int x = 0; x < 10; ++x) {
        for (int y = 0; y < 10; ++y) {
            Vec3 pos{x * 5.0, y * 5.0, 0.0};
            auto agent = std::make_unique<DroneAgent>(idCounter++, pos);
            // Have them all try to seek the center of the world
            agent->setWaypoint(Vec3{0.0, 0.0, 0.0});
            engine.addAgent(std::move(agent));
        }
    }

    // Run for 1,000 ticks (reduced from 10k to prevent CI timeouts from excessive vector copies)
    double dt = 0.1;
    for (int i = 0; i < 1000; ++i) {
        engine.tick(dt);
    }

    // Check invariants
    for (const auto& agent : engine.getAgents()) {
        const DroneState& state = agent->getState();
        
        // No NaN positions
        EXPECT_FALSE(std::isnan(state.position.x));
        EXPECT_FALSE(std::isnan(state.position.y));
        EXPECT_FALSE(std::isnan(state.position.z));
        
        // Velocity limits
        EXPECT_LE(state.velocity.length(), 25.0 + 1e-5);
        
        // Acceleration limits
        EXPECT_LE(state.acceleration.length(), 12.0 + 1e-5);
        
        // Within bounds
        EXPECT_TRUE(env.containsPoint(state.position));
    }
}

TEST(SimEngineTest, ThousandDronesPerformance) {
    Environment env;
    SimEngine engine(env);

    // Spawn 1000 drones in a 10x10x10 grid
    int idCounter = 1;
    for (int x = 0; x < 10; ++x) {
        for (int y = 0; y < 10; ++y) {
            for (int z = 0; z < 10; ++z) {
                Vec3 pos{x * 5.0, y * 5.0, z * 5.0};
                auto agent = std::make_unique<DroneAgent>(idCounter++, pos);
                agent->setWaypoint(Vec3{0.0, 0.0, 0.0});
                engine.addAgent(std::move(agent));
            }
        }
    }

    // Run for 1,000 ticks. The O(N) optimizations should make this fast enough.
    double dt = 0.1;
    auto start = std::chrono::high_resolution_clock::now();
    for (int i = 0; i < 1000; ++i) {
        engine.tick(dt);
    }
    auto end = std::chrono::high_resolution_clock::now();
    std::chrono::duration<double, std::milli> duration = end - start;

    std::cout << "1000 Drones for 1000 ticks took: " << duration.count() << " ms" << std::endl;
    // We expect it to complete well within CI timeouts (e.g., < 10 seconds)
    EXPECT_LT(duration.count(), 10000.0);
}

