#pragma once

#include <cstdint>
#include <vector>
#include <string>

namespace hive {

enum class MessageType {
    TAG_BEACON,
    TAG_CTRL
};

struct Message {
    uint32_t version = 1;
    uint32_t senderId = 0;
    uint64_t sequence = 0;
    uint64_t simulationTick = 0;
    double timestamp = 0.0;
    MessageType type = MessageType::TAG_BEACON;
    std::vector<uint8_t> payload;
};

class MessageBus {
public:
    virtual ~MessageBus() = default;

    virtual void send(const Message& msg) = 0;
    virtual std::vector<Message> receive(uint32_t receiverId) = 0;
};

} // namespace hive
