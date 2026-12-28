#pragma once

#include "hive/HiveProtocol.hpp"
#include "hive/SimEngine.hpp"
#include <atomic>
#include <memory>
#include <mutex>
#include <queue>
#include <string>
#include <thread>
#include <vector>

namespace hive {

class HiveBridge {
public:
    HiveBridge(std::shared_ptr<SimEngine> simEngine, int port = 9002);
    ~HiveBridge();

    // Start the Crow HTTP/WebSocket server loop in a background thread
    void start();

    // Stop the server and join its thread
    void stop();

    // Broadcast a full protocol v1 snapshot to all connected clients
    void broadcastSnapshot(const BridgeSnapshot& snapshot);

    // Broadcast an explicit command_result acknowledgement/error envelope
    void broadcastCommandResult(const CommandResult& result);

    // Validate and enqueue an inbound raw JSON control_command frame.
    // Returns a CommandResult immediately if rejected; accepted commands are queued for the simulation loop.
    std::optional<CommandResult> handleRawMessage(const std::string& rawJson);

    // Called from the simulation loop to consume validated inbound commands
    bool hasCommands() const;
    ControlCommand popCommand();

    size_t connectedClientCount() const;
    int getPort() const { return m_port; }

private:
    std::shared_ptr<SimEngine> m_simEngine;
    int m_port;
    std::atomic<bool> m_running;
    std::thread m_serverThread;

    struct Impl;
    std::unique_ptr<Impl> m_impl;

    mutable std::mutex m_commandMutex;
    std::queue<ControlCommand> m_commandQueue;

    void serverLoop();
    void broadcastText(const std::string& msg);
};

} // namespace hive
