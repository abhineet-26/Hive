#include <gtest/gtest.h>
#include "hive/Environment.hpp"
#include "hive/SensorSuite.hpp"
#include "hive/SimEngine.hpp"
#include "hive/Vec3.hpp"
#include <cmath>
#include <memory>

using namespace hive;

TEST(EnvironmentTest, PointInBounds) {
    Environment env;
    EXPECT_TRUE(env.containsPoint(Vec3{0, 0, 0}));
    EXPECT_TRUE(env.containsPoint(Vec3{500, 500, 1000}));
    EXPECT_TRUE(env.containsPoint(Vec3{-500, -500, 0}));
}

TEST(EnvironmentTest, PointOutOfBounds) {
    Environment env;
    EXPECT_FALSE(env.containsPoint(Vec3{501, 0, 0}));
    EXPECT_FALSE(env.containsPoint(Vec3{0, 501, 0}));
    EXPECT_FALSE(env.containsPoint(Vec3{0, 0, 1001}));
    EXPECT_FALSE(env.containsPoint(Vec3{-501, 0, 0}));
}

TEST(EnvironmentTest, ClampToBounds) {
    Environment env;
    Vec3 p1{600, -600, 1500};
    Vec3 clamped = env.clampToBounds(p1);
    EXPECT_DOUBLE_EQ(clamped.x, 500);
    EXPECT_DOUBLE_EQ(clamped.y, -500);
    EXPECT_DOUBLE_EQ(clamped.z, 1000);
}

TEST(EnvironmentTest, ObstacleContainment) {
    Environment env;
    env.addObstacle(Obstacle{Vec3{10, 10, 10}, 5.0});
    
    EXPECT_TRUE(env.isInsideObstacle(Vec3{10, 10, 10}));
    EXPECT_TRUE(env.isInsideObstacle(Vec3{10 + 4.9, 10, 10}));
    EXPECT_FALSE(env.isInsideObstacle(Vec3{10 + 5.1, 10, 10}));
    EXPECT_FALSE(env.isInsideObstacle(Vec3{0, 0, 0}));
}

TEST(EnvironmentTest, ObstacleRepulsionStub) {
    Environment env;
    Vec3 rep = env.obstacleRepulsion(Vec3{0, 0, 0});
    EXPECT_DOUBLE_EQ(rep.x, 0);
    EXPECT_DOUBLE_EQ(rep.y, 0);
    EXPECT_DOUBLE_EQ(rep.z, 0);
}

TEST(EnvironmentTest, WeatherPresetsAndClamping) {
    Environment env;

    // Default CLEAR state
    const auto& def = env.getWeatherState();
    EXPECT_EQ(def.condition, WeatherCondition::CLEAR);
    EXPECT_DOUBLE_EQ(def.wind.x, 0.0);
    EXPECT_DOUBLE_EQ(def.wind.y, 0.0);
    EXPECT_DOUBLE_EQ(def.wind.z, 0.0);
    EXPECT_DOUBLE_EQ(def.visibilityMeters, 1000.0);
    EXPECT_DOUBLE_EQ(def.dragMultiplier, 1.0);
    EXPECT_DOUBLE_EQ(def.batteryMultiplier, 1.0);
    EXPECT_FALSE(def.isNight);

    // RAINY preset with night flag
    env.setWeatherCondition(WeatherCondition::RAINY, true);
    const auto& rainy = env.getWeatherState();
    EXPECT_EQ(rainy.condition, WeatherCondition::RAINY);
    EXPECT_DOUBLE_EQ(rainy.wind.x, 3.0);
    EXPECT_DOUBLE_EQ(rainy.wind.y, -1.0);
    EXPECT_DOUBLE_EQ(rainy.wind.z, 0.0);
    EXPECT_DOUBLE_EQ(rainy.visibilityMeters, 180.0);
    EXPECT_DOUBLE_EQ(rainy.dragMultiplier, 1.25);
    EXPECT_DOUBLE_EQ(rainy.batteryMultiplier, 1.2);
    EXPECT_TRUE(rainy.isNight);

    // FOGGY preset with day flag
    env.setWeatherCondition(WeatherCondition::FOGGY, false);
    const auto& foggy = env.getWeatherState();
    EXPECT_EQ(foggy.condition, WeatherCondition::FOGGY);
    EXPECT_DOUBLE_EQ(foggy.wind.x, 1.0);
    EXPECT_DOUBLE_EQ(foggy.wind.y, 0.0);
    EXPECT_DOUBLE_EQ(foggy.wind.z, 0.0);
    EXPECT_DOUBLE_EQ(foggy.visibilityMeters, 65.0);
    EXPECT_DOUBLE_EQ(foggy.dragMultiplier, 1.05);
    EXPECT_DOUBLE_EQ(foggy.batteryMultiplier, 1.0);
    EXPECT_FALSE(foggy.isNight);

    // Clamping lower bounds
    WeatherState extreme;
    extreme.condition = WeatherCondition::FOGGY;
    extreme.visibilityMeters = -50.0;
    extreme.dragMultiplier = 0.1;
    extreme.batteryMultiplier = 0.0;
    extreme.isNight = true;
    env.setWeatherState(extreme);
    EXPECT_DOUBLE_EQ(env.getWeatherState().visibilityMeters, 10.0);
    EXPECT_DOUBLE_EQ(env.getWeatherState().dragMultiplier, 0.5);
    EXPECT_DOUBLE_EQ(env.getWeatherState().batteryMultiplier, 0.5);
    EXPECT_TRUE(env.getWeatherState().isNight);
}

