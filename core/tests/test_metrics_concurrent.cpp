#include <gtest/gtest.h>
#include "hive/Metrics.hpp"
#include <thread>
#include <vector>

using namespace hive;

TEST(MetricsTest, ConcurrentIncrement) {
    Metrics metrics;
    const int numThreads = 10;
    const int incrementsPerThread = 10000;
    
    auto worker = [&]() {
        for (int i = 0; i < incrementsPerThread; ++i) {
            metrics.incrementCollisions();
            metrics.incrementMessages();
            metrics.incrementLeaderChanges();
            metrics.incrementPacketLoss();
        }
    };
    
    std::vector<std::thread> threads;
    for (int i = 0; i < numThreads; ++i) {
        threads.emplace_back(worker);
    }
    
    for (auto& t : threads) {
        t.join();
    }
    
    uint64_t expected = numThreads * incrementsPerThread;
    EXPECT_EQ(metrics.getCollisions(), expected);
    EXPECT_EQ(metrics.getMessages(), expected);
    EXPECT_EQ(metrics.getLeaderChanges(), expected);
    EXPECT_EQ(metrics.getPacketLoss(), expected);
}
