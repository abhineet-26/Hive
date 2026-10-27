#pragma once

#include "MessageBus.hpp"
#include <unordered_map>
#include <vector>

namespace hive {

class InProcessMessageBus : public MessageBus {
public:
    void send(const Message& msg) override;
    std::vector<Message> receive(uint32_t receiverId) override;

    // Helper to reset the bus state (useful for tests)
    void clear();

private:
    std::vector<Message> history;
    std::unordered_map<uint32_t, size_t> cursors;
};

} // namespace hive
