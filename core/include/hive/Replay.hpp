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

struct ReplayEventMarker {
    uint64_t tick = 0;
    double timestamp = 0.0;
    std::string severity;
    std::string message;
};

struct ReplayCommandEntry {
    uint64_t tick = 0;
    double timestamp = 0.0;
    std::string requestId;
    std::string command;
    std::string payload;
};

class ReplayRecorder {
public:
    static constexpr size_t MAX_EVENT_MARKERS = 500;
    static constexpr size_t MAX_COMMAND_ENTRIES = 500;

    void recordFrame(uint64_t tick, double timestamp, const std::vector<DroneState>& states);
    void setMaxFrames(size_t maxFrames);
    void setMetadata(uint64_t seed, double dt, const std::string& scenarioId);
    void recordEventMarker(const ReplayEventMarker& marker);
    void recordCommandInput(const ReplayCommandEntry& entry);
    bool saveToFile(const std::string& filename) const;
    void clear();

    const std::vector<ReplayFrame>& getFrames() const { return m_frames; }
    const std::vector<ReplayEventMarker>& getEventMarkers() const { return m_eventMarkers; }
    const std::vector<ReplayCommandEntry>& getCommandLog() const { return m_commandLog; }
    uint64_t getSeed() const { return m_seed; }
    double getDt() const { return m_dt; }
    const std::string& getScenarioId() const { return m_scenarioId; }
    size_t getMaxFrames() const { return m_maxFrames; }

private:
    std::vector<ReplayFrame> m_frames;
    std::vector<ReplayEventMarker> m_eventMarkers;
    std::vector<ReplayCommandEntry> m_commandLog;
    size_t m_maxFrames = 1000;
    uint64_t m_seed = 0;
    double m_dt = 0.0;
    std::string m_scenarioId;
};

class ReplayReader {
public:
    bool loadFromFile(const std::string& filename);
    const ReplayFrame& getFrame(uint64_t index) const;
    size_t getFrameCount() const;
    
    // Finds the frame index closest to or at the given tick/timestamp
    size_t findFrameByTick(uint64_t tick) const;
    size_t findFrameByTime(double time) const;

    int getVersion() const { return m_version; }
    uint64_t getSeed() const { return m_seed; }
    double getDt() const { return m_dt; }
    const std::string& getScenarioId() const { return m_scenarioId; }
    const std::vector<ReplayEventMarker>& getEventMarkers() const { return m_eventMarkers; }
    const std::vector<ReplayCommandEntry>& getCommandLog() const { return m_commandLog; }

private:
    std::vector<ReplayFrame> m_frames;
    std::vector<ReplayEventMarker> m_eventMarkers;
    std::vector<ReplayCommandEntry> m_commandLog;
    int m_version = 0;
    uint64_t m_seed = 0;
    double m_dt = 0.0;
    std::string m_scenarioId;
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
