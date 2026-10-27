#include <gtest/gtest.h>
#include "hive/HiveBridge.hpp"
#include "hive/SimEngine.hpp"
#include "hive/Environment.hpp"
#include <thread>
#include <chrono>

TEST(HiveBridgeTest, StartStop) {
    hive::Environment env;
    auto simEngine = std::make_shared<hive::SimEngine>(env);
    
    // Choose an arbitrary port for testing
    hive::HiveBridge bridge(simEngine, 9005);
    
    // Test starting and stopping the bridge
    bridge.start();
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
    
    // Create some dummy states to broadcast
    std::vector<hive::DroneState> states;
    hive::DroneState state;
    state.id = 1;
    state.position = hive::Vec3(1, 2, 3);
    state.velocity = hive::Vec3(4, 5, 6);
    state.state = hive::BehavioralState::IDLE;
    state.battery = 95.0f;
    states.push_back(state);
    
    // This should run without crashing, even if no clients are connected
    bridge.broadcastSnapshot(1, 0.016, states);
    
    // Stop the server
    bridge.stop();
}

TEST(HiveBridgeTest, CommandQueue) {
    hive::Environment env;
    auto simEngine = std::make_shared<hive::SimEngine>(env);
    
    hive::HiveBridge bridge(simEngine, 9006);
    
    EXPECT_FALSE(bridge.hasCommands());
    
    // In a real scenario, commands are injected by WebSocket messages.
    // For unit testing, since commandQueue is private and we only expose popCommand(),
    // we would ideally use a WebSocket client to send a command. However, testing WebSocket
    // clients in GTest without external dependencies is tricky. We are just verifying
    // that the hasCommands() and popCommand() don't crash.
    auto cmd = bridge.popCommand();
    EXPECT_EQ(cmd.type, "");
}