TEST(EnvironmentTest, MissionZonesAndNoFlyRepulsion) {
    Environment env;
    MissionZone safeZone{"safe-1", "Safe Area", Vec3{0.0, 0.0, 0.0}, 20.0, false};
    MissionZone noFly{"nfz-1", "Restricted Airspace", Vec3{100.0, 0.0, 0.0}, 20.0, true};
    env.addMissionZone(safeZone);
    env.addMissionZone(noFly);

    EXPECT_EQ(env.getMissionZones().size(), 2u);
    EXPECT_FALSE(env.isInsideNoFlyZone(Vec3{0.0, 0.0, 0.0}));
    EXPECT_TRUE(env.isInsideNoFlyZone(Vec3{100.0, 0.0, 0.0}));
    EXPECT_TRUE(env.isInsideNoFlyZone(Vec3{119.0, 0.0, 0.0}));
    EXPECT_FALSE(env.isInsideNoFlyZone(Vec3{121.0, 0.0, 0.0}));

    // Outside the 10m buffer: zero repulsion
    Vec3 farRep = env.noFlyZoneRepulsion(Vec3{135.0, 0.0, 0.0});
    EXPECT_DOUBLE_EQ(farRep.x, 0.0);
    EXPECT_DOUBLE_EQ(farRep.y, 0.0);
    EXPECT_DOUBLE_EQ(farRep.z, 0.0);

    // Within the 10m buffer: smooth outward push (+x)
    Vec3 bufferRep = env.noFlyZoneRepulsion(Vec3{125.0, 0.0, 0.0});
    EXPECT_GT(bufferRep.x, 0.0);
    EXPECT_NEAR(bufferRep.y, 0.0, 1e-9);
    EXPECT_NEAR(bufferRep.z, 0.0, 1e-9);

    // Inside zone: stronger outward push than in buffer
    Vec3 insideRep = env.noFlyZoneRepulsion(Vec3{110.0, 0.0, 0.0});
    EXPECT_GT(insideRep.x, bufferRep.x);

    // Clear zones removes all
    env.clearMissionZones();
    EXPECT_TRUE(env.getMissionZones().empty());
    EXPECT_FALSE(env.isInsideNoFlyZone(Vec3{100.0, 0.0, 0.0}));
}

TEST(SimEngineTest, RainyWeatherDriftsPositionAndDrainsMoreBattery) {
    auto runWithWeather = [](WeatherCondition cond) {
        Environment env;
        env.setWeatherCondition(cond);
        SimEngine engine(env);
        engine.setDeterministicSeed(12345);
        SensorConfig zeroNoise;
        zeroNoise.gpsNoise = 0.0;
        zeroNoise.imuNoise = 0.0;
        zeroNoise.compassNoise = 0.0;
        zeroNoise.barometerNoise = 0.0;
        engine.setSensorConfig(zeroNoise);

        auto agent = std::make_unique<DroneAgent>(1, Vec3{0.0, 0.0, 20.0});
        agent->setWaypoint(Vec3{500.0, 0.0, 20.0});
        engine.addAgent(std::move(agent));

        for (int i = 0; i < 30; ++i) {
            engine.tick(0.1);
        }
        return engine.getAgents()[0]->getState();
    };

    DroneState clearState = runWithWeather(WeatherCondition::CLEAR);
    DroneState rainyState = runWithWeather(WeatherCondition::RAINY);

    // Rainy crosswind {3.0, -1.0, 0.0} drifts drone noticeably in -Y vs straight CLEAR flight
    EXPECT_NEAR(clearState.position.y, 0.0, 1e-6);
    EXPECT_LT(rainyState.position.y, clearState.position.y - 1.0);
    EXPECT_NE(rainyState.position.x, clearState.position.x);

    // Rainy batteryMultiplier = 1.2 drains noticeably more battery
    EXPECT_LT(rainyState.battery, clearState.battery);
    double clearDrain = 100.0 - clearState.battery;
    double rainyDrain = 100.0 - rainyState.battery;
    EXPECT_NEAR(rainyDrain / clearDrain, 1.2, 1e-6);
}

