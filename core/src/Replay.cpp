#include "hive/Replay.hpp"
#include <nlohmann/json.hpp>
#include <fstream>
#include <stdexcept>
#include <algorithm>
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
        {"trail", s.trail}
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


// --- ReplayRecorder ---

void ReplayRecorder::recordFrame(uint64_t tick, double timestamp, const std::vector<DroneState>& states) {
    m_frames.push_back({tick, timestamp, states});
}

bool ReplayRecorder::saveToFile(const std::string& filename) const {
    try {
        json j = m_frames;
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
}


// --- ReplayReader ---

bool ReplayReader::loadFromFile(const std::string& filename) {
    try {
        std::ifstream file(filename);
        if (!file.is_open()) return false;
        json j;
        file >> j;
        m_frames = j.get<std::vector<ReplayFrame>>();
        return true;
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
