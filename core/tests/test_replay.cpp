#include <gtest/gtest.h>
#include "hive/Replay.hpp"
#include <cstdio> // for remove()
#include <fstream>

using namespace hive;

class ReplayTest : public ::testing::Test {
protected:
    void SetUp() override {
        testFilename = "test_replay_output.json";
    }

    void TearDown() override {
        std::remove(testFilename.c_str());
    }

    std::string testFilename;
};

TEST_F(ReplayTest, RecordAndSaveThenLoad) {
    ReplayRecorder recorder;

    DroneState s1;
    s1.id = 1;
    s1.position = Vec3(10, 20, 30);
    s1.state = BehavioralState::FOLLOWING;

    DroneState s2;
    s2.id = 2;
    s2.position = Vec3(40, 50, 60);
    s2.state = BehavioralState::IDLE;

    recorder.recordFrame(0, 0.0, {s1, s2});
    
    s1.position = Vec3(11, 21, 31);
    s2.position = Vec3(41, 51, 61);
    recorder.recordFrame(1, 0.1, {s1, s2});

    ASSERT_EQ(recorder.getFrames().size(), 2);
    ASSERT_TRUE(recorder.saveToFile(testFilename));

    ReplayReader reader;
    ASSERT_TRUE(reader.loadFromFile(testFilename));
    ASSERT_EQ(reader.getFrameCount(), 2);

    const auto& frame0 = reader.getFrame(0);
    EXPECT_EQ(frame0.tick, 0);
    EXPECT_DOUBLE_EQ(frame0.timestamp, 0.0);
    ASSERT_EQ(frame0.drones.size(), 2);
    EXPECT_EQ(frame0.drones[0].id, 1);
    EXPECT_EQ(frame0.drones[0].position.x, 10.0);
    EXPECT_EQ(frame0.drones[0].state, BehavioralState::FOLLOWING);
    EXPECT_EQ(frame0.drones[1].position.y, 50.0);

    const auto& frame1 = reader.getFrame(1);
    EXPECT_EQ(frame1.tick, 1);
    EXPECT_DOUBLE_EQ(frame1.timestamp, 0.1);
    EXPECT_EQ(frame1.drones[0].position.x, 11.0);
}

TEST_F(ReplayTest, ControllerPlayback) {
    ReplayRecorder recorder;
    for (uint64_t i = 0; i <= 10; ++i) {
        recorder.recordFrame(i, i * 0.1, {});
    }
    recorder.saveToFile(testFilename);

    auto reader = std::make_shared<ReplayReader>();
    reader->loadFromFile(testFilename);

    ReplayController controller(reader);
    EXPECT_FALSE(controller.isPlaying());
    EXPECT_EQ(controller.getCurrentFrameIndex(), 0);

    controller.play();
    EXPECT_TRUE(controller.isPlaying());

    // Update with 0.15s -> should land on frame 1, time 0.15
    controller.update(0.15);
    EXPECT_EQ(controller.getCurrentFrameIndex(), 1);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.15);

    // Update with another 0.1s -> should land on frame 2, time 0.25
    controller.update(0.1);
    EXPECT_EQ(controller.getCurrentFrameIndex(), 2);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.25);

    // Seek to tick 5
    controller.seek(5);
    EXPECT_EQ(controller.getCurrentFrameIndex(), 5);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.5);

    // Seek to time 0.8
    controller.seekTime(0.8);
    EXPECT_EQ(controller.getCurrentFrameIndex(), 8);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.8);

    // Fast forward testing
    controller.setSpeed(2.0);
    controller.update(0.05); // time advances by 0.1
    EXPECT_EQ(controller.getCurrentFrameIndex(), 9);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.9);

    // Pause
    controller.pause();
    controller.update(0.1); // shouldn't advance
    EXPECT_EQ(controller.getCurrentFrameIndex(), 9);
    EXPECT_DOUBLE_EQ(controller.getCurrentTime(), 0.9);
}

