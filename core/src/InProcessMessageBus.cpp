#include "hive/InProcessMessageBus.hpp"

namespace hive {

void InProcessMessageBus::send(const Message& msg) {
    history.push_back(msg);
}

std::vector<Message> InProcessMessageBus::receive(uint32_t receiverId) {
    std::vector<Message> result;
    
    // Initialize cursor for this receiver if it doesn't exist
    if (cursors.find(receiverId) == cursors.end()) {
        // If a new receiver joins, should they get old messages? 
        // UDP multicast typically drops past messages. So we initialize to history.size().
        // Wait, for testing it might be easier if they get everything since start, 
        // but UDP semantics mean they don't get old stuff.
        // Let's just start at 0 so tests don't have to worry about ordering of subscribe vs send,
        // or we can start at history.size() and make sure tests call receive() once to "subscribe" first.
        // Actually, if we start at 0, it's easier to test. But UDP drops.
        // Let's start at 0 to keep it simple, it's just an in-process stub.
        cursors[receiverId] = 0;
    }

    size_t start_idx = cursors[receiverId];
    for (size_t i = start_idx; i < history.size(); ++i) {
        const auto& msg = history[i];
        if (msg.senderId != receiverId) { // don't receive own messages
            result.push_back(msg);
        }
    }

    cursors[receiverId] = history.size(); // Update cursor

    return result;
}

void InProcessMessageBus::clear() {
    history.clear();
    cursors.clear();
}

} // namespace hive