TEST(SimEngineTest, FoggyWeatherReducesPerceptionRange) {
    // 1. Direct SensorSuite check against Environment FOGGY preset (65m) vs CLEAR (1000m)
    DroneState self;
    self.id = 1;
    self.position = Vec3{0.0, 0.0, 20.0};

    DroneState peerAt100;
    peerAt100.id = 2;
    peerAt100.position = Vec3{100.0, 0.0, 20.0};

    DroneState peerAt50;
    peerAt50.id = 3;
    peerAt50.position = Vec3{50.0, 0.0, 20.0};

    Environment clearEnv;
    clearEnv.addObstacle(Obstacle{Vec3{80.0, 0.0, 20.0}, 5.0}); // 75m surface distance

    Environment foggyEnv;
    foggyEnv.setWeatherCondition(WeatherCondition::FOGGY); // 65m visibility
    foggyEnv.addObstacle(Obstacle{Vec3{80.0, 0.0, 20.0}, 5.0});

    SensorSuite sensors;
    sensors.setSeed(777);
    auto clearPerceived = sensors.perceiveEnvironment(self, {peerAt50, peerAt100}, clearEnv);
    sensors.setSeed(777);
    auto foggyPerceived = sensors.perceiveEnvironment(self, {peerAt50, peerAt100}, foggyEnv);

    EXPECT_EQ(clearPerceived.peers.size(), 2u);
    EXPECT_EQ(clearPerceived.obstacles.size(), 1u);
    EXPECT_EQ(foggyPerceived.peers.size(), 1u);
    EXPECT_EQ(foggyPerceived.peers[0].id, 3u);
    EXPECT_EQ(foggyPerceived.obstacles.size(), 0u);

    // 2. End-to-end SimEngine check: low visibility prevents detecting an off-axis obstacle at ~12.1m surface distance
    auto runAvoidance = [](double visibilityMeters) {
        Environment env;
        WeatherState ws;
        ws.condition = visibilityMeters < 100.0 ? WeatherCondition::FOGGY : WeatherCondition::CLEAR;
        ws.visibilityMeters = visibilityMeters;
        env.setWeatherState(ws);
        env.addObstacle(Obstacle{Vec3{14.0, 2.0, 20.0}, 2.0}); // ~12.14m surface distance

        SimEngine engine(env);
        engine.setDeterministicSeed(99);
        SensorConfig zeroNoise;
        zeroNoise.gpsNoise = 0.0;
        zeroNoise.imuNoise = 0.0;
        zeroNoise.compassNoise = 0.0;
        zeroNoise.barometerNoise = 0.0;
        engine.setSensorConfig(zeroNoise);

        auto agent = std::make_unique<DroneAgent>(1, Vec3{0.0, 0.0, 20.0});
        agent->setWaypoint(Vec3{50.0, 0.0, 20.0});
        engine.addAgent(std::move(agent));

        engine.tick(0.1);
        return engine.getAgents()[0]->getState();
    };

    DroneState clearDrone = runAvoidance(1000.0);
    DroneState foggyDrone = runAvoidance(10.0);
    // In clear air the drone sees the +Y obstacle and steers in -Y; in 10m fog it flies straight (+X)
    EXPECT_LT(clearDrone.acceleration.y, -0.3);
    EXPECT_DOUBLE_EQ(foggyDrone.acceleration.y, 0.0);
}

