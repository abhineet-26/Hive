#include "hive/InProcessMessageBus.hpp"

namespace hive {

InProcessMessageBus::InProcessMessageBus(size_t maxHistory)
    : m_maxHistory(maxHistory) {
}

void InProcessMessageBus::send(const Message& msg) {
    std::lock_guard<std::mutex> lock(m_mutex);
    history.push_back(msg);
    while (history.size() > m_maxHistory) {
        history.pop_front();
        ++m_baseIndex;
    }
}

std::vector<Message> InProcessMessageBus::receive(uint32_t receiverId) {
    std::lock_guard<std::mutex> lock(m_mutex);
    std::vector<Message> result;

    uint64_t endIndex = m_baseIndex + history.size();
    auto it = cursors.find(receiverId);
    uint64_t cursor = (it == cursors.end()) ? m_baseIndex : it->second;
    if (cursor < m_baseIndex) {
        cursor = m_baseIndex;
    }

    for (uint64_t idx = cursor; idx < endIndex; ++idx) {
        const auto& msg = history[static_cast<size_t>(idx - m_baseIndex)];
        if (msg.senderId != receiverId) { // don't receive own messages
            result.push_back(msg);
        }
    }

    cursors[receiverId] = endIndex; // Update cursor

    return result;
}

void InProcessMessageBus::setMaxHistory(size_t maxHistory) {
    std::lock_guard<std::mutex> lock(m_mutex);
    m_maxHistory = maxHistory;
    while (history.size() > m_maxHistory) {
        history.pop_front();
        ++m_baseIndex;
    }
}

void InProcessMessageBus::clear() {
    std::lock_guard<std::mutex> lock(m_mutex);
    history.clear();
    cursors.clear();
    m_baseIndex = 0;
}

} // namespace hive
