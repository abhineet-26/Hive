#pragma once

#include "hive/DroneState.hpp"
#include "hive/Environment.hpp"
#include <vector>
#include <random>
#include <cstdint>

namespace hive {

struct PerceivedEnvironment {
    std::vector<DroneState> peers;
    std::vector<Obstacle> obstacles;
};

class SensorSuite {
public:
    SensorSuite();

    void setSeed(uint64_t seed);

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
    // Standard deviations for Gaussian noise
    double m_gpsNoise = 1.5;        // meters
    double m_imuNoise = 0.2;        // m/s and m/s^2
    double m_barometerNoise = 0.5;  // meters (Z-axis)
    double m_compassNoise = 0.05;   // radians
    
    // Detection ranges
    double m_lidarRange = 100.0;
    double m_cameraRange = 200.0;

    std::mt19937 m_rng;
};

} // namespace hive
