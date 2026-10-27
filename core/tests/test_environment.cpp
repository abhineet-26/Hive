#include <gtest/gtest.h>
#include "hive/Environment.hpp"
#include "hive/Vec3.hpp"

using namespace hive;

TEST(EnvironmentTest, PointInBounds) {
    Environment env;
    EXPECT_TRUE(env.containsPoint(Vec3{0, 0, 0}));
    EXPECT_TRUE(env.containsPoint(Vec3{500, 500, 1000}));
    EXPECT_TRUE(env.containsPoint(Vec3{-500, -500, 0}));
}

TEST(EnvironmentTest, PointOutOfBounds) {
    Environment env;
    EXPECT_FALSE(env.containsPoint(Vec3{501, 0, 0}));
    EXPECT_FALSE(env.containsPoint(Vec3{0, 501, 0}));
    EXPECT_FALSE(env.containsPoint(Vec3{0, 0, 1001}));
    EXPECT_FALSE(env.containsPoint(Vec3{-501, 0, 0}));
}

TEST(EnvironmentTest, ClampToBounds) {
    Environment env;
    Vec3 p1{600, -600, 1500};
    Vec3 clamped = env.clampToBounds(p1);
    EXPECT_DOUBLE_EQ(clamped.x, 500);
    EXPECT_DOUBLE_EQ(clamped.y, -500);
    EXPECT_DOUBLE_EQ(clamped.z, 1000);
}

TEST(EnvironmentTest, ObstacleContainment) {
    Environment env;
    env.addObstacle(Obstacle{Vec3{10, 10, 10}, 5.0});
    
    EXPECT_TRUE(env.isInsideObstacle(Vec3{10, 10, 10}));
    EXPECT_TRUE(env.isInsideObstacle(Vec3{10 + 4.9, 10, 10}));
    EXPECT_FALSE(env.isInsideObstacle(Vec3{10 + 5.1, 10, 10}));
    EXPECT_FALSE(env.isInsideObstacle(Vec3{0, 0, 0}));
}

TEST(EnvironmentTest, ObstacleRepulsionStub) {
    Environment env;
    Vec3 rep = env.obstacleRepulsion(Vec3{0, 0, 0});
    EXPECT_DOUBLE_EQ(rep.x, 0);
    EXPECT_DOUBLE_EQ(rep.y, 0);
    EXPECT_DOUBLE_EQ(rep.z, 0);
}
