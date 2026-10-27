#include <gtest/gtest.h>
#include "hive/Avoider.hpp"
#include "hive/DroneState.hpp"
#include "hive/Environment.hpp"

using namespace hive;

TEST(Avoider, Seek) {
    Vec3 pos{0.0, 0.0, 0.0};
    Vec3 target{10.0, 0.0, 0.0};
    
    Vec3 steer = Avoider::seek(pos, target);
    EXPECT_DOUBLE_EQ(steer.x, 1.0);
    EXPECT_DOUBLE_EQ(steer.y, 0.0);
    EXPECT_DOUBLE_EQ(steer.z, 0.0);
    
    // When exactly on target
    steer = Avoider::seek(pos, pos);
    EXPECT_DOUBLE_EQ(steer.x, 0.0);
    EXPECT_DOUBLE_EQ(steer.y, 0.0);
    EXPECT_DOUBLE_EQ(steer.z, 0.0);
}

TEST(Avoider, Separation) {
    Vec3 pos{0.0, 0.0, 0.0};
    
    DroneState neighbor;
    neighbor.position = Vec3{10.0, 0.0, 0.0}; // within radius
    
    std::vector<DroneState> neighbors;
    neighbors.push_back(neighbor);
    
    Vec3 steer = Avoider::separation(pos, neighbors, 60.0);
    // Should point away from neighbor, so in -x direction
    EXPECT_DOUBLE_EQ(steer.x, -0.1);
    EXPECT_DOUBLE_EQ(steer.y, 0.0);
    EXPECT_DOUBLE_EQ(steer.z, 0.0);
    
    // Beyond radius
    neighbor.position = Vec3{100.0, 0.0, 0.0};
    neighbors[0] = neighbor;
    steer = Avoider::separation(pos, neighbors, 60.0);
    EXPECT_DOUBLE_EQ(steer.x, 0.0);
    EXPECT_DOUBLE_EQ(steer.y, 0.0);
    EXPECT_DOUBLE_EQ(steer.z, 0.0);
}

TEST(Avoider, ObstacleRepulsion) {
    Vec3 pos{0.0, 0.0, 0.0};
    
    Environment env;
    env.addObstacle(Obstacle{Vec3{15.0, 0.0, 0.0}, 10.0}); // Radius 10, margin 20 -> avoid range 30
    
    Vec3 steer = Avoider::obstacleRepulsion(pos, env.getObstacles());
    // Should push away from obstacle center (which is at +x), so push -x
    // Distance = 15.0, radius = 10.0, surface = 5.0 -> 1.0/5.0 = 0.2
    EXPECT_DOUBLE_EQ(steer.x, -0.2);
    EXPECT_DOUBLE_EQ(steer.y, 0.0);
    EXPECT_DOUBLE_EQ(steer.z, 0.0);
}

TEST(Avoider, CombinedSteering) {
    Vec3 pos{0.0, 0.0, 0.0};
    Vec3 target{0.0, 10.0, 0.0}; // seek +y
    
    DroneState neighbor;
    neighbor.position = Vec3{0.0, -10.0, 0.0}; // separation +y
    std::vector<DroneState> neighbors{neighbor};
    
    Environment env;
    env.addObstacle(Obstacle{Vec3{0.0, -15.0, 0.0}, 10.0}); // repulsion +y
    
    Vec3 total = Avoider::computeSteering(pos, target, neighbors, env.getObstacles());
    
    // The expected result should point strictly in +y because all components point +y
    EXPECT_DOUBLE_EQ(total.x, 0.0);
    EXPECT_DOUBLE_EQ(total.y, 1.0);
    EXPECT_DOUBLE_EQ(total.z, 0.0);
}
