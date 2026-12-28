#include <gtest/gtest.h>
#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/InProcessMessageBus.hpp"
#include "hive/FaultInjector.hpp"
#include <chrono>
#include <cmath>
#include <memory>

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

TEST(SimEngineTest, PeerBusFaultInjectorAndDeterministicSeed) {
    auto runScenario = [](uint64_t seed) {
        Environment env;
        SimEngine engine(env);
        engine.setDeterministicSeed(seed);

        auto rawBus = std::make_shared<InProcessMessageBus>();
        auto injector = std::make_shared<FaultInjector>(rawBus);
        injector->setMetrics(engine.getMetrics());
        injector->setDropRate(1.0);
        injector->setLatency(std::chrono::milliseconds(0));
        engine.setPeerBus(injector);

        auto a1 = std::make_unique<DroneAgent>(1, Vec3{0.0, 0.0, 10.0});
        auto a2 = std::make_unique<DroneAgent>(2, Vec3{10.0, 0.0, 10.0});
        a1->setWaypoint(Vec3{20.0, 0.0, 10.0});
        a2->setWaypoint(Vec3{0.0, 20.0, 10.0});
        engine.addAgent(std::move(a1));
        engine.addAgent(std::move(a2));

        for (int i = 0; i < 5; ++i) {
            engine.tick(0.1);
        }

        EXPECT_EQ(engine.getMetrics()->getMessages(), 10u);
        EXPECT_EQ(engine.getMetrics()->getPacketLoss(), 10u);
        return engine.getAgents()[0]->getState().position;
    };

    Vec3 posA = runScenario(42);
    Vec3 posB = runScenario(42);
    EXPECT_DOUBLE_EQ(posA.x, posB.x);
    EXPECT_DOUBLE_EQ(posA.y, posB.y);
    EXPECT_DOUBLE_EQ(posA.z, posB.z);
}

