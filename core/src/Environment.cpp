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

void Environment::setWeatherState(const WeatherState& state) {
    m_weather = state;
    m_weather.visibilityMeters = std::max(10.0, m_weather.visibilityMeters);
    m_weather.dragMultiplier = std::max(0.5, m_weather.dragMultiplier);
    m_weather.batteryMultiplier = std::max(0.5, m_weather.batteryMultiplier);
}

const WeatherState& Environment::getWeatherState() const {
    return m_weather;
}

void Environment::setWeatherCondition(WeatherCondition cond, bool isNight) {
    WeatherState state;
    state.condition = cond;
    state.isNight = isNight;

    switch (cond) {
        case WeatherCondition::CLEAR:
            state.wind = Vec3{0.0, 0.0, 0.0};
            state.visibilityMeters = 1000.0;
            state.dragMultiplier = 1.0;
            state.batteryMultiplier = 1.0;
            break;
        case WeatherCondition::RAINY:
            state.wind = Vec3{3.0, -1.0, 0.0};
            state.visibilityMeters = 180.0;
            state.dragMultiplier = 1.25;
            state.batteryMultiplier = 1.2;
            break;
        case WeatherCondition::FOGGY:
            state.wind = Vec3{1.0, 0.0, 0.0};
            state.visibilityMeters = 65.0;
            state.dragMultiplier = 1.05;
            state.batteryMultiplier = 1.0;
            break;
    }

    m_weather = state;
}

void Environment::addMissionZone(const MissionZone& zone) {
    m_missionZones.push_back(zone);
}

const std::vector<MissionZone>& Environment::getMissionZones() const {
    return m_missionZones;
}

void Environment::clearMissionZones() {
    m_missionZones.clear();
}

bool Environment::isInsideNoFlyZone(const Vec3& point) const {
    for (const auto& zone : m_missionZones) {
        if (!zone.isNoFly || zone.radius <= 0.0) {
            continue;
        }
        Vec3 diff = point - zone.center;
        if (diff.length() <= zone.radius) {
            return true;
        }
    }
    return false;
}

Vec3 Environment::noFlyZoneRepulsion(const Vec3& position) const {
    constexpr double kBufferMeters = 10.0;
    constexpr double kBoundaryStrength = 12.0;

    Vec3 total{0.0, 0.0, 0.0};
    for (const auto& zone : m_missionZones) {
        if (!zone.isNoFly || zone.radius <= 0.0) {
            continue;
        }
        Vec3 diff = position - zone.center;
        double dist = diff.length();
        double influenceRadius = zone.radius + kBufferMeters;
        if (dist >= influenceRadius) {
            continue;
        }

        Vec3 dir = (dist > 1e-6) ? diff.scale(1.0 / dist) : Vec3{1.0, 0.0, 0.0};
        double strength = 0.0;
        if (dist <= zone.radius) {
            strength = kBoundaryStrength + kBoundaryStrength * (zone.radius - dist) / std::max(zone.radius, 1.0);
        } else {
            strength = kBoundaryStrength * (influenceRadius - dist) / kBufferMeters;
        }
        total = total + dir * strength;
    }
    return total;
}

} // namespace hive
