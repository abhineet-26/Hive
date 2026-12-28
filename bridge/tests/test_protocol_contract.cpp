#include <gtest/gtest.h>
#include "hive/HiveProtocol.hpp"
#include "hive/Metrics.hpp"
#include <nlohmann/json.hpp>

using json = nlohmann::json;

TEST(ProtocolContractTest, SnapshotContainsRequiredFields) {
    hive::BridgeSnapshot snap;
    snap.simulationTick = 42;
    snap.simulationTimeSeconds = 0.84;
    snap.status = "running";
    snap.scenarioId = "GRID-07";

    hive::DroneState d;
    d.id = 1;
    d.role = hive::DroneRole::LEADER;
    d.leaderId = 1;
    d.position = hive::Vec3(10.0, 20.0, 30.0);
    d.velocity = hive::Vec3(1.0, -0.5, 0.25);
    d.acceleration = hive::Vec3(0.1, 0.0, 0.0);
    d.orientation = hive::Vec3(0.0, 0.05, 1.57);
    d.battery = 87.5;
    d.state = hive::BehavioralState::FOLLOWING;
    d.isAlive = true;
    d.motorFailed = false;
    d.gpsFailed = true;
    for (int i = 0; i < 30; ++i) {
        d.addTrailPoint(hive::Vec3(i, i, 20.0));
    }
    snap.drones.push_back(d);

    auto metrics = std::make_shared<hive::Metrics>();
    metrics->setActiveDrones(1);
    metrics->setAverageBattery(87.5);
    metrics->setCoveragePercentage(12.3);
    metrics->incrementLeaderChanges();
    snap.metrics = metrics;

    snap.events.push_back(hive::BridgeEvent{
        "EVT-1", 42, "2026-12-28T13:30:00Z", "WARN", "SIM-CORE", "#1", "GPS degraded"
    });
    snap.faults.push_back(hive::BridgeFault{
        "FLT-1", "Sensor", "Drone #1", "gpsFailed", "ACTIVE", 1u
    });

    std::string raw = hive::protocol::serializeSnapshot(snap);
    std::string err;
    ASSERT_TRUE(hive::protocol::isValidSnapshotJson(raw, &err)) << err;

    auto doc = json::parse(raw);
    EXPECT_EQ(doc["version"], hive::PROTOCOL_VERSION);
    EXPECT_EQ(doc["type"], "snapshot");
    EXPECT_EQ(doc["simulationTick"], 42);
    EXPECT_EQ(doc["scenarioId"], "GRID-07");
    ASSERT_EQ(doc["drones"].size(), 1u);
    EXPECT_EQ(doc["drones"][0]["role"], "LEADER");
    EXPECT_EQ(doc["drones"][0]["leaderId"], 1);
    EXPECT_EQ(doc["drones"][0]["orientation"][2], 1.57);
    EXPECT_TRUE(doc["drones"][0]["faults"]["gpsFailed"].get<bool>());
    EXPECT_EQ(doc["drones"][0]["trail"].size(), hive::MAX_SNAPSHOT_TRAIL_POINTS);
    EXPECT_EQ(doc["metrics"]["leaderChanges"], 1);
    EXPECT_EQ(doc["events"].size(), 1u);
    EXPECT_EQ(doc["faults"].size(), 1u);
    EXPECT_EQ(doc["faults"][0]["droneId"], 1);
}

TEST(ProtocolContractTest, AcceptsValidControlCommand) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "control_command",
        "requestId": "req-101",
        "command": "spawn_drones",
        "payload": { "count": 12 }
    })");
    ASSERT_TRUE(out.ok);
    EXPECT_EQ(out.command.version, 1);
    EXPECT_EQ(out.command.requestId, "req-101");
    EXPECT_EQ(out.command.command, "spawn_drones");
}

TEST(ProtocolContractTest, RejectsMalformedJson) {
    auto out = hive::protocol::parseAndValidateCommand("{not json");
    ASSERT_FALSE(out.ok);
    ASSERT_TRUE(out.errorResult.error.has_value());
    EXPECT_EQ(out.errorResult.error->code, "INVALID_JSON");
}

TEST(ProtocolContractTest, RejectsUnsupportedVersion) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 99,
        "type": "control_command",
        "requestId": "req-v",
        "command": "play",
        "payload": {}
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "UNSUPPORTED_VERSION");
    EXPECT_EQ(out.errorResult.requestId, "req-v");
}

