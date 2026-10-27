#include <gtest/gtest.h>
#include "hive/Replay.hpp"
#include <cstdio> // for remove()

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
