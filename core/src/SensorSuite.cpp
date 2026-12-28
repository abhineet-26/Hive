#include "hive/SensorSuite.hpp"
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

void SensorSuite::setGpsNoise(double stddev) { m_gpsNoise = stddev; }
void SensorSuite::setImuNoise(double stddev) { m_imuNoise = stddev; }
void SensorSuite::setCompassNoise(double stddev) { m_compassNoise = stddev; }
void SensorSuite::setBarometerNoise(double stddev) { m_barometerNoise = stddev; }

void SensorSuite::setLidarRange(double range) { m_lidarRange = range; }
void SensorSuite::setCameraRange(double range) { m_cameraRange = range; }

DroneState SensorSuite::perceiveSelf(const DroneState& trueState) {
    DroneState perceived = trueState;

    std::normal_distribution<double> gpsDist(0.0, m_gpsNoise);
    std::normal_distribution<double> imuDist(0.0, m_imuNoise);
    std::normal_distribution<double> baroDist(0.0, m_barometerNoise);
    std::normal_distribution<double> compassDist(0.0, m_compassNoise);

    if (trueState.gpsFailed) {
        std::normal_distribution<double> massiveDist(0.0, 50.0);
        perceived.position.x += massiveDist(m_rng);
        perceived.position.y += massiveDist(m_rng);
        perceived.position.z += massiveDist(m_rng);
    } else {
        // GPS noise for X/Y
        perceived.position.x += gpsDist(m_rng);
        perceived.position.y += gpsDist(m_rng);
        
        // Barometer noise for Z
        perceived.position.z += baroDist(m_rng);
    }

    // IMU noise for velocity and acceleration
    perceived.velocity.x += imuDist(m_rng);
    perceived.velocity.y += imuDist(m_rng);
    perceived.velocity.z += imuDist(m_rng);
    
    perceived.acceleration.x += imuDist(m_rng);
    perceived.acceleration.y += imuDist(m_rng);
    perceived.acceleration.z += imuDist(m_rng);

    // Compass noise for orientation
    perceived.orientation.x += compassDist(m_rng);
    perceived.orientation.y += compassDist(m_rng);
    perceived.orientation.z += compassDist(m_rng);

    return perceived;
}

PerceivedEnvironment SensorSuite::perceiveEnvironment(const DroneState& trueSelf, const std::vector<DroneState>& truePeers, const Environment& trueEnv) {
    PerceivedEnvironment env;

    if (trueSelf.sensorsFailed) {
        // Blind agent returns empty perception
        return env;
    }

    // Camera/Network range for peers
    for (const auto& peer : truePeers) {
        if (peer.id == trueSelf.id) continue;
        
        double dist = (peer.position - trueSelf.position).length();
        if (dist <= m_cameraRange) {
            // For now, we trust the peer's broadcast state as is, 
            // but we limit it by camera/comms range.
            env.peers.push_back(peer);
        }
    }

    // LiDAR range for obstacles
    for (const auto& obs : trueEnv.getObstacles()) {
        // Nearest point on obstacle sphere
        double distToCenter = (obs.center - trueSelf.position).length();
        double distToSurface = std::max(0.0, distToCenter - obs.radius);
        
        if (distToSurface <= m_lidarRange) {
            // We can optionally add noise to the perceived obstacle location
            std::normal_distribution<double> lidarDist(0.0, m_gpsNoise * 0.5); // LiDAR is usually more accurate than GPS
            Obstacle perceivedObs = obs;
            perceivedObs.center.x += lidarDist(m_rng);
            perceivedObs.center.y += lidarDist(m_rng);
            perceivedObs.center.z += lidarDist(m_rng);
            env.obstacles.push_back(perceivedObs);
        }
    }

    return env;
}

} // namespace hive
