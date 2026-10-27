#include <gtest/gtest.h>
#include "hive/UdpMessageBus.hpp"
#include <thread>
#include <chrono>

using namespace hive;

TEST(UdpMessageBusTest, SendAndReceive) {
    // Both instances on the same multicast group and port
    std::string group = "239.0.0.1";
    int port = 5005;

    UdpMessageBus bus1(group, port);
    UdpMessageBus bus2(group, port);

    // Give the sockets a moment to join the IGMP group
    std::this_thread::sleep_for(std::chrono::milliseconds(50));

    Message msg;
    msg.senderId = 1;
    msg.sequence = 42;
    msg.type = MessageType::TAG_BEACON;
    msg.payload = {0xDE, 0xAD, 0xBE, 0xEF};

    bus1.send(msg);

    // Give UDP a moment to route through the loopback
    std::this_thread::sleep_for(std::chrono::milliseconds(50));

    // bus2 should receive it (senderId=1, receiverId=2)
    auto received = bus2.receive(2);
    ASSERT_EQ(received.size(), 1);
    EXPECT_EQ(received[0].senderId, 1);
    EXPECT_EQ(received[0].sequence, 42);
    EXPECT_EQ(received[0].payload, msg.payload);

    // bus1 should NOT receive it because we filter out senderId == receiverId
    auto receivedSelf = bus1.receive(1);
    EXPECT_EQ(receivedSelf.size(), 0);
}
