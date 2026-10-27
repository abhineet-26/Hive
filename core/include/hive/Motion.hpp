#pragma once

#include "hive/DroneState.hpp"
#include "hive/Environment.hpp"

namespace hive {

namespace Motion {
    constexpr double MAX_ACCELERATION = 12.0;
    constexpr double MAX_VELOCITY = 25.0;

    // Integrates motion given a desired acceleration and time step.
    // Clamps acceleration to MAX_ACCELERATION and velocity to MAX_VELOCITY.
    // Clamps position to the world bounds defined in the Environment.
    // Returns the new DroneState, keeping it a pure function.
    DroneState integrate(const DroneState& state, const Vec3& desiredAcceleration, double dt, const Environment& env);
}

} // namespace hive
