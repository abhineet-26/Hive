#include "hive/Replay.hpp"
#include <nlohmann/json.hpp>
#include <fstream>
#include <stdexcept>
#include <algorithm>
#include <cstddef>
#include <iostream>

using json = nlohmann::json;

namespace hive {

// Serialization helpers for Vec3
void to_json(json& j, const Vec3& p) {
    j = json{{"x", p.x}, {"y", p.y}, {"z", p.z}};
}

void from_json(const json& j, Vec3& p) {
    j.at("x").get_to(p.x);
    j.at("y").get_to(p.y);
    j.at("z").get_to(p.z);
}

// Serialization helpers for Enums
void to_json(json& j, const DroneRole& r) {
    j = static_cast<int>(r);
}

void from_json(const json& j, DroneRole& r) {
    r = static_cast<DroneRole>(j.get<int>());
}

void to_json(json& j, const BehavioralState& s) {
    j = static_cast<int>(s);
}

void from_json(const json& j, BehavioralState& s) {
    s = static_cast<BehavioralState>(j.get<int>());
}

// Serialization helpers for DroneState
void to_json(json& j, const DroneState& s) {
    j = json{
        {"id", s.id},
        {"position", s.position},
        {"velocity", s.velocity},
        {"acceleration", s.acceleration},
        {"orientation", s.orientation},
        {"role", s.role},
        {"leaderId", s.leaderId},
        {"battery", s.battery},
        {"state", s.state},
        {"trail", s.trail},
        {"isAlive", s.isAlive},
        {"motorFailed", s.motorFailed},
        {"gpsFailed", s.gpsFailed},
        {"sensorsFailed", s.sensorsFailed},
        {"batteryDegradeRate", s.batteryDegradeRate}
    };
}

void from_json(const json& j, DroneState& s) {
    j.at("id").get_to(s.id);
    j.at("position").get_to(s.position);
    j.at("velocity").get_to(s.velocity);
    j.at("acceleration").get_to(s.acceleration);
    j.at("orientation").get_to(s.orientation);
    j.at("role").get_to(s.role);
    j.at("leaderId").get_to(s.leaderId);
    j.at("battery").get_to(s.battery);
    j.at("state").get_to(s.state);
    if(j.contains("trail")) {
        j.at("trail").get_to(s.trail);
    }
    if (j.contains("isAlive")) j.at("isAlive").get_to(s.isAlive);
    if (j.contains("motorFailed")) j.at("motorFailed").get_to(s.motorFailed);
    if (j.contains("gpsFailed")) j.at("gpsFailed").get_to(s.gpsFailed);
    if (j.contains("sensorsFailed")) j.at("sensorsFailed").get_to(s.sensorsFailed);
    if (j.contains("batteryDegradeRate")) j.at("batteryDegradeRate").get_to(s.batteryDegradeRate);
}

// Serialization helpers for ReplayFrame
void to_json(json& j, const ReplayFrame& f) {
    j = json{
        {"tick", f.tick},
        {"timestamp", f.timestamp},
        {"drones", f.drones}
    };
}

void from_json(const json& j, ReplayFrame& f) {
    j.at("tick").get_to(f.tick);
    j.at("timestamp").get_to(f.timestamp);
    j.at("drones").get_to(f.drones);
}

// Serialization helpers for ReplayEventMarker
void to_json(json& j, const ReplayEventMarker& m) {
    j = json{
        {"tick", m.tick},
        {"timestamp", m.timestamp},
        {"severity", m.severity},
        {"message", m.message}
    };
}

void from_json(const json& j, ReplayEventMarker& m) {
    j.at("tick").get_to(m.tick);
    j.at("timestamp").get_to(m.timestamp);
    j.at("severity").get_to(m.severity);
    j.at("message").get_to(m.message);
}

// Serialization helpers for ReplayCommandEntry
void to_json(json& j, const ReplayCommandEntry& c) {
    j = json{
        {"tick", c.tick},
        {"timestamp", c.timestamp},
        {"requestId", c.requestId},
        {"command", c.command},
        {"payload", c.payload}
    };
}

void from_json(const json& j, ReplayCommandEntry& c) {
    j.at("tick").get_to(c.tick);
    j.at("timestamp").get_to(c.timestamp);
    j.at("requestId").get_to(c.requestId);
    j.at("command").get_to(c.command);
    j.at("payload").get_to(c.payload);
}


// --- ReplayRecorder ---

void ReplayRecorder::recordFrame(uint64_t tick, double timestamp, const std::vector<DroneState>& states) {
    if (m_maxFrames > 0 && m_frames.size() >= m_maxFrames) {
        size_t evict = m_frames.size() - m_maxFrames + 1;
        m_frames.erase(m_frames.begin(), m_frames.begin() + static_cast<std::ptrdiff_t>(evict));
    }
    m_frames.push_back({tick, timestamp, states});
}

void ReplayRecorder::setMaxFrames(size_t maxFrames) {
    m_maxFrames = maxFrames;
    if (m_maxFrames > 0 && m_frames.size() > m_maxFrames) {
        size_t evict = m_frames.size() - m_maxFrames;
        m_frames.erase(m_frames.begin(), m_frames.begin() + static_cast<std::ptrdiff_t>(evict));
    }
}

void ReplayRecorder::setMetadata(uint64_t seed, double dt, const std::string& scenarioId) {
    m_seed = seed;
    m_dt = dt;
    m_scenarioId = scenarioId;
}

void ReplayRecorder::recordEventMarker(const ReplayEventMarker& marker) {
    if (m_eventMarkers.size() >= MAX_EVENT_MARKERS) {
        m_eventMarkers.erase(m_eventMarkers.begin());
    }
    m_eventMarkers.push_back(marker);
}

void ReplayRecorder::recordCommandInput(const ReplayCommandEntry& entry) {
    if (m_commandLog.size() >= MAX_COMMAND_ENTRIES) {
        m_commandLog.erase(m_commandLog.begin());
    }
    m_commandLog.push_back(entry);
}

bool ReplayRecorder::saveToFile(const std::string& filename) const {
    try {
        json j = json{
            {"version", 2},
            {"mode", "recorded_snapshot_playback"},
            {"seed", m_seed},
            {"dt", m_dt},
            {"scenarioId", m_scenarioId},
            {"events", m_eventMarkers},
            {"commands", m_commandLog},
            {"frames", m_frames}
        };
        std::ofstream file(filename);
        if (!file.is_open()) return false;
        // Don't format with indents to save space since replays can be large
        file << j; 
        return true;
    } catch (...) {
        return false;
    }
}

void ReplayRecorder::clear() {
    m_frames.clear();
    m_eventMarkers.clear();
    m_commandLog.clear();
}


// --- ReplayReader ---

bool ReplayReader::loadFromFile(const std::string& filename) {
    try {
        std::ifstream file(filename);
        if (!file.is_open()) return false;
        json j;
        file >> j;

        if (j.is_array()) {
            auto frames = j.get<std::vector<ReplayFrame>>();
            m_frames = std::move(frames);
            m_eventMarkers.clear();
            m_commandLog.clear();
            m_version = 1;
            m_seed = 0;
            m_dt = 0.0;
            m_scenarioId.clear();
            return true;
        }

        if (j.is_object()) {
            if (!j.contains("version") || !j["version"].is_number_integer() || j["version"].get<int>() != 2) {
                return false;
            }
            auto frames = j.at("frames").get<std::vector<ReplayFrame>>();
            auto events = j.contains("events") ? j.at("events").get<std::vector<ReplayEventMarker>>() : std::vector<ReplayEventMarker>{};
            auto commands = j.contains("commands") ? j.at("commands").get<std::vector<ReplayCommandEntry>>() : std::vector<ReplayCommandEntry>{};
            uint64_t seed = j.value("seed", static_cast<uint64_t>(0));
            double dt = j.value("dt", 0.0);
            std::string scenarioId = j.value("scenarioId", std::string{});

            m_frames = std::move(frames);
            m_eventMarkers = std::move(events);
            m_commandLog = std::move(commands);
            m_version = 2;
            m_seed = seed;
            m_dt = dt;
            m_scenarioId = std::move(scenarioId);
            return true;
        }

        return false;
    } catch (...) {
        return false;
    }
}

const ReplayFrame& ReplayReader::getFrame(uint64_t index) const {
    if (index >= m_frames.size()) {
        throw std::out_of_range("ReplayFrame index out of range");
    }
    return m_frames[index];
}

size_t ReplayReader::getFrameCount() const {
    return m_frames.size();
}

size_t ReplayReader::findFrameByTick(uint64_t tick) const {
    auto it = std::lower_bound(m_frames.begin(), m_frames.end(), tick,
        [](const ReplayFrame& f, uint64_t t) { return f.tick < t; });
    if (it == m_frames.end()) return m_frames.empty() ? 0 : m_frames.size() - 1;
    return std::distance(m_frames.begin(), it);
}

size_t ReplayReader::findFrameByTime(double time) const {
    auto it = std::lower_bound(m_frames.begin(), m_frames.end(), time,
        [](const ReplayFrame& f, double t) { return f.timestamp < t; });
    if (it == m_frames.end()) return m_frames.empty() ? 0 : m_frames.size() - 1;
    return std::distance(m_frames.begin(), it);
}


// --- ReplayController ---

ReplayController::ReplayController(std::shared_ptr<ReplayReader> reader)
    : m_reader(std::move(reader)) {
}

void ReplayController::play() {
    if (m_reader && m_reader->getFrameCount() > 0) {
        m_playing = true;
    }
}

void ReplayController::pause() {
    m_playing = false;
}

void ReplayController::seek(uint64_t tick) {
    if (!m_reader || m_reader->getFrameCount() == 0) return;
    m_currentIndex = m_reader->findFrameByTick(tick);
    m_currentTime = m_reader->getFrame(m_currentIndex).timestamp;
}

void ReplayController::seekTime(double time) {
    if (!m_reader || m_reader->getFrameCount() == 0) return;
    if (time < 0.0) time = 0.0;
    
    // Bounds check
    double maxTime = m_reader->getFrame(m_reader->getFrameCount() - 1).timestamp;
    if (time > maxTime) {
        time = maxTime;
        m_currentIndex = m_reader->getFrameCount() - 1;
        m_currentTime = time;
        pause(); // Stop when reaching end
        return;
    }
    
    m_currentIndex = m_reader->findFrameByTime(time);
    m_currentTime = time; // Set exact requested time, will interpolate or snap on read
}

void ReplayController::setSpeed(double multiplier) {
    m_speedMultiplier = multiplier;
}

void ReplayController::update(double dt) {
    if (!m_playing || !m_reader || m_reader->getFrameCount() == 0) return;

    m_currentTime += dt * m_speedMultiplier;
    
    // Check for end of replay
    double maxTime = m_reader->getFrame(m_reader->getFrameCount() - 1).timestamp;
    if (m_currentTime >= maxTime) {
        m_currentTime = maxTime;
        m_currentIndex = m_reader->getFrameCount() - 1;
        pause(); // Stop at end
        return;
    }
    
    // Fast-forward index
    while (m_currentIndex + 1 < m_reader->getFrameCount() &&
           m_reader->getFrame(m_currentIndex + 1).timestamp <= m_currentTime) {
        m_currentIndex++;
    }
}

const ReplayFrame& ReplayController::getCurrentFrame() const {
    static ReplayFrame emptyFrame;
    if (!m_reader || m_reader->getFrameCount() == 0) {
        return emptyFrame;
    }
    return m_reader->getFrame(m_currentIndex);
}

} // namespace hive
