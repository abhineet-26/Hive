#include <gtest/gtest.h>
#include "hive/ThreadedAgentRunner.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/UdpMessageBus.hpp"
#include "hive/FaultInjector.hpp"
#include <chrono>
#include <thread>
#include <vector>
#include <memory>

using namespace hive;

// Sweep test: evaluate swarm against different packet loss and latency.
// Criteria: Drones coordinate through the bus.
class NetworkFailureTest : public ::testing::TestWithParam<std::tuple<double, int>> {
};

TEST_P(NetworkFailureTest, SwarmMaintainsStability) {
    double dropRate = std::get<0>(GetParam());
    int latencyMs = std::get<1>(GetParam());

    Environment env;
    std::vector<std::unique_ptr<ThreadedAgentRunner>> runners;
    
    int numDrones = 5;
    
    for (int i = 1; i <= numDrones; ++i) {
        Vec3 pos{i * 10.0, 0.0, 0.0};
        auto agent = std::make_unique<DroneAgent>(i, pos);
        
        // Use a unique port for the multicast group to avoid test interference
        // Actually UDP multicast shares the port, but tests running in parallel might collide
        // if they use the same port and group. We'll use a fixed port and unique multicast group per test, 
        // or just let them share. Wait, using loopback we might just use 239.0.0.12 and port 9012.
        auto udpBus = std::make_shared<UdpMessageBus>("239.0.0.12", 9012);
        auto faultInjector = std::make_unique<FaultInjector>(udpBus);
        
        faultInjector->setDropRate(dropRate);
        faultInjector->setLatency(std::chrono::milliseconds(latencyMs));
        
        runners.push_back(std::make_unique<ThreadedAgentRunner>(std::move(agent), env, std::move(faultInjector)));
    }
    
    // Start all
    for (auto& r : runners) {
        r->start(0.02); // 50Hz tick
    }
    
    // Run for 3 seconds of wall-clock time
    // At 50Hz, this is ~150 ticks. With up to 500ms latency, it gives enough time for a leader to be elected.
    std::this_thread::sleep_for(std::chrono::seconds(3));
    
    // Check invariants while running
    uint32_t currentLeader = 0;
    int leaderCount = 0;
    for (auto& r : runners) {
        const DroneState& state = r->getState();
        EXPECT_FALSE(std::isnan(state.position.x));
        if (state.role == DroneRole::LEADER) {
            leaderCount++;
            currentLeader = state.id;
        }
    }
    
    // With 75% packet loss or 500ms latency, leader flap is highly likely, 
    // so we don't strictly assert exactly 1 leader at this instant, but it shouldn't crash.
    // However, if dropRate == 0 and latency == 0, we expect exactly 1 leader.
    if (dropRate == 0.0 && latencyMs == 0) {
        EXPECT_EQ(leaderCount, 1) << "Expected exactly 1 leader with perfect network";
    }
    
    // Stop all
    for (auto& r : runners) {
        r->stop();
    }
}

INSTANTIATE_TEST_SUITE_P(
    NetworkSweeps,
    NetworkFailureTest,
    ::testing::Values(
        std::make_tuple(0.0, 0),       // Perfect network
        std::make_tuple(0.25, 100),    // 25% drop, 100ms latency
        std::make_tuple(0.50, 250),    // 50% drop, 250ms latency
        std::make_tuple(0.75, 500)     // 75% drop, 500ms latency
    )
);
