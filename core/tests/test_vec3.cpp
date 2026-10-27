#include <gtest/gtest.h>
#include "hive/Vec3.hpp"
#include <cmath>

using namespace hive;

TEST(Vec3Test, DefaultConstructor) {
    Vec3 v;
    EXPECT_DOUBLE_EQ(v.x, 0.0);
    EXPECT_DOUBLE_EQ(v.y, 0.0);
    EXPECT_DOUBLE_EQ(v.z, 0.0);
}

TEST(Vec3Test, NormalizeZeroVector) {
    Vec3 v(0.0, 0.0, 0.0);
    Vec3 normalized = v.normalize();
    EXPECT_DOUBLE_EQ(normalized.x, 0.0);
    EXPECT_DOUBLE_EQ(normalized.y, 0.0);
    EXPECT_DOUBLE_EQ(normalized.z, 0.0);
    EXPECT_FALSE(std::isnan(normalized.x));
    EXPECT_FALSE(std::isnan(normalized.y));
    EXPECT_FALSE(std::isnan(normalized.z));
}

TEST(Vec3Test, DotProduct) {
    Vec3 a(1.0, 2.0, 3.0);
    Vec3 b(4.0, 5.0, 6.0);
    // 1*4 + 2*5 + 3*6 = 4 + 10 + 18 = 32
    EXPECT_DOUBLE_EQ(a.dot(b), 32.0);
}

TEST(Vec3Test, CrossProduct) {
    Vec3 a(1.0, 0.0, 0.0);
    Vec3 b(0.0, 1.0, 0.0);
    Vec3 c = a.cross(b);
    EXPECT_DOUBLE_EQ(c.x, 0.0);
    EXPECT_DOUBLE_EQ(c.y, 0.0);
    EXPECT_DOUBLE_EQ(c.z, 1.0);
}

TEST(Vec3Test, Length) {
    Vec3 v(3.0, 4.0, 0.0);
    EXPECT_DOUBLE_EQ(v.length(), 5.0);
    
    // length matches sqrt(dot(v,v))
    Vec3 v2(1.5, 2.5, 3.5);
    EXPECT_DOUBLE_EQ(v2.length(), std::sqrt(v2.dot(v2)));
}

TEST(Vec3Test, Arithmetic) {
    Vec3 a(1.0, 2.0, 3.0);
    Vec3 b(4.0, 5.0, 6.0);
    Vec3 c = a + b;
    EXPECT_DOUBLE_EQ(c.x, 5.0);
    EXPECT_DOUBLE_EQ(c.y, 7.0);
    EXPECT_DOUBLE_EQ(c.z, 9.0);
    
    Vec3 d = b - a;
    EXPECT_DOUBLE_EQ(d.x, 3.0);
    EXPECT_DOUBLE_EQ(d.y, 3.0);
    EXPECT_DOUBLE_EQ(d.z, 3.0);
    
    Vec3 e = a * 2.0;
    EXPECT_DOUBLE_EQ(e.x, 2.0);
    EXPECT_DOUBLE_EQ(e.y, 4.0);
    EXPECT_DOUBLE_EQ(e.z, 6.0);
}
