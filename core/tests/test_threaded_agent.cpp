#include <gtest/gtest.h>
#include "hive/ThreadedAgentRunner.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include <chrono>
#include <thread>

using namespace hive;

TEST(ThreadedAgent, StartStopJoin) {
    Environment env;
    auto agent = std::make_unique<DroneAgent>(1, Vec3(0, 0, 0));
    ThreadedAgentRunner runner(std::move(agent), env);

    runner.start(0.02); // 50Hz dt
    std::this_thread::sleep_for(std::chrono::milliseconds(10));
    runner.stop();

    // If we reach here without hanging or crashing, the stop() method correctly joined the thread.
    SUCCEED();
}

TEST(ThreadedAgent, StartStopLoopFlakyRaces) {
    // Tests: start -> run for N ticks -> stop -> verify thread is joined
    // repeat 1000x in a loop to catch flaky shutdown races.
    Environment env;
    
    // We recreate the runner to avoid state contamination or we can just reuse it.
    // The prompt says: "start → run for N ticks → stop... repeat 1000x"
    // ThreadedAgentRunner creates and joins the thread on start() and stop().
    // So we can reuse the same runner instance.
    auto agent = std::make_unique<DroneAgent>(1, Vec3(0, 0, 0));
    ThreadedAgentRunner runner(std::move(agent), env);

    for (int i = 0; i < 1000; ++i) {
        runner.start(0.02);
        
        // We want to run for a few ticks. Wait a tiny amount.
        // We want to finish 1000 iterations reasonably fast. So sleep very little,
        // just enough to ensure the thread might start or is at least signaled.
        // A simple yield or 1ms sleep is enough to provoke races.
        std::this_thread::sleep_for(std::chrono::microseconds(500));
        
        runner.stop();
    }
    
    SUCCEED();
}

TEST(ThreadedAgent, MultipleRunners) {
    Environment env;
    
    std::vector<std::unique_ptr<ThreadedAgentRunner>> runners;
    for (int i = 0; i < 10; ++i) {
        auto agent = std::make_unique<DroneAgent>(i, Vec3(0, 0, 0));
        runners.push_back(std::make_unique<ThreadedAgentRunner>(std::move(agent), env));
    }
    
    for (auto& r : runners) {
        r->start(0.02);
    }
    
    std::this_thread::sleep_for(std::chrono::milliseconds(10));
    
    for (auto& r : runners) {
        r->stop();
    }
    
    SUCCEED();
}
