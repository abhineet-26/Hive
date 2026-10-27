#pragma once

#include <vector>
#include "hive/Vec3.hpp"

namespace hive {

struct WorldBounds {
    double xMin = -500.0;
    double xMax = 500.0;
    double yMin = -500.0;
    double yMax = 500.0;
    double zMin = 0.0;
    double zMax = 1000.0;
};

struct Obstacle {
    Vec3 center;
    double radius;
};

class Environment {
public:
    Environment();
    Environment(const WorldBounds& bounds);

    void addObstacle(const Obstacle& obs);
    const std::vector<Obstacle>& getObstacles() const;
    const WorldBounds& getBounds() const;

    bool containsPoint(const Vec3& point) const;
    Vec3 clampToBounds(const Vec3& point) const;
    
    // Returns true if point is inside any obstacle
    bool isInsideObstacle(const Vec3& point) const;

    // Helper stub for obstacle repulsion (real math comes in TASK-1.6)
    Vec3 obstacleRepulsion(const Vec3& position) const;

private:
    WorldBounds m_bounds;
    std::vector<Obstacle> m_obstacles;
};

} // namespace hive
