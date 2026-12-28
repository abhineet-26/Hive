#include <gtest/gtest.h>
#include <nlohmann/json.hpp>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include "hive/CoverageGrid.hpp"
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

TEST(MetricsTest, CoverageCellsAndJsonExport) {
    Metrics metrics;
    EXPECT_EQ(metrics.getResolvedCells(), 0u);
    EXPECT_EQ(metrics.getTotalCells(), 0u);

    metrics.incrementCollisions();
    metrics.incrementMessages();
    metrics.incrementLeaderChanges();
    metrics.incrementPacketLoss();
    metrics.addRecoveryTime(12.5);
    metrics.addTickDuration(4.0);
    metrics.setAverageBattery(87.5);
    metrics.setCoveragePercentage(25.0);
    metrics.setCoverageCells(400, 1600);
    metrics.setActiveDrones(8);

    EXPECT_EQ(metrics.getResolvedCells(), 400u);
    EXPECT_EQ(metrics.getTotalCells(), 1600u);

    const std::string tmpPath = (std::filesystem::temp_directory_path() / "hive_test_metrics.json").string();
    metrics.exportToJson(tmpPath);

    std::ifstream in(tmpPath);
    ASSERT_TRUE(in.is_open());
    nlohmann::json parsed;
    in >> parsed;
    in.close();
    std::remove(tmpPath.c_str());

    EXPECT_EQ(parsed.at("schema_version").get<int>(), 1);
    EXPECT_EQ(parsed.at("collisions").get<uint64_t>(), 1u);
    EXPECT_EQ(parsed.at("messages").get<uint64_t>(), 1u);
    EXPECT_EQ(parsed.at("dropped_packets").get<uint64_t>(), 1u);
    EXPECT_DOUBLE_EQ(parsed.at("avg_recovery_time_ms").get<double>(), 12.5);
    EXPECT_EQ(parsed.at("leader_changes").get<uint64_t>(), 1u);
    EXPECT_DOUBLE_EQ(parsed.at("avg_battery").get<double>(), 87.5);
    EXPECT_DOUBLE_EQ(parsed.at("coverage_percent").get<double>(), 25.0);
    EXPECT_EQ(parsed.at("resolved_cells").get<uint32_t>(), 400u);
    EXPECT_EQ(parsed.at("total_cells").get<uint32_t>(), 1600u);
    EXPECT_DOUBLE_EQ(parsed.at("avg_tick_duration_ms").get<double>(), 4.0);
    EXPECT_EQ(parsed.at("active_drones").get<uint32_t>(), 8u);
}

TEST(CoverageGridTest, DefaultDimensionsAndReset) {
    WorldBounds bounds{-100.0, 100.0, -100.0, 100.0, 0.0, 50.0};
    CoverageGrid grid(bounds);
    EXPECT_EQ(grid.getTotalCells(), 1600u);
    EXPECT_EQ(grid.getVisitedCells(), 0u);
    EXPECT_DOUBLE_EQ(grid.getCoveragePercentage(), 0.0);

    grid.markVisited({0.0, 0.0, 10.0});
    EXPECT_EQ(grid.getVisitedCells(), 1u);

    // Same bounds should preserve visited state
    grid.setBounds(bounds);
    EXPECT_EQ(grid.getVisitedCells(), 1u);

    // Different bounds should reset visited state
    WorldBounds expanded{-200.0, 200.0, -200.0, 200.0, 0.0, 50.0};
    grid.setBounds(expanded);
    EXPECT_EQ(grid.getVisitedCells(), 0u);
    EXPECT_DOUBLE_EQ(grid.getCoveragePercentage(), 0.0);

    grid.markVisited({10.0, 10.0, 0.0});
    EXPECT_EQ(grid.getVisitedCells(), 1u);
    grid.reset();
    EXPECT_EQ(grid.getVisitedCells(), 0u);
}

TEST(CoverageGridTest, MarkingIdempotenceClampingAndPercentage) {
    WorldBounds bounds{0.0, 100.0, 0.0, 100.0, 0.0, 50.0};
    CoverageGrid grid(bounds, 4, 4);
    EXPECT_EQ(grid.getTotalCells(), 16u);

    // Distinct cell + duplicate marking within same cell (x,y in [0, 25))
    grid.markVisited({5.0, 5.0, 0.0});
    grid.markVisited({12.0, 18.0, 25.0});
    EXPECT_EQ(grid.getVisitedCells(), 1u);

    // Out-of-bounds below min clamps to same (0, 0) cell
    grid.markVisited({-50.0, -50.0, 0.0});
    EXPECT_EQ(grid.getVisitedCells(), 1u);

    // Exact max and beyond max clamp to the same (3, 3) corner cell
    grid.markVisited({100.0, 100.0, 0.0});
    grid.markVisited({500.0, 500.0, 0.0});
    EXPECT_EQ(grid.getVisitedCells(), 2u);

    // Two more distinct corner cells: (3, 0) and (0, 3)
    grid.markVisited({100.0, 0.0, 0.0});
    grid.markVisited({0.0, 100.0, 0.0});
    EXPECT_EQ(grid.getVisitedCells(), 4u);
    EXPECT_DOUBLE_EQ(grid.getCoveragePercentage(), 25.0);
}
