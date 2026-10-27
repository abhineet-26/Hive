#include "hive/ThreadedAgentRunner.hpp"
#include <stdexcept>
#include <chrono>

namespace hive {

ThreadedAgentRunner::ThreadedAgentRunner(std::unique_ptr<DroneAgent> agent, const Environment& env, std::unique_ptr<MessageBus> bus)
    : m_agent(std::move(agent)),
      m_environment(env),
      m_bus(std::move(bus)),
      m_running(false) {
    if (!m_agent) {
        throw std::invalid_argument("Cannot construct ThreadedAgentRunner with a null DroneAgent");
    }
    if (m_bus) {
        m_agent->setMessageBus(m_bus.get());
    }
}

ThreadedAgentRunner::~ThreadedAgentRunner() {
    stop();
}

void ThreadedAgentRunner::start(double dt) {
    if (m_running) {
        return; // Already running
    }
    
    m_running = true;
    m_thread = std::thread(&ThreadedAgentRunner::run, this, dt);
}

void ThreadedAgentRunner::stop() {
    if (m_running) {
        m_running = false;
        if (m_thread.joinable()) {
            m_thread.join();
        }
    }
}

const DroneState& ThreadedAgentRunner::getState() const {
    // Note: In a fully concurrent system where other threads read state while
    // this agent is updating it, we would need a mutex or atomic read here.
    // For TASK-8.1, the focus is on thread lifecycle (start/stop/join).
    return m_agent->getState();
}

uint32_t ThreadedAgentRunner::getAgentId() const {
    return m_agent->getState().id;
}

void ThreadedAgentRunner::setPeers(const std::vector<DroneState>& peers) {
    // Note: Similar to getState(), setting this concurrently requires synchronization
    // in a real system. For TASK-8.1 this is just to allow basic functionality.
    m_peers = peers;
}

void ThreadedAgentRunner::run(double dt) {
    while (m_running) {
        m_agent->tick(dt, m_peers, m_environment);
        
        // Sleep to prevent pegging the CPU to 100% and to simulate a fixed timestep.
        // In a real system, this might use a more precise timer to match a target frequency.
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    }
}

} // namespace hive
