#include <gtest/gtest.h>
#include "hive/Metrics.hpp"

using namespace hive;

TEST(MetricsTest, IncrementCounters) {
    Metrics metrics;
    EXPECT_EQ(metrics.getCollisions(), 0);
    EXPECT_EQ(metrics.getMessages(), 0);
    EXPECT_EQ(metrics.getLeaderChanges(), 0);
    EXPECT_EQ(metrics.getPacketLoss(), 0);

    metrics.incrementCollisions();
    metrics.incrementMessages();
    metrics.incrementMessages();
    metrics.incrementLeaderChanges();
    metrics.incrementPacketLoss();
    metrics.incrementPacketLoss();
    metrics.incrementPacketLoss();

    EXPECT_EQ(metrics.getCollisions(), 1);
    EXPECT_EQ(metrics.getMessages(), 2);
    EXPECT_EQ(metrics.getLeaderChanges(), 1);
    EXPECT_EQ(metrics.getPacketLoss(), 3);
}
