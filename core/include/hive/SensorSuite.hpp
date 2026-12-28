#pragma once

#include "hive/DroneState.hpp"
#include "hive/Environment.hpp"
#include <vector>
#include <random>
#include <cstdint>

namespace hive {

struct SensorConfig {
    double gpsNoise = 1.5;
    double imuNoise = 0.2;
    double compassNoise = 0.05;
    double barometerNoise = 0.5;
    double lidarRange = 100.0;
    double cameraRange = 200.0;
};

struct PerceivedEnvironment {
    std::vector<DroneState> peers;
    std::vector<Obstacle> obstacles;
};

class SensorSuite {
public:
    SensorSuite();

    void setSeed(uint64_t seed);

    void setConfig(const SensorConfig& config);
    const SensorConfig& getConfig() const;

    // Noise and range configurations
    void setGpsNoise(double stddev);
    void setImuNoise(double stddev);
    void setCompassNoise(double stddev);
    void setBarometerNoise(double stddev);
    
    void setLidarRange(double range);
    void setCameraRange(double range);

    // Perception step
    DroneState perceiveSelf(const DroneState& trueState);
    PerceivedEnvironment perceiveEnvironment(const DroneState& trueSelf, const std::vector<DroneState>& truePeers, const Environment& trueEnv);

private:
    SensorConfig m_config;

    std::mt19937 m_rng;
};

} // namespace hive
