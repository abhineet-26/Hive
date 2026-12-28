#pragma once

#include <atomic>
#include <cstdint>
#include <string>

namespace hive {

class Metrics {
public:
    void incrementCollisions() { collisions.fetch_add(1, std::memory_order_relaxed); }
    void incrementMessages() { messages.fetch_add(1, std::memory_order_relaxed); }
    void incrementLeaderChanges() { leaderChanges.fetch_add(1, std::memory_order_relaxed); }
    void incrementPacketLoss() { packetLoss.fetch_add(1, std::memory_order_relaxed); }

    void addRecoveryTime(double t) {
        // Accumulate recovery time to compute average later
        // We use compare_exchange loop since atomic<double> fetch_add is available in C++20, but just to be safe
        // (Wait, C++20 has atomic<double>::fetch_add. Let's use standard pattern if it's there or CAS if not)
        auto current = recoveryTimeTotal.load(std::memory_order_relaxed);
        while (!recoveryTimeTotal.compare_exchange_weak(current, current + t, std::memory_order_relaxed));
        recoveryCount.fetch_add(1, std::memory_order_relaxed);
    }

    void addTickDuration(double t) {
        auto current = tickDurationTotal.load(std::memory_order_relaxed);
        while (!tickDurationTotal.compare_exchange_weak(current, current + t, std::memory_order_relaxed));
        tickCount.fetch_add(1, std::memory_order_relaxed);
    }

    void setAverageBattery(double b) { averageBattery.store(b, std::memory_order_relaxed); }
    void setCoveragePercentage(double c) { coveragePercentage.store(c, std::memory_order_relaxed); }
    void setCoverageCells(uint32_t resolved, uint32_t total) {
        resolvedCells.store(resolved, std::memory_order_relaxed);
        totalCells.store(total, std::memory_order_relaxed);
    }
    void setActiveDrones(uint32_t count) { activeDrones.store(count, std::memory_order_relaxed); }

    uint64_t getCollisions() const { return collisions.load(std::memory_order_relaxed); }
    uint64_t getMessages() const { return messages.load(std::memory_order_relaxed); }
    uint64_t getLeaderChanges() const { return leaderChanges.load(std::memory_order_relaxed); }
    uint64_t getPacketLoss() const { return packetLoss.load(std::memory_order_relaxed); }
    
    double getAverageRecoveryTime() const {
        uint64_t count = recoveryCount.load(std::memory_order_relaxed);
        if (count == 0) return 0.0;
        return recoveryTimeTotal.load(std::memory_order_relaxed) / count;
    }

    double getAverageTickDuration() const {
        uint64_t count = tickCount.load(std::memory_order_relaxed);
        if (count == 0) return 0.0;
        return tickDurationTotal.load(std::memory_order_relaxed) / count;
    }
    
    uint64_t getTickCount() const { return tickCount.load(std::memory_order_relaxed); }

    double getAverageBattery() const { return averageBattery.load(std::memory_order_relaxed); }
    double getCoveragePercentage() const { return coveragePercentage.load(std::memory_order_relaxed); }
    uint32_t getResolvedCells() const { return resolvedCells.load(std::memory_order_relaxed); }
    uint32_t getTotalCells() const { return totalCells.load(std::memory_order_relaxed); }
    uint32_t getActiveDrones() const { return activeDrones.load(std::memory_order_relaxed); }

    void exportToJson(const std::string& filepath) const;

private:
    std::atomic<uint64_t> collisions{0};
    std::atomic<uint64_t> messages{0};
    std::atomic<uint64_t> leaderChanges{0};
    std::atomic<uint64_t> packetLoss{0};

    std::atomic<double> recoveryTimeTotal{0.0};
    std::atomic<uint64_t> recoveryCount{0};

    std::atomic<double> averageBattery{100.0};
    std::atomic<double> coveragePercentage{0.0};
    std::atomic<uint32_t> resolvedCells{0};
    std::atomic<uint32_t> totalCells{0};

    std::atomic<double> tickDurationTotal{0.0};
    std::atomic<uint64_t> tickCount{0};
    
    std::atomic<uint32_t> activeDrones{0};
};

} // namespace hive
