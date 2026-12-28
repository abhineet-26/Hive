#include <gtest/gtest.h>
#include "hive/FaultInjector.hpp"
#include "hive/InProcessMessageBus.hpp"
#include <thread>
#include <chrono>

using namespace hive;

class FaultInjectorTest : public ::testing::Test {
protected:
    std::shared_ptr<InProcessMessageBus> underlyingBus;
    std::shared_ptr<FaultInjector> faultInjector;

    void SetUp() override {
        underlyingBus = std::make_shared<InProcessMessageBus>();
        faultInjector = std::make_shared<FaultInjector>(underlyingBus);
    }
};

TEST_F(FaultInjectorTest, PassthroughWithNoFaults) {
    Message msg;
    msg.senderId = 1;
    msg.type = MessageType::TAG_BEACON;

    faultInjector->send(msg);

    // It should be delivered immediately to the underlying bus
    auto msgs = faultInjector->receive(2);
    ASSERT_EQ(msgs.size(), 1);
    EXPECT_EQ(msgs[0].senderId, 1);
}

TEST_F(FaultInjectorTest, DropAllPackets) {
    faultInjector->setDropRate(1.0); // 100% drop

    Message msg;
    msg.senderId = 1;
    msg.type = MessageType::TAG_BEACON;

    faultInjector->send(msg);

    auto msgs = faultInjector->receive(2);
    EXPECT_TRUE(msgs.empty());
}

TEST_F(FaultInjectorTest, AddLatency) {
    faultInjector->setLatency(std::chrono::milliseconds(50));

    Message msg;
    msg.senderId = 1;
    msg.type = MessageType::TAG_BEACON;

    faultInjector->send(msg);

    // Immediately receive should yield nothing
    auto msgs1 = faultInjector->receive(2);
    EXPECT_TRUE(msgs1.empty());

    // Wait for the latency period
    std::this_thread::sleep_for(std::chrono::milliseconds(60));

    // Now it should be available
    auto msgs2 = faultInjector->receive(2);
    ASSERT_EQ(msgs2.size(), 1);
    EXPECT_EQ(msgs2[0].senderId, 1);
}

TEST_F(FaultInjectorTest, DuplicateAllPackets) {
    faultInjector->setDuplicateRate(1.0);

    Message msg;
    msg.senderId = 1;
    msg.sequence = 7;
    msg.type = MessageType::TAG_BEACON;

    faultInjector->send(msg);

    auto msgs = faultInjector->receive(2);
    ASSERT_EQ(msgs.size(), 2);
    EXPECT_EQ(msgs[0].sequence, 7u);
    EXPECT_EQ(msgs[1].sequence, 7u);
}

TEST_F(FaultInjectorTest, BlackoutDropsAllPacketsAndCountsLoss) {
    auto metrics = std::make_shared<Metrics>();
    faultInjector->setMetrics(metrics);
    faultInjector->setBlackout(true);

    Message msg;
    msg.senderId = 1;
    msg.type = MessageType::TAG_BEACON;

    faultInjector->send(msg);
    faultInjector->send(msg);

    auto msgs = faultInjector->receive(2);
    EXPECT_TRUE(msgs.empty());
    EXPECT_EQ(metrics->getPacketLoss(), 2u);
}
