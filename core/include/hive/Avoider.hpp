#pragma once

#include "hive/Vec3.hpp"
#include "hive/DroneState.hpp"
#include "hive/Environment.hpp"
#include <vector>

namespace hive {

class Avoider {
public:
    static constexpr double SEPARATION_RADIUS = 60.0;

    static Vec3 seek(const Vec3& position, const Vec3& target);
    
    static Vec3 separation(const Vec3& position, const std::vector<DroneState>& neighbors, double radius = SEPARATION_RADIUS);
    
    static Vec3 obstacleRepulsion(const Vec3& position, const std::vector<Obstacle>& obstacles);
    
    static Vec3 computeSteering(const Vec3& position, const Vec3& target, const std::vector<DroneState>& neighbors, const std::vector<Obstacle>& obstacles);
};

} // namespace hive
