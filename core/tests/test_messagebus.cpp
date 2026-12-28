#include <gtest/gtest.h>
#include "hive/InProcessMessageBus.hpp"
#include "hive/DroneAgent.hpp"
#include <cstring>

using namespace hive;

class MessageBusTest : public ::testing::Test {
protected:
    void SetUp() override {
        bus.clear();
    }

    InProcessMessageBus bus;
};

TEST_F(MessageBusTest, SendAndReceive) {
    Message msg;
    msg.senderId = 1;
    msg.sequence = 100;
    msg.type = MessageType::TAG_BEACON;
    msg.payload = {0x01, 0x02, 0x03};

    bus.send(msg);

    // Receiver 2 should get the message
    auto msgs2 = bus.receive(2);
    ASSERT_EQ(msgs2.size(), 1);
    EXPECT_EQ(msgs2[0].senderId, 1);
    EXPECT_EQ(msgs2[0].sequence, 100);
    EXPECT_EQ(msgs2[0].payload.size(), 3);

    // Receiver 3 should also get the message
    auto msgs3 = bus.receive(3);
    ASSERT_EQ(msgs3.size(), 1);
    EXPECT_EQ(msgs3[0].senderId, 1);

    // Receiver 1 (the sender) should NOT get its own message
    auto msgs1 = bus.receive(1);
    EXPECT_EQ(msgs1.size(), 0);
}

TEST_F(MessageBusTest, ReceiveDoesNotReturnOldMessages) {
    Message msg1;
    msg1.senderId = 1;
    msg1.sequence = 100;
    
    bus.send(msg1);

    auto msgs2 = bus.receive(2);
    EXPECT_EQ(msgs2.size(), 1);

    // Call receive again, should be empty
    auto msgs2_again = bus.receive(2);
    EXPECT_EQ(msgs2_again.size(), 0);

    Message msg2;
    msg2.senderId = 1;
    msg2.sequence = 101;
    bus.send(msg2);

    // Should only get the new message
    auto msgs2_new = bus.receive(2);
    ASSERT_EQ(msgs2_new.size(), 1);
    EXPECT_EQ(msgs2_new[0].sequence, 101);
}

TEST_F(MessageBusTest, BoundedHistoryEvictionAndCursorCorrectness) {
    InProcessMessageBus boundedBus(3);

    // Prime receiver 2 cursor at 0 before sends/evictions
    EXPECT_TRUE(boundedBus.receive(2).empty());

    for (uint64_t seq = 1; seq <= 5; ++seq) {
        Message msg;
        msg.senderId = 1;
        msg.sequence = seq;
        boundedBus.send(msg);
    }

    // Receiver 2's stale cursor should advance past evicted messages 1 and 2
    auto msgs2 = boundedBus.receive(2);
    ASSERT_EQ(msgs2.size(), 3);
    EXPECT_EQ(msgs2[0].sequence, 3);
    EXPECT_EQ(msgs2[1].sequence, 4);
    EXPECT_EQ(msgs2[2].sequence, 5);

    // New receiver 3 should start at m_baseIndex (message 3)
    auto msgs3 = boundedBus.receive(3);
    ASSERT_EQ(msgs3.size(), 3);
    EXPECT_EQ(msgs3[0].sequence, 3);
    EXPECT_EQ(msgs3[1].sequence, 4);
    EXPECT_EQ(msgs3[2].sequence, 5);

    // Shrinking maxHistory evicts oldest retained entry (3)
    boundedBus.setMaxHistory(2);
    Message msg6;
    msg6.senderId = 1;
    msg6.sequence = 6;
    boundedBus.send(msg6);

    auto msgs2_next = boundedBus.receive(2);
    ASSERT_EQ(msgs2_next.size(), 1);
    EXPECT_EQ(msgs2_next[0].sequence, 6);

    auto msgs4 = boundedBus.receive(4);
    ASSERT_EQ(msgs4.size(), 2);
    EXPECT_EQ(msgs4[0].sequence, 5);
    EXPECT_EQ(msgs4[1].sequence, 6);
}

TEST_F(MessageBusTest, DroneAgentRejectsBadVersionAndStaleDuplicateSequence) {
    auto makeBeacon = [](uint32_t senderId, uint32_t version, uint64_t sequence, const Vec3& pos) {
        Message msg;
        msg.version = version;
        msg.senderId = senderId;
        msg.sequence = sequence;
        msg.type = MessageType::TAG_BEACON;
        msg.payload.resize(120, 0);

        uint8_t* data = msg.payload.data();
        size_t offset = 0;
        std::memcpy(data + offset, &senderId, sizeof(uint32_t)); offset += 4;
        std::memcpy(data + offset, &pos, sizeof(Vec3)); offset += 24;
        offset += 72; // velocity, acceleration, orientation
        uint32_t roleInt = static_cast<uint32_t>(DroneRole::LEADER);
        std::memcpy(data + offset, &roleInt, sizeof(uint32_t)); offset += 4;
        std::memcpy(data + offset, &senderId, sizeof(uint32_t)); offset += 4;
        double battery = 100.0;
        std::memcpy(data + offset, &battery, sizeof(double)); offset += 8;
        uint32_t stateInt = static_cast<uint32_t>(BehavioralState::IDLE);
        std::memcpy(data + offset, &stateInt, sizeof(uint32_t));
        return msg;
    };

    Environment env;
    DroneAgent agent(2, Vec3(0, 0, 10));
    agent.setMessageBus(&bus);

    // Unsupported version must be ignored (agent stays LEADER of itself)
    bus.send(makeBeacon(1, 2, 1, Vec3(10, 0, 10)));
    agent.tick(0.1, {}, env);
    EXPECT_EQ(agent.getState().role, DroneRole::LEADER);
    EXPECT_EQ(agent.getState().leaderId, 2u);

    // Valid beacon accepted at t = 0.2 (agent follows peer 1)
    bus.send(makeBeacon(1, 1, 5, Vec3(10, 0, 10)));
    agent.tick(0.1, {}, env);
    EXPECT_EQ(agent.getState().role, DroneRole::FOLLOWER);
    EXPECT_EQ(agent.getState().leaderId, 1u);

    // Duplicate (seq 5) and stale (seq 4) beacons must be ignored and must not refresh lastSeenTime
    bus.send(makeBeacon(1, 1, 5, Vec3(-10, 0, 10)));
    bus.send(makeBeacon(1, 1, 4, Vec3(-10, 0, 10)));
    for (int i = 0; i < 3; ++i) {
        agent.tick(0.5, {}, env); // t = 0.7, 1.2, 1.7 (<= 2.0s cache TTL, dt <= LEADER_TIMEOUT)
        EXPECT_EQ(agent.getState().role, DroneRole::FOLLOWER);
    }

    // Advance past 2.0s cache eviction and 1.0s coordinator leader timeout
    agent.tick(0.6, {}, env); // t = 2.3 (evicted from peer cache, coordinator ages 0.6s)
    agent.tick(0.6, {}, env); // t = 2.9 (coordinator ages 1.2s > LEADER_TIMEOUT)
    EXPECT_EQ(agent.getState().role, DroneRole::LEADER);
    EXPECT_EQ(agent.getState().leaderId, 2u);

    // Verify outbound beacons carry version 1 and monotonically incrementing sequence numbers
    auto sent = bus.receive(99);
    uint64_t expectedSeq = 1;
    for (const auto& msg : sent) {
        if (msg.senderId == 2) {
            EXPECT_EQ(msg.version, 1u);
            EXPECT_EQ(msg.sequence, expectedSeq++);
        }
    }
    EXPECT_EQ(expectedSeq, 8u);
}
