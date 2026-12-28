#include "hive/SensorSuite.hpp"
#include <algorithm>
#include <cmath>

namespace hive {

SensorSuite::SensorSuite() {
    std::random_device rd;
    m_rng.seed(rd());
}

void SensorSuite::setSeed(uint64_t seed) {
    std::seed_seq seq{static_cast<uint32_t>(seed & 0xFFFFFFFFu), static_cast<uint32_t>(seed >> 32)};
    m_rng.seed(seq);
}

void SensorSuite::setConfig(const SensorConfig& config) {
    m_config = config;
    m_config.gpsNoise = std::max(0.0, m_config.gpsNoise);
    m_config.imuNoise = std::max(0.0, m_config.imuNoise);
    m_config.compassNoise = std::max(0.0, m_config.compassNoise);
    m_config.barometerNoise = std::max(0.0, m_config.barometerNoise);
    m_config.lidarRange = std::max(1.0, m_config.lidarRange);
    m_config.cameraRange = std::max(1.0, m_config.cameraRange);
}

const SensorConfig& SensorSuite::getConfig() const {
    return m_config;
}

void SensorSuite::setGpsNoise(double stddev) { m_config.gpsNoise = std::max(0.0, stddev); }
void SensorSuite::setImuNoise(double stddev) { m_config.imuNoise = std::max(0.0, stddev); }
void SensorSuite::setCompassNoise(double stddev) { m_config.compassNoise = std::max(0.0, stddev); }
void SensorSuite::setBarometerNoise(double stddev) { m_config.barometerNoise = std::max(0.0, stddev); }

void SensorSuite::setLidarRange(double range) { m_config.lidarRange = std::max(1.0, range); }
void SensorSuite::setCameraRange(double range) { m_config.cameraRange = std::max(1.0, range); }

DroneState SensorSuite::perceiveSelf(const DroneState& trueState) {
    DroneState perceived = trueState;

    if (trueState.gpsFailed) {
        std::normal_distribution<double> massiveDist(0.0, 50.0);
        perceived.position.x += massiveDist(m_rng);
        perceived.position.y += massiveDist(m_rng);
        perceived.position.z += massiveDist(m_rng);
    } else {
        // GPS noise for X/Y
        if (m_config.gpsNoise > 0.0) {
            std::normal_distribution<double> gpsDist(0.0, m_config.gpsNoise);
            perceived.position.x += gpsDist(m_rng);
            perceived.position.y += gpsDist(m_rng);
        }

        // Barometer noise for Z
        if (m_config.barometerNoise > 0.0) {
            std::normal_distribution<double> baroDist(0.0, m_config.barometerNoise);
            perceived.position.z += baroDist(m_rng);
        }
    }

    // IMU noise for velocity and acceleration
    if (m_config.imuNoise > 0.0) {
        std::normal_distribution<double> imuDist(0.0, m_config.imuNoise);
        perceived.velocity.x += imuDist(m_rng);
        perceived.velocity.y += imuDist(m_rng);
        perceived.velocity.z += imuDist(m_rng);

        perceived.acceleration.x += imuDist(m_rng);
        perceived.acceleration.y += imuDist(m_rng);
        perceived.acceleration.z += imuDist(m_rng);
    }

    // Compass noise for orientation
    if (m_config.compassNoise > 0.0) {
        std::normal_distribution<double> compassDist(0.0, m_config.compassNoise);
        perceived.orientation.x += compassDist(m_rng);
        perceived.orientation.y += compassDist(m_rng);
        perceived.orientation.z += compassDist(m_rng);
    }

    return perceived;
}

PerceivedEnvironment SensorSuite::perceiveEnvironment(const DroneState& trueSelf, const std::vector<DroneState>& truePeers, const Environment& trueEnv) {
    PerceivedEnvironment env;

    if (trueSelf.sensorsFailed) {
        // Blind agent returns empty perception
        return env;
    }

    const double visibility = trueEnv.getWeatherState().visibilityMeters;
    const double effectiveCameraRange = std::min(m_config.cameraRange, visibility);
    const double effectiveLidarRange = std::min(m_config.lidarRange, visibility);

    // Camera/Network range for peers
    for (const auto& peer : truePeers) {
        if (peer.id == trueSelf.id) continue;
        
        double dist = (peer.position - trueSelf.position).length();
        if (dist <= effectiveCameraRange) {
            // For now, we trust the peer's broadcast state as is, 
            // but we limit it by camera/comms range and weather visibility.
            env.peers.push_back(peer);
        }
    }

    // LiDAR range for obstacles
    const double lidarStddev = m_config.gpsNoise * 0.5;
    for (const auto& obs : trueEnv.getObstacles()) {
        // Nearest point on obstacle sphere
        double distToCenter = (obs.center - trueSelf.position).length();
        double distToSurface = std::max(0.0, distToCenter - obs.radius);
        
        if (distToSurface <= effectiveLidarRange) {
            // We can optionally add noise to the perceived obstacle location
            Obstacle perceivedObs = obs;
            if (lidarStddev > 0.0) {
                std::normal_distribution<double> lidarDist(0.0, lidarStddev); // LiDAR is usually more accurate than GPS
                perceivedObs.center.x += lidarDist(m_rng);
                perceivedObs.center.y += lidarDist(m_rng);
                perceivedObs.center.z += lidarDist(m_rng);
            }
            env.obstacles.push_back(perceivedObs);
        }
    }

    return env;
}

} // namespace hive
