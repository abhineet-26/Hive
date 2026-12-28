#pragma once

#include "MessageBus.hpp"
#include <cstddef>
#include <cstdint>
#include <deque>
#include <mutex>
#include <unordered_map>
#include <vector>

namespace hive {

class InProcessMessageBus : public MessageBus {
public:
    explicit InProcessMessageBus(size_t maxHistory = 4096);

    void send(const Message& msg) override;
    std::vector<Message> receive(uint32_t receiverId) override;

    void setMaxHistory(size_t maxHistory);

    // Helper to reset the bus state (useful for tests)
    void clear();

private:
    std::mutex m_mutex;
    std::deque<Message> history;
    std::unordered_map<uint32_t, uint64_t> cursors;
    size_t m_maxHistory;
    uint64_t m_baseIndex = 0;
};

} // namespace hive
