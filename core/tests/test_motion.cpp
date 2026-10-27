#include <gtest/gtest.h>
#include "hive/Motion.hpp"
#include "hive/Environment.hpp"
#include "hive/DroneState.hpp"
#include "hive/Vec3.hpp"

using namespace hive;

TEST(MotionTest, ZeroAccelZeroInitialVelStaysAtRest) {
    DroneState state;
    Environment env;
    Vec3 accel{0, 0, 0};
    
    DroneState next = Motion::integrate(state, accel, 1.0, env);
    EXPECT_DOUBLE_EQ(next.velocity.length(), 0.0);
    EXPECT_DOUBLE_EQ(next.position.x, 0.0);
    EXPECT_DOUBLE_EQ(next.position.y, 0.0);
    EXPECT_DOUBLE_EQ(next.position.z, 0.0);
}

TEST(MotionTest, AccelIsClamped) {
    DroneState state;
    Environment env;
    Vec3 accel{20, 0, 0}; // Above max 12
    
    DroneState next = Motion::integrate(state, accel, 1.0, env);
    EXPECT_DOUBLE_EQ(next.acceleration.length(), 12.0);
    EXPECT_DOUBLE_EQ(next.acceleration.x, 12.0);
    EXPECT_DOUBLE_EQ(next.velocity.x, 12.0);
}

TEST(MotionTest, VelocityNeverExceedsMax) {
    DroneState state;
    Environment env;
    Vec3 accel{12, 0, 0};
    
    // Integrate repeatedly to reach terminal velocity
    for (int i = 0; i < 10; ++i) {
        state = Motion::integrate(state, accel, 1.0, env);
    }
    
    EXPECT_DOUBLE_EQ(state.velocity.length(), 25.0);
    EXPECT_DOUBLE_EQ(state.velocity.x, 25.0);
}

TEST(MotionTest, PositionNeverEscapesBounds) {
    DroneState state;
    state.position = Vec3{490, 0, 0};
    state.velocity = Vec3{25, 0, 0};
    Environment env; // default bounds are roughly [-500, 500] in x and y, [0, 1000] in z
    Vec3 accel{12, 0, 0};
    
    state = Motion::integrate(state, accel, 1.0, env);
    
    EXPECT_LE(state.position.x, 500.0);
    EXPECT_DOUBLE_EQ(state.position.x, 500.0);
    EXPECT_DOUBLE_EQ(state.velocity.x, 0.0); // We zeroed the clamped axis velocity
}
