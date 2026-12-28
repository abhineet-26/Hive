#include "hive/FaultInjector.hpp"
#include <algorithm>

namespace hive {

FaultInjector::FaultInjector(std::shared_ptr<MessageBus> underlyingBus)
    : m_bus(std::move(underlyingBus)),
      m_rng(std::random_device{}()) {
}

void FaultInjector::setDropRate(double rate) {
    std::lock_guard<std::mutex> lock(m_mutex);
    m_dropRate = rate;
}

void FaultInjector::setDuplicateRate(double rate) {
    std::lock_guard<std::mutex> lock(m_mutex);
    m_duplicateRate = std::clamp(rate, 0.0, 1.0);
}

void FaultInjector::setBlackout(bool enabled) {
    std::lock_guard<std::mutex> lock(m_mutex);
    m_blackout = enabled;
}

void FaultInjector::setLatency(std::chrono::milliseconds baseLatency, std::chrono::milliseconds jitter) {
    std::lock_guard<std::mutex> lock(m_mutex);
    m_baseLatency = baseLatency;
    m_jitter = jitter;
}

void FaultInjector::send(const Message& msg) {
    std::unique_lock<std::mutex> lock(m_mutex);

    if (m_blackout) {
        if (m_metrics) m_metrics->incrementPacketLoss();
        return;
    }

    // Roll for packet drop
    if (m_dropRate > 0.0 && m_dropDist(m_rng) < m_dropRate) {
        // Packet dropped, do not send
        if (m_metrics) m_metrics->incrementPacketLoss();
        return;
    }

    bool duplicate = (m_duplicateRate > 0.0 && m_dropDist(m_rng) < m_duplicateRate);

    // Calculate delivery time
    auto delay = m_baseLatency;
    if (m_jitter.count() > 0) {
        std::uniform_int_distribution<long long> jitterDist(-m_jitter.count(), m_jitter.count());
        delay += std::chrono::milliseconds(jitterDist(m_rng));
    }
    
    if (delay.count() < 0) delay = std::chrono::milliseconds(0);

    auto deliveryTime = std::chrono::steady_clock::now() + delay;

    if (delay.count() == 0) {
        // Fast path for zero delay
        lock.unlock();
        m_bus->send(msg);
        if (duplicate) {
            m_bus->send(msg);
        }
        return;
    }

    m_sendQueue.push({deliveryTime, msg});
    if (duplicate) {
        m_sendQueue.push({deliveryTime, msg});
    }
    lock.unlock();

    // Optionally flush ripe messages right away
    flushRipeMessages();
}

std::vector<Message> FaultInjector::receive(uint32_t receiverId) {
    flushRipeMessages();
    return m_bus->receive(receiverId);
}

void FaultInjector::flushRipeMessages() {
    std::lock_guard<std::mutex> lock(m_mutex);
    auto now = std::chrono::steady_clock::now();

    while (!m_sendQueue.empty() && m_sendQueue.top().deliveryTime <= now) {
        m_bus->send(m_sendQueue.top().msg);
        m_sendQueue.pop();
    }
}

} // namespace hive
