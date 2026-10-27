#include <gtest/gtest.h>
#include "hive/Coordinator.hpp"

using namespace hive;

TEST(CoordinatorTest, ElectionAndTimeoutSequence) {
    // "3 drones (1,2,3) -> leader is 1; kill 1 -> leader becomes 2;
    // kill 2 -> leader becomes 3; a follower tolerates one missed beacon
    // without immediately re-electing"
    
    DroneState me;
    me.id = 3;
    
    DroneState d1, d2;
    d1.id = 1;
    d1.position = Vec3{10, 10, 10};
    d2.id = 2;
    d2.position = Vec3{20, 20, 20};
    
    Coordinator coord;
    
    // Initial state: everyone is present
    coord.receivePeerStates({d1, d2});
    me = coord.update(me, 0.1);
    
    EXPECT_EQ(me.role, DroneRole::FOLLOWER);
    EXPECT_EQ(me.leaderId, 1u);
    ASSERT_TRUE(coord.getTargetPosition().has_value());
    EXPECT_DOUBLE_EQ(coord.getTargetPosition()->x, 10.0 + (3 - 1) * 15.0); // 40
    
    // Kill 1 -> simulate by missing one beacon, dt = 0.5s
    coord.receivePeerStates({d2}); // Only received d2
    me = coord.update(me, 0.5);
    
    // Tolerates one missed beacon without immediately re-electing (timeout = 1.0)
    EXPECT_EQ(me.leaderId, 1u);
    
    // Another 0.6 seconds pass (total 1.1s since d1 was last seen)
    coord.receivePeerStates({d2});
    me = coord.update(me, 0.6);
    
    // d1 is now timed out, leader becomes 2
    EXPECT_EQ(me.leaderId, 2u);
    EXPECT_EQ(me.role, DroneRole::FOLLOWER);
    ASSERT_TRUE(coord.getTargetPosition().has_value());
    EXPECT_DOUBLE_EQ(coord.getTargetPosition()->x, 20.0 + (3 - 2) * 15.0); // 35
    
    // Kill 2 -> leader becomes 3
    // Wait 1.1 seconds without any peer states
    me = coord.update(me, 1.1);
    EXPECT_EQ(me.leaderId, 3u);
    EXPECT_EQ(me.role, DroneRole::LEADER);
    EXPECT_FALSE(coord.getTargetPosition().has_value());
}
