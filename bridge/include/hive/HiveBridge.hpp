#pragma once

#include "hive/SimEngine.hpp"
#include <memory>
#include <thread>
#include <atomic>
#include <mutex>
#include <vector>
#include <string>
#include <queue>

namespace hive {

struct ControlCommand {
    std::string type;     // e.g., "play", "pause", "spawn", "despawn"
    std::string payload;  // JSON payload specific to the command
};

class HiveBridge {
public:
    HiveBridge(std::shared_ptr<SimEngine> simEngine, int port = 9002);
    ~HiveBridge();

    // Start the Crow WebSocket server loop in a background thread
    void start();
    
    // Stop the server
    void stop();

    // To be called from the main Simulation loop to push the latest snapshot
    void broadcastSnapshot(uint64_t tick, double timestamp, const std::vector<DroneState>& states);

    // To be called from the main Simulation loop to process inbound commands
    bool hasCommands() const;
    ControlCommand popCommand();

private:
    std::shared_ptr<SimEngine> m_simEngine;
    int m_port;
    std::atomic<bool> m_running;
    std::thread m_serverThread;
    
    // Crow requires a complex type for App, we use a private impl or a void* 
    // to avoid including crow_all.h in this header and polluting the rest of the project.
    struct Impl;
    std::unique_ptr<Impl> m_impl;

    mutable std::mutex m_commandMutex;
    std::queue<ControlCommand> m_commandQueue;
    
    void serverLoop();
};

} // namespace hive