TEST(ProtocolContractTest, RejectsWrongMessageType) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "snapshot",
        "requestId": "req-t",
        "command": "play",
        "payload": {}
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "INVALID_TYPE");
}

TEST(ProtocolContractTest, RejectsMissingRequestId) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "control_command",
        "command": "pause",
        "payload": {}
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "MISSING_REQUEST_ID");
}

TEST(ProtocolContractTest, RejectsUnknownCommand) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "control_command",
        "requestId": "req-u",
        "command": "exec_shell",
        "payload": {}
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "UNKNOWN_COMMAND");
}

TEST(ProtocolContractTest, RejectsOutOfRangeSpawnCount) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "control_command",
        "requestId": "req-oob",
        "command": "spawn_drones",
        "payload": { "count": 9999 }
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "OUT_OF_RANGE");
}

TEST(ProtocolContractTest, RejectsInvalidBatteryMultiplier) {
    auto out = hive::protocol::parseAndValidateCommand(R"({
        "version": 1,
        "type": "control_command",
        "requestId": "req-bat",
        "command": "degrade_battery",
        "payload": { "multiplier": 0.01 }
    })");
    ASSERT_FALSE(out.ok);
    EXPECT_EQ(out.errorResult.error->code, "OUT_OF_RANGE");
}

TEST(ProtocolContractTest, SerializesCommandResultAcceptedAndRejected) {
    auto okStr = hive::protocol::serializeCommandResult(hive::CommandResult::accept("req-1", "play"));
    auto okJson = json::parse(okStr);
    EXPECT_EQ(okJson["version"], 1);
    EXPECT_EQ(okJson["type"], "command_result");
    EXPECT_EQ(okJson["requestId"], "req-1");
    EXPECT_EQ(okJson["status"], "accepted");
    EXPECT_TRUE(okJson["error"].is_null());

    auto errStr = hive::protocol::serializeCommandResult(
        hive::CommandResult::reject("req-2", "spawn_drones", "OUT_OF_RANGE", "too many"));
    auto errJson = json::parse(errStr);
    EXPECT_EQ(errJson["status"], "rejected");
    EXPECT_EQ(errJson["error"]["code"], "OUT_OF_RANGE");
    EXPECT_EQ(errJson["error"]["message"], "too many");
}

TEST(ProtocolContractTest, ValidatesScenarioFormationSpeedAndNetworkCommands) {
    auto scenOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "s1",
        "command": "select_scenario", "payload": { "scenarioId": "VAL-B9" }
    })");
    EXPECT_TRUE(scenOk.ok);

    auto scenBad = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "s2",
        "command": "select_scenario", "payload": { "scenarioId": "UNKNOWN-99" }
    })");
    EXPECT_FALSE(scenBad.ok);
    EXPECT_EQ(scenBad.errorResult.error->code, "OUT_OF_RANGE");

    auto fmtOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "f1",
        "command": "set_formation", "payload": { "formation": "CONCENTRIC_VORTEX", "spacing": 16 }
    })");
    EXPECT_TRUE(fmtOk.ok);

    auto fmtBad = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "f2",
        "command": "set_formation", "payload": { "formation": "CONCENTRIC_VORTEX", "spacing": 500 }
    })");
    EXPECT_FALSE(fmtBad.ok);
    EXPECT_EQ(fmtBad.errorResult.error->code, "OUT_OF_RANGE");

    auto spdOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sp1",
        "command": "set_speed", "payload": { "multiplier": 2.0 }
    })");
    EXPECT_TRUE(spdOk.ok);

    auto netBad = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "n1",
        "command": "inject_network_fault", "payload": { "packetLossPercent": 150, "latencyMs": 100 }
    })");
    EXPECT_FALSE(netBad.ok);
    EXPECT_EQ(netBad.errorResult.error->code, "OUT_OF_RANGE");

    auto clrOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "c1",
        "command": "clear_faults", "payload": {}
    })");
    EXPECT_TRUE(clrOk.ok);

    auto repOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "rp1",
        "command": "replay_start", "payload": {}
    })");
    EXPECT_TRUE(repOk.ok);

    auto repSaveOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "rp2",
        "command": "replay_save", "payload": { "filename": "run_01.json" }
    })");
    EXPECT_TRUE(repSaveOk.ok);

    auto repSaveBad = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "rp3",
        "command": "replay_save", "payload": { "filename": "../../etc/passwd" }
    })");
    EXPECT_FALSE(repSaveBad.ok);
    EXPECT_EQ(repSaveBad.errorResult.error->code, "INVALID_PAYLOAD");

    auto netExtOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "n2",
        "command": "inject_network_fault", "payload": { "duplicateRatePercent": 15.0, "blackout": true }
    })");
    EXPECT_TRUE(netExtOk.ok);

    auto netDupBad = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "n3",
        "command": "inject_network_fault", "payload": { "duplicateRatePercent": 200.0 }
    })");
    EXPECT_FALSE(netDupBad.ok);
    EXPECT_EQ(netDupBad.errorResult.error->code, "OUT_OF_RANGE");
}

