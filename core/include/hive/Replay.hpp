#pragma once

#include "hive/DroneState.hpp"
#include <vector>
#include <string>
#include <memory>
#include <cstdint>

namespace hive {

struct ReplayFrame {
    uint64_t tick = 0;
    double timestamp = 0.0;
    std::vector<DroneState> drones;
};

class ReplayRecorder {
public:
    void recordFrame(uint64_t tick, double timestamp, const std::vector<DroneState>& states);
    bool saveToFile(const std::string& filename) const;
    void clear();

    const std::vector<ReplayFrame>& getFrames() const { return m_frames; }

private:
    std::vector<ReplayFrame> m_frames;
};

class ReplayReader {
public:
    bool loadFromFile(const std::string& filename);
    const ReplayFrame& getFrame(uint64_t index) const;
    size_t getFrameCount() const;
    
    // Finds the frame index closest to or at the given tick/timestamp
    size_t findFrameByTick(uint64_t tick) const;
    size_t findFrameByTime(double time) const;

private:
    std::vector<ReplayFrame> m_frames;
};

class ReplayController {
public:
    explicit ReplayController(std::shared_ptr<ReplayReader> reader);

    void play();
    void pause();
    void seek(uint64_t tick);
    void seekTime(double time);
    void setSpeed(double multiplier);
    
    void update(double dt);
    
    const ReplayFrame& getCurrentFrame() const;
    bool isPlaying() const { return m_playing; }
    double getCurrentTime() const { return m_currentTime; }
    size_t getCurrentFrameIndex() const { return m_currentIndex; }

private:
    std::shared_ptr<ReplayReader> m_reader;
    bool m_playing = false;
    double m_speedMultiplier = 1.0;
    double m_currentTime = 0.0;
    size_t m_currentIndex = 0;
};

} // namespace hive