TEST(SensorSuiteTest, NoiseConfigRangesAndFaultDegradation) {
    SensorSuite suite;
    SensorConfig raw;
    raw.gpsNoise = -2.0;
    raw.imuNoise = -1.0;
    raw.compassNoise = -0.5;
    raw.barometerNoise = -3.0;
    raw.lidarRange = 0.2;
    raw.cameraRange = -10.0;
    suite.setConfig(raw);

    const auto& clamped = suite.getConfig();
    EXPECT_DOUBLE_EQ(clamped.gpsNoise, 0.0);
    EXPECT_DOUBLE_EQ(clamped.imuNoise, 0.0);
    EXPECT_DOUBLE_EQ(clamped.compassNoise, 0.0);
    EXPECT_DOUBLE_EQ(clamped.barometerNoise, 0.0);
    EXPECT_DOUBLE_EQ(clamped.lidarRange, 1.0);
    EXPECT_DOUBLE_EQ(clamped.cameraRange, 1.0);

    auto measureXYRmsError = [](double gpsNoise) {
        SensorSuite s;
        SensorConfig cfg;
        cfg.gpsNoise = gpsNoise;
        cfg.imuNoise = 0.0;
        cfg.compassNoise = 0.0;
        cfg.barometerNoise = 0.0;
        s.setConfig(cfg);
        s.setSeed(2026);

        DroneState truth;
        truth.id = 1;
        truth.position = Vec3{10.0, 20.0, 30.0};

        constexpr int N = 400;
        double sumSq = 0.0;
        for (int i = 0; i < N; ++i) {
            DroneState p = s.perceiveSelf(truth);
            double dx = p.position.x - truth.position.x;
            double dy = p.position.y - truth.position.y;
            sumSq += dx * dx + dy * dy;
        }
        return std::sqrt(sumSq / N);
    };

    double lowErr = measureXYRmsError(0.5);
    double highErr = measureXYRmsError(5.0);
    EXPECT_GT(highErr, lowErr * 5.0);

    // Reduced lidarRange shrinks detected obstacles
    Environment env;
    env.addObstacle(Obstacle{Vec3{20.0, 0.0, 0.0}, 2.0}); // 18m surface distance
    env.addObstacle(Obstacle{Vec3{60.0, 0.0, 0.0}, 2.0}); // 58m surface distance

    DroneState self;
    self.id = 1;
    SensorConfig wide;
    wide.lidarRange = 100.0;
    suite.setConfig(wide);
    suite.setSeed(55);
    EXPECT_EQ(suite.perceiveEnvironment(self, {}, env).obstacles.size(), 2u);

    SensorConfig narrow;
    narrow.lidarRange = 30.0;
    suite.setConfig(narrow);
    suite.setSeed(55);
    EXPECT_EQ(suite.perceiveEnvironment(self, {}, env).obstacles.size(), 1u);

    // gpsFailed causes massive position error even with zero configured gpsNoise
    SensorConfig quiet;
    quiet.gpsNoise = 0.0;
    quiet.barometerNoise = 0.0;
    quiet.imuNoise = 0.0;
    quiet.compassNoise = 0.0;
    suite.setConfig(quiet);
    suite.setSeed(101);
    DroneState gpsFaultState;
    gpsFaultState.id = 1;
    gpsFaultState.gpsFailed = true;
    double faultErr = (suite.perceiveSelf(gpsFaultState).position - gpsFaultState.position).length();
    EXPECT_GT(faultErr, 5.0);

    // sensorsFailed blinds perception completely
    DroneState blindState;
    blindState.id = 1;
    blindState.sensorsFailed = true;
    DroneState peer;
    peer.id = 2;
    peer.position = Vec3{5.0, 0.0, 0.0};
    auto blindEnv = suite.perceiveEnvironment(blindState, {peer}, env);
    EXPECT_TRUE(blindEnv.peers.empty());
    EXPECT_TRUE(blindEnv.obstacles.empty());
}

TEST(SimEngineTest, SetSensorConfigAppliesToExistingAndFutureAgents) {
    Environment env;
    SimEngine engine(env);

    auto existingAgent = std::make_unique<DroneAgent>(1, Vec3{0.0, 0.0, 10.0});
    engine.addAgent(std::move(existingAgent));

    SensorConfig cfg;
    cfg.gpsNoise = 3.5;
    cfg.imuNoise = 0.4;
    cfg.compassNoise = 0.1;
    cfg.barometerNoise = 0.9;
    cfg.lidarRange = 55.0;
    cfg.cameraRange = 120.0;
    engine.setSensorConfig(cfg);

    auto futureAgent = std::make_unique<DroneAgent>(2, Vec3{10.0, 0.0, 10.0});
    engine.addAgent(std::move(futureAgent));

    EXPECT_DOUBLE_EQ(engine.getSensorConfig().gpsNoise, 3.5);
    EXPECT_DOUBLE_EQ(engine.getSensorConfig().lidarRange, 55.0);

    for (const auto& agent : engine.getAgents()) {
        const auto& applied = agent->getSensorConfig();
        EXPECT_DOUBLE_EQ(applied.gpsNoise, 3.5);
        EXPECT_DOUBLE_EQ(applied.imuNoise, 0.4);
        EXPECT_DOUBLE_EQ(applied.compassNoise, 0.1);
        EXPECT_DOUBLE_EQ(applied.barometerNoise, 0.9);
        EXPECT_DOUBLE_EQ(applied.lidarRange, 55.0);
        EXPECT_DOUBLE_EQ(applied.cameraRange, 120.0);
    }

    // Weather delegation on SimEngine
    engine.setWeatherCondition(WeatherCondition::RAINY, true);
    EXPECT_EQ(engine.getWeatherState().condition, WeatherCondition::RAINY);
    EXPECT_TRUE(engine.getWeatherState().isNight);
    EXPECT_EQ(engine.getEnvironment().getWeatherState().condition, WeatherCondition::RAINY);
}
