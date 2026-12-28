#pragma once

#include "hive/MessageBus.hpp"
#include "hive/Metrics.hpp"
#include <memory>
#include <queue>
#include <chrono>
#include <mutex>
#include <random>

namespace hive {

class FaultInjector : public MessageBus {
public:
    explicit FaultInjector(std::shared_ptr<MessageBus> underlyingBus);
    ~FaultInjector() override = default;

    // Set packet drop rate (0.0 = no drop, 1.0 = all drop)
    void setDropRate(double rate);

    // Set packet duplicate rate (0.0 = no duplicate, 1.0 = duplicate all)
    void setDuplicateRate(double rate);

    // Enable or disable complete outbound blackout
    void setBlackout(bool enabled);

    // Set simulated latency and jitter
    void setLatency(std::chrono::milliseconds baseLatency, std::chrono::milliseconds jitter = std::chrono::milliseconds(0));

    void setMetrics(std::shared_ptr<Metrics> metrics) { m_metrics = metrics; }

    void send(const Message& msg) override;
    std::vector<Message> receive(uint32_t receiverId) override;

private:
    std::shared_ptr<MessageBus> m_bus;
    std::shared_ptr<Metrics> m_metrics;
    
    double m_dropRate = 0.0;
    double m_duplicateRate = 0.0;
    bool m_blackout = false;
    std::chrono::milliseconds m_baseLatency{0};
    std::chrono::milliseconds m_jitter{0};

    std::mt19937 m_rng;
    std::uniform_real_distribution<double> m_dropDist{0.0, 1.0};

    struct DelayedMessage {
        std::chrono::steady_clock::time_point deliveryTime;
        Message msg;
        
        bool operator>(const DelayedMessage& other) const {
            return deliveryTime > other.deliveryTime;
        }
    };

    std::mutex m_mutex;
    std::priority_queue<DelayedMessage, std::vector<DelayedMessage>, std::greater<DelayedMessage>> m_sendQueue;

    void flushRipeMessages();
};

} // namespace hive
