#pragma once

#include "hive/MessageBus.hpp"
#include <string>
#include <vector>

namespace hive {

class UdpMessageBus : public MessageBus {
public:
    UdpMessageBus(const std::string& multicastGroup, int port);
    ~UdpMessageBus() override;

    // Prevent copy/move
    UdpMessageBus(const UdpMessageBus&) = delete;
    UdpMessageBus& operator=(const UdpMessageBus&) = delete;
    UdpMessageBus(UdpMessageBus&&) = delete;
    UdpMessageBus& operator=(UdpMessageBus&&) = delete;

    void send(const Message& msg) override;
    std::vector<Message> receive(uint32_t receiverId) override;

private:
    int m_socket;
    std::string m_multicastGroup;
    int m_port;

    // Helper methods for simple binary serialization
    static std::vector<uint8_t> serialize(const Message& msg);
    static bool deserialize(const std::vector<uint8_t>& data, Message& msg);
};

} // namespace hive
