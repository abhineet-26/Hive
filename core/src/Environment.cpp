#include "hive/Environment.hpp"
#include <algorithm>

namespace hive {

Environment::Environment() : m_bounds{} {}

Environment::Environment(const WorldBounds& bounds) : m_bounds(bounds) {}

void Environment::addObstacle(const Obstacle& obs) {
    m_obstacles.push_back(obs);
}

const std::vector<Obstacle>& Environment::getObstacles() const {
    return m_obstacles;
}

const WorldBounds& Environment::getBounds() const {
    return m_bounds;
}

bool Environment::containsPoint(const Vec3& point) const {
    return point.x >= m_bounds.xMin && point.x <= m_bounds.xMax &&
           point.y >= m_bounds.yMin && point.y <= m_bounds.yMax &&
           point.z >= m_bounds.zMin && point.z <= m_bounds.zMax;
}

Vec3 Environment::clampToBounds(const Vec3& point) const {
    Vec3 clamped = point;
    clamped.x = std::clamp(clamped.x, m_bounds.xMin, m_bounds.xMax);
    clamped.y = std::clamp(clamped.y, m_bounds.yMin, m_bounds.yMax);
    clamped.z = std::clamp(clamped.z, m_bounds.zMin, m_bounds.zMax);
    return clamped;
}

bool Environment::isInsideObstacle(const Vec3& point) const {
    for (const auto& obs : m_obstacles) {
        Vec3 diff = point - obs.center;
        if (diff.length() <= obs.radius) {
            return true;
        }
    }
    return false;
}

Vec3 Environment::obstacleRepulsion(const Vec3& position) const {
    // Stub: returns a zero vector for now
    return Vec3{0.0, 0.0, 0.0};
}

} // namespace hive
