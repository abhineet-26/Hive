#include <gtest/gtest.h>
#include "hive/HiveBridge.hpp"
#include "hive/HiveProtocol.hpp"
#include "hive/SimEngine.hpp"
#include "hive/Environment.hpp"
#include <chrono>
#include <thread>

TEST(HiveBridgeTest, StartStop) {
    hive::Environment env;
    auto simEngine = std::make_shared<hive::SimEngine>(env);

    hive::HiveBridge bridge(simEngine, 9005);
    bridge.start();
    std::this_thread::sleep_for(std::chrono::milliseconds(50));

    hive::BridgeSnapshot snap;
    snap.simulationTick = 1;
    snap.simulationTimeSeconds = 0.02;
    snap.status = "running";
    snap.metrics = simEngine->getMetrics();

    hive::DroneState state;
    state.id = 1;
    state.role = hive::DroneRole::LEADER;
    state.leaderId = 1;
    state.position = hive::Vec3(1, 2, 3);
    state.velocity = hive::Vec3(4, 5, 6);
    state.state = hive::BehavioralState::IDLE;
    state.battery = 95.0;
    snap.drones.push_back(state);

    // Must not crash when zero clients are connected
    bridge.broadcastSnapshot(snap);
    bridge.broadcastCommandResult(hive::CommandResult::accept("req-1", "play"));

    bridge.stop();
}

TEST(HiveBridgeTest, CommandQueueAndValidation) {
    hive::Environment env;
    auto simEngine = std::make_shared<hive::SimEngine>(env);
    hive::HiveBridge bridge(simEngine, 9006);

    EXPECT_FALSE(bridge.hasCommands());

    // Invalid command rejected immediately without queueing
    auto rejected = bridge.handleRawMessage(R"({"version":1,"type":"control_command","requestId":"r1","command":"rm_rf","payload":{}})");
    ASSERT_TRUE(rejected.has_value());
    EXPECT_FALSE(rejected->accepted);
    ASSERT_TRUE(rejected->error.has_value());
    EXPECT_EQ(rejected->error->code, "UNKNOWN_COMMAND");
    EXPECT_FALSE(bridge.hasCommands());

    // Valid command queued for simulation loop
    auto accepted = bridge.handleRawMessage(R"({"version":1,"type":"control_command","requestId":"r2","command":"spawn_drones","payload":{"count":4}})");
    EXPECT_FALSE(accepted.has_value());
    EXPECT_TRUE(bridge.hasCommands());

    auto cmd = bridge.popCommand();
    EXPECT_EQ(cmd.requestId, "r2");
    EXPECT_EQ(cmd.command, "spawn_drones");
    EXPECT_FALSE(bridge.hasCommands());
}
