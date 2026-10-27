#include "hive/Avoider.hpp"

namespace hive {

Vec3 Avoider::seek(const Vec3& position, const Vec3& target) {
    Vec3 desired = target - position;
    if (desired.length() > 1e-6) {
        return desired.normalize();
    }
    return Vec3{0.0, 0.0, 0.0};
}

Vec3 Avoider::separation(const Vec3& position, const std::vector<DroneState>& neighbors, double radius) {
    Vec3 force{0.0, 0.0, 0.0};
    int count = 0;

    for (const auto& neighbor : neighbors) {
        Vec3 diff = position - neighbor.position;
        double dist = diff.length();
        
        if (dist > 1e-6 && dist < radius) {
            // Push away inversely proportional to distance
            force = force + (diff.normalize() * (1.0 / dist));
            count++;
        }
    }

    if (count > 0) {
        // Average the force
        force = force * (1.0 / count);
    }
    
    return force;
}

Vec3 Avoider::obstacleRepulsion(const Vec3& position, const std::vector<Obstacle>& obstacles) {
    Vec3 force{0.0, 0.0, 0.0};
    
    // Repulsion from obstacles
    for (const auto& obs : obstacles) {
        Vec3 diff = position - obs.center;
        double dist = diff.length();
        
        // Simple bounding box/sphere avoidance: if close to the obstacle, push away.
        // We'll use a fixed margin for repulsion
        double avoidMargin = obs.radius + 20.0;
        
        if (dist > 1e-6 && dist < avoidMargin) {
            // Stronger repulsion the closer we are to the obstacle surface
            double surfaceDist = std::max(0.1, dist - obs.radius);
            force = force + (diff.normalize() * (1.0 / surfaceDist));
        }
    }
    
    return force;
}

Vec3 Avoider::computeSteering(const Vec3& position, const Vec3& target, const std::vector<DroneState>& neighbors, const std::vector<Obstacle>& obstacles) {
    Vec3 forceSeek = seek(position, target);
    Vec3 forceSep = separation(position, neighbors);
    Vec3 forceObs = obstacleRepulsion(position, obstacles);
    
    // Simplest correct baseline weights
    Vec3 total = forceSeek + forceSep * 2.0 + forceObs * 3.0;
    
    if (total.length() > 1e-6) {
        return total.normalize();
    }
    return total;
}

} // namespace hive
