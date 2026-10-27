#include <gtest/gtest.h>
#include "hive/DroneState.hpp"

using namespace hive;

TEST(DroneStateTest, DefaultConstruction) {
    DroneState state;
    
    // Position/velocity zeroed (Vec3 defaults to 0)
    EXPECT_DOUBLE_EQ(state.position.x, 0.0);
    EXPECT_DOUBLE_EQ(state.position.y, 0.0);
    EXPECT_DOUBLE_EQ(state.position.z, 0.0);
    
    EXPECT_DOUBLE_EQ(state.velocity.x, 0.0);
    EXPECT_DOUBLE_EQ(state.velocity.y, 0.0);
    EXPECT_DOUBLE_EQ(state.velocity.z, 0.0);
    
    // Battery at 100%
    EXPECT_DOUBLE_EQ(state.battery, 100.0);
    
    // Role defaults to FOLLOWER
    EXPECT_EQ(state.role, DroneRole::FOLLOWER);
    
    // Trail initially empty
    EXPECT_TRUE(state.trail.empty());
}

TEST(DroneStateTest, TrailCapEnforced) {
    DroneState state;
    
    for (size_t i = 0; i < DroneState::MAX_TRAIL_POINTS + 50; ++i) {
        state.addTrailPoint(Vec3(static_cast<double>(i), 0.0, 0.0));
    }
    
    EXPECT_EQ(state.trail.size(), DroneState::MAX_TRAIL_POINTS);
    
    // The first element should be the 50th one added (index 50)
    EXPECT_DOUBLE_EQ(state.trail.front().x, 50.0);
}
