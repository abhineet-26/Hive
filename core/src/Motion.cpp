#include "hive/Motion.hpp"
#include <cmath>

namespace hive {
namespace Motion {

DroneState integrate(const DroneState& state, const Vec3& desiredAcceleration, double dt, const Environment& env) {
    DroneState nextState = state;
    
    // Clamp acceleration
    Vec3 acc = desiredAcceleration;
    double accLen = acc.length();
    if (accLen > MAX_ACCELERATION) {
        acc = acc.normalize() * MAX_ACCELERATION;
    }
    nextState.acceleration = acc;

    // Integrate velocity
    Vec3 newVel = state.velocity + acc * dt;
    
    // Clamp velocity
    double velLen = newVel.length();
    if (velLen > MAX_VELOCITY) {
        newVel = newVel.normalize() * MAX_VELOCITY;
    }
    nextState.velocity = newVel;

    // Integrate position
    Vec3 newPos = state.position + nextState.velocity * dt;

    // Clamp at world bounds
    // Decision: clamp is simpler and matches 'world bounds' language. 
    // We also zero out the velocity along the axis that was clamped to prevent "sliding" forever or building up velocity against a wall.
    nextState.position = env.clampToBounds(newPos);

    if (nextState.position.x != newPos.x) nextState.velocity.x = 0.0;
    if (nextState.position.y != newPos.y) nextState.velocity.y = 0.0;
    if (nextState.position.z != newPos.z) nextState.velocity.z = 0.0;

    // Optionally record trail - simple strategy is one point per integration
    nextState.addTrailPoint(nextState.position);

    return nextState;
}

} // namespace Motion
} // namespace hive