TEST_F(ReplayTest, V2RoundTripWithMetadataEventsCommandsAndFaults) {
    ReplayRecorder recorder;
    recorder.setMetadata(424242ULL, 0.05, "scenario-storm-01");
    recorder.recordEventMarker({1, 0.05, "WARN", "GPS degraded"});
    recorder.recordCommandInput({2, 0.10, "req-1", "inject_fault", R"({"id":7,"fault":"motor"})"});

    DroneState d;
    d.id = 7;
    d.position = Vec3(1, 2, 3);
    d.isAlive = false;
    d.motorFailed = true;
    d.gpsFailed = true;
    d.sensorsFailed = true;
    d.batteryDegradeRate = 2.5;
    recorder.recordFrame(1, 0.05, {d});

    ASSERT_EQ(recorder.getSeed(), 424242ULL);
    ASSERT_DOUBLE_EQ(recorder.getDt(), 0.05);
    ASSERT_EQ(recorder.getScenarioId(), "scenario-storm-01");
    ASSERT_EQ(recorder.getEventMarkers().size(), 1);
    ASSERT_EQ(recorder.getCommandLog().size(), 1);
    ASSERT_TRUE(recorder.saveToFile(testFilename));

    ReplayReader reader;
    ASSERT_TRUE(reader.loadFromFile(testFilename));
    EXPECT_EQ(reader.getVersion(), 2);
    EXPECT_EQ(reader.getSeed(), 424242ULL);
    EXPECT_DOUBLE_EQ(reader.getDt(), 0.05);
    EXPECT_EQ(reader.getScenarioId(), "scenario-storm-01");

    ASSERT_EQ(reader.getEventMarkers().size(), 1);
    EXPECT_EQ(reader.getEventMarkers()[0].tick, 1);
    EXPECT_DOUBLE_EQ(reader.getEventMarkers()[0].timestamp, 0.05);
    EXPECT_EQ(reader.getEventMarkers()[0].severity, "WARN");
    EXPECT_EQ(reader.getEventMarkers()[0].message, "GPS degraded");

    ASSERT_EQ(reader.getCommandLog().size(), 1);
    EXPECT_EQ(reader.getCommandLog()[0].tick, 2);
    EXPECT_DOUBLE_EQ(reader.getCommandLog()[0].timestamp, 0.10);
    EXPECT_EQ(reader.getCommandLog()[0].requestId, "req-1");
    EXPECT_EQ(reader.getCommandLog()[0].command, "inject_fault");
    EXPECT_EQ(reader.getCommandLog()[0].payload, R"({"id":7,"fault":"motor"})");

    ASSERT_EQ(reader.getFrameCount(), 1);
    const auto& loaded = reader.getFrame(0).drones[0];
    EXPECT_FALSE(loaded.isAlive);
    EXPECT_TRUE(loaded.motorFailed);
    EXPECT_TRUE(loaded.gpsFailed);
    EXPECT_TRUE(loaded.sensorsFailed);
    EXPECT_DOUBLE_EQ(loaded.batteryDegradeRate, 2.5);

    recorder.clear();
    EXPECT_TRUE(recorder.getFrames().empty());
    EXPECT_TRUE(recorder.getEventMarkers().empty());
    EXPECT_TRUE(recorder.getCommandLog().empty());
}

TEST_F(ReplayTest, LegacyV1ArrayLoadCompatibility) {
    {
        std::ofstream out(testFilename);
        out << R"([{"tick":5,"timestamp":0.5,"drones":[{"id":3,"position":{"x":1,"y":2,"z":3},"velocity":{"x":0,"y":0,"z":0},"acceleration":{"x":0,"y":0,"z":0},"orientation":{"x":0,"y":0,"z":0},"role":0,"leaderId":0,"battery":80.0,"state":0}]}])";
    }

    ReplayReader reader;
    ASSERT_TRUE(reader.loadFromFile(testFilename));
    EXPECT_EQ(reader.getVersion(), 1);
    EXPECT_EQ(reader.getSeed(), 0ULL);
    EXPECT_DOUBLE_EQ(reader.getDt(), 0.0);
    EXPECT_TRUE(reader.getScenarioId().empty());
    EXPECT_TRUE(reader.getEventMarkers().empty());
    EXPECT_TRUE(reader.getCommandLog().empty());
    ASSERT_EQ(reader.getFrameCount(), 1);
    const auto& d = reader.getFrame(0).drones[0];
    EXPECT_EQ(d.id, 3);
    EXPECT_TRUE(d.isAlive);
    EXPECT_FALSE(d.motorFailed);
    EXPECT_DOUBLE_EQ(d.batteryDegradeRate, 1.0);
}

TEST_F(ReplayTest, RejectsUnknownVersion) {
    {
        std::ofstream out(testFilename);
        out << R"({"version":99,"frames":[]})";
    }

    ReplayReader reader;
    EXPECT_FALSE(reader.loadFromFile(testFilename));
}

TEST_F(ReplayTest, SetMaxFramesEvictsOldest) {
    ReplayRecorder recorder;
    EXPECT_EQ(recorder.getMaxFrames(), 1000u);
    recorder.setMaxFrames(3);
    EXPECT_EQ(recorder.getMaxFrames(), 3u);

    for (uint64_t i = 0; i < 5; ++i) {
        recorder.recordFrame(i, i * 0.1, {});
    }

    const auto& frames = recorder.getFrames();
    ASSERT_EQ(frames.size(), 3u);
    EXPECT_EQ(frames[0].tick, 2u);
    EXPECT_EQ(frames[1].tick, 3u);
    EXPECT_EQ(frames[2].tick, 4u);
}
