#include <gtest/gtest.h>
#include "hive/InProcessMessageBus.hpp"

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