TEST(ProtocolContractTest, SnapshotIncludesExtendedBridgeMetadata) {
    hive::BridgeSnapshot snap;
    snap.simulationTick = 10;
    snap.simulationTimeSeconds = 0.2;
    snap.formation = "COLUMN_TACTICAL";
    snap.speedMultiplier = 2.0;
    snap.networkFault = { 120.0, 5.5 };
    snap.replay = { true, 10, 10 };

    std::string raw = hive::protocol::serializeSnapshot(snap);
    auto doc = json::parse(raw);
    EXPECT_EQ(doc["formation"], "COLUMN_TACTICAL");
    EXPECT_EQ(doc["speedMultiplier"], 2.0);
    EXPECT_EQ(doc["networkFault"]["latencyMs"], 120.0);
    EXPECT_EQ(doc["networkFault"]["packetLossPercent"], 5.5);
    EXPECT_TRUE(doc["replay"]["recording"].get<bool>());
    EXPECT_EQ(doc["replay"]["frameCount"], 10u);
}

TEST(ProtocolContractTest, ValidatesSetWeatherCommand) {
    auto presetOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-1",
        "command": "set_weather", "payload": { "condition": "rainy" }
    })");
    EXPECT_TRUE(presetOk.ok);

    auto customOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-2",
        "command": "set_weather",
        "payload": { "condition": "foggy", "windX": 12.5, "windY": -30.0, "windZ": 0.0, "isNight": true }
    })");
    EXPECT_TRUE(customOk.ok);

    auto missingCond = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-3",
        "command": "set_weather", "payload": { "windX": 5.0 }
    })");
    EXPECT_FALSE(missingCond.ok);
    EXPECT_EQ(missingCond.errorResult.error->code, "INVALID_PAYLOAD");

    auto badCond = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-4",
        "command": "set_weather", "payload": { "condition": "tornado" }
    })");
    EXPECT_FALSE(badCond.ok);
    EXPECT_EQ(badCond.errorResult.error->code, "OUT_OF_RANGE");

    auto windHigh = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-5",
        "command": "set_weather", "payload": { "condition": "clear", "windX": 30.1 }
    })");
    EXPECT_FALSE(windHigh.ok);
    EXPECT_EQ(windHigh.errorResult.error->code, "OUT_OF_RANGE");

    auto windLow = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-6",
        "command": "set_weather", "payload": { "condition": "clear", "windY": -31.0 }
    })");
    EXPECT_FALSE(windLow.ok);
    EXPECT_EQ(windLow.errorResult.error->code, "OUT_OF_RANGE");

    auto badNight = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "wx-7",
        "command": "set_weather", "payload": { "condition": "clear", "isNight": "yes" }
    })");
    EXPECT_FALSE(badNight.ok);
    EXPECT_EQ(badNight.errorResult.error->code, "INVALID_PAYLOAD");
}

