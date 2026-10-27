#pragma once

#include "hive/Vec3.hpp"
#include <vector>
#include <cstdint>

namespace hive {

enum class DroneRole {
    FOLLOWER,
    LEADER
};

enum class BehavioralState {
    IDLE,
    AVOIDING,
    FOLLOWING,
    PATROLLING,
    SEARCHING
};

struct DroneState {
    uint32_t id = 0;
    Vec3 position;
    Vec3 velocity;
    Vec3 acceleration;
    Vec3 orientation;
    
    DroneRole role = DroneRole::FOLLOWER;
    uint32_t leaderId = 0;
    
    double battery = 100.0;
    
    // Trail: capped vector/ring buffer of 200 points
    std::vector<Vec3> trail;
    static constexpr size_t MAX_TRAIL_POINTS = 200;

    BehavioralState state = BehavioralState::IDLE;

    // Fault injection flags
    bool isAlive = true;
    bool motorFailed = false;
    bool gpsFailed = false;
    bool sensorsFailed = false;
    double batteryDegradeRate = 1.0;

    DroneState() = default;

    void addTrailPoint(const Vec3& point) {
        if (trail.size() >= MAX_TRAIL_POINTS) {
            trail.erase(trail.begin());
        }
        trail.push_back(point);
    }
};

} // namespace hive
