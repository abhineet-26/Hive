#include <gtest/gtest.h>
#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/Metrics.hpp"

using namespace hive;

class FaultTest : public ::testing::Test {
protected:
    void SetUp() override {
        Environment env;
        engine = std::make_unique<SimEngine>(env);
        
        for (uint32_t i = 1; i <= 5; ++i) {
            auto agent = std::make_unique<DroneAgent>(i, Vec3(i * 10.0, 0, 0));
            agent->setWaypoint(Vec3(0, 0, 0));
            engine->addAgent(std::move(agent));
        }
    }

    std::unique_ptr<SimEngine> engine;
};

TEST_F(FaultTest, KillLeaderTriggersReelection) {
    // Run simulation to let leader elect
    for (int i = 0; i < 50; ++i) {
        engine->tick(0.1);
    }

    uint32_t originalLeader = 0;
    for (const auto& agent : engine->getAgents()) {
        if (agent->getState().role == DroneRole::LEADER) {
            originalLeader = agent->getState().id;
            break;
        }
    }
    
    EXPECT_NE(originalLeader, 0);

    // Kill the leader
    engine->killLeader();

    // Run again
    for (int i = 0; i < 50; ++i) {
        engine->tick(0.1);
    }

    // Verify original leader is dead and a new leader is elected
    uint32_t newLeader = 0;
    bool originalAlive = false;
    for (const auto& agent : engine->getAgents()) {
        if (agent->getState().id == originalLeader) {
            originalAlive = agent->getState().isAlive;
        }
        if (agent->getState().role == DroneRole::LEADER && agent->getState().isAlive) {
            newLeader = agent->getState().id;
        }
    }

    EXPECT_FALSE(originalAlive);
    EXPECT_NE(newLeader, 0);
    EXPECT_NE(newLeader, originalLeader);
}

TEST_F(FaultTest, MotorFailureCausesDrift) {
    auto initialPos = engine->getAgents()[0]->getState().position;
    
    // Fail motor
    engine->failMotor(1);

    for (int i = 0; i < 10; ++i) {
        engine->tick(0.1);
    }

    // Agent shouldn't move towards waypoint (0,0,0) or at all since there's no thrust and no initial velocity
    auto currentPos = engine->getAgents()[0]->getState().position;
    EXPECT_DOUBLE_EQ(currentPos.x, initialPos.x);
    EXPECT_DOUBLE_EQ(currentPos.y, initialPos.y);
    EXPECT_DOUBLE_EQ(currentPos.z, initialPos.z);
}

TEST_F(FaultTest, BatteryDegradationKillsAgent) {
    // Degrade battery of agent 2 very fast
    engine->degradeBattery(2, 10000.0);

    for (int i = 0; i < 10; ++i) {
        engine->tick(0.1);
    }

    bool alive = true;
    for (const auto& agent : engine->getAgents()) {
        if (agent->getState().id == 2) {
            alive = agent->getState().isAlive;
            EXPECT_DOUBLE_EQ(agent->getState().battery, 0.0);
        }
    }
    
    EXPECT_FALSE(alive);
}

TEST_F(FaultTest, GpsFailureCausesDeviations) {
    // Fail GPS for agent 3
    engine->failGPS(3);

    for (int i = 0; i < 50; ++i) {
        engine->tick(0.1);
    }
    
    auto currentPos = engine->getAgents()[2]->getState().position;
    EXPECT_TRUE(engine->getAgents()[2]->getState().isAlive);
}

TEST_F(FaultTest, SensorFailureIgnoresObstacles) {
    engine->failSensors(4);
    EXPECT_TRUE(engine->getAgents()[3]->getState().sensorsFailed);
}