TEST(ProtocolContractTest, ValidatesSetSensorConfigCommand) {
    auto partialOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-1",
        "command": "set_sensor_config", "payload": { "gpsNoise": 2.5, "lidarRange": 150.0 }
    })");
    EXPECT_TRUE(partialOk.ok);

    auto fullOk = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-2",
        "command": "set_sensor_config",
        "payload": {
            "gpsNoise": 50.0,
            "imuNoise": 10.0,
            "compassNoise": 1.5,
            "barometerNoise": 20.0,
            "lidarRange": 5.0,
            "cameraRange": 500.0
        }
    })");
    EXPECT_TRUE(fullOk.ok);

    auto badType = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-3",
        "command": "set_sensor_config", "payload": { "imuNoise": "noisy" }
    })");
    EXPECT_FALSE(badType.ok);
    EXPECT_EQ(badType.errorResult.error->code, "INVALID_PAYLOAD");

    auto gpsHigh = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-4",
        "command": "set_sensor_config", "payload": { "gpsNoise": 55.0 }
    })");
    EXPECT_FALSE(gpsHigh.ok);
    EXPECT_EQ(gpsHigh.errorResult.error->code, "INVALID_PAYLOAD");

    auto gpsNeg = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-5",
        "command": "set_sensor_config", "payload": { "gpsNoise": -0.5 }
    })");
    EXPECT_FALSE(gpsNeg.ok);
    EXPECT_EQ(gpsNeg.errorResult.error->code, "INVALID_PAYLOAD");

    auto lidarLow = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-6",
        "command": "set_sensor_config", "payload": { "lidarRange": 2.0 }
    })");
    EXPECT_FALSE(lidarLow.ok);
    EXPECT_EQ(lidarLow.errorResult.error->code, "INVALID_PAYLOAD");

    auto lidarHigh = hive::protocol::parseAndValidateCommand(R"({
        "version": 1, "type": "control_command", "requestId": "sc-7",
        "command": "set_sensor_config", "payload": { "lidarRange": 600.0 }
    })");
    EXPECT_FALSE(lidarHigh.ok);
    EXPECT_EQ(lidarHigh.errorResult.error->code, "INVALID_PAYLOAD");
}

TEST(ProtocolContractTest, SnapshotIncludesWeatherAndSensorConfigAndValidatesBackwardsCompatibility) {
    hive::BridgeSnapshot snap;
    snap.simulationTick = 12;
    snap.simulationTimeSeconds = 0.24;
    snap.weather.condition = "rainy";
    snap.weather.wind = { 4.5, -2.0, 0.5 };
    snap.weather.visibilityMeters = 180.0;
    snap.weather.dragMultiplier = 1.25;
    snap.weather.batteryMultiplier = 1.2;
    snap.weather.isNight = true;

    snap.sensorConfig.gpsNoise = 3.0;
    snap.sensorConfig.imuNoise = 0.4;
    snap.sensorConfig.compassNoise = 0.1;
    snap.sensorConfig.barometerNoise = 1.0;
    snap.sensorConfig.lidarRange = 120.0;
    snap.sensorConfig.cameraRange = 250.0;

    std::string raw = hive::protocol::serializeSnapshot(snap);
    std::string err;
    ASSERT_TRUE(hive::protocol::isValidSnapshotJson(raw, &err)) << err;

    auto doc = json::parse(raw);
    EXPECT_EQ(doc["weather"]["condition"], "rainy");
    EXPECT_DOUBLE_EQ(doc["weather"]["wind"][0].get<double>(), 4.5);
    EXPECT_DOUBLE_EQ(doc["weather"]["wind"][1].get<double>(), -2.0);
    EXPECT_DOUBLE_EQ(doc["weather"]["wind"][2].get<double>(), 0.5);
    EXPECT_DOUBLE_EQ(doc["weather"]["visibilityMeters"].get<double>(), 180.0);
    EXPECT_DOUBLE_EQ(doc["weather"]["dragMultiplier"].get<double>(), 1.25);
    EXPECT_DOUBLE_EQ(doc["weather"]["batteryMultiplier"].get<double>(), 1.2);
    EXPECT_TRUE(doc["weather"]["isNight"].get<bool>());

    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["gpsNoise"].get<double>(), 3.0);
    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["imuNoise"].get<double>(), 0.4);
    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["compassNoise"].get<double>(), 0.1);
    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["barometerNoise"].get<double>(), 1.0);
    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["lidarRange"].get<double>(), 120.0);
    EXPECT_DOUBLE_EQ(doc["sensorConfig"]["cameraRange"].get<double>(), 250.0);

    // Backwards compatibility when weather / sensorConfig are omitted
    doc.erase("weather");
    doc.erase("sensorConfig");
    ASSERT_TRUE(hive::protocol::isValidSnapshotJson(doc.dump(), &err)) << err;

    // Invalid optional weather condition rejected
    auto badWeather = json::parse(raw);
    badWeather["weather"]["condition"] = "hail";
    EXPECT_FALSE(hive::protocol::isValidSnapshotJson(badWeather.dump(), &err));

    // Invalid optional sensorConfig range rejected
    auto badSensor = json::parse(raw);
    badSensor["sensorConfig"]["lidarRange"] = 2.0;
    EXPECT_FALSE(hive::protocol::isValidSnapshotJson(badSensor.dump(), &err));
}
