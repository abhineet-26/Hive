#pragma once

#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/MessageBus.hpp"
#include <thread>
#include <atomic>
#include <memory>
#include <vector>

namespace hive {

class ThreadedAgentRunner {
public:
    // Takes ownership of the agent and optionally the bus. The environment is passed by reference (must outlive this runner).
    ThreadedAgentRunner(std::unique_ptr<DroneAgent> agent, const Environment& env, std::unique_ptr<MessageBus> bus = nullptr);
    ~ThreadedAgentRunner();

    // Prevent copy and move to ensure stable thread management
    ThreadedAgentRunner(const ThreadedAgentRunner&) = delete;
    ThreadedAgentRunner& operator=(const ThreadedAgentRunner&) = delete;
    ThreadedAgentRunner(ThreadedAgentRunner&&) = delete;
    ThreadedAgentRunner& operator=(ThreadedAgentRunner&&) = delete;

    void start(double dt);
    void stop();

    const DroneState& getState() const;
    uint32_t getAgentId() const;

    // Simulate receiving peer states. In a real threaded setup, this would be thread-safe
    // or passed via a concurrent queue. For now we just provide a thread-safe-ish way to set it
    // if needed, or we just let it run isolated for testing.
    void setPeers(const std::vector<DroneState>& peers);

private:
    void run(double dt);

    std::unique_ptr<DroneAgent> m_agent;
    const Environment& m_environment;
    std::unique_ptr<MessageBus> m_bus;

    std::thread m_thread;
    std::atomic<bool> m_running;

    // For testing/mocking peer states
    std::vector<DroneState> m_peers; 
};

} // namespace hive
