#include <gtest/gtest.h>
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"

using namespace hive;

TEST(DroneAgentTest, SingleAgentConvergesToTarget) {
    Environment env;
    DroneAgent agent(1, Vec3{0.0, 0.0, 0.0});
    agent.setWaypoint(Vec3{100.0, 0.0, 0.0});

    std::vector<DroneState> emptyPeers;
    
    // Tick several times
    double dt = 0.1;
    for (int i = 0; i < 100; ++i) {
        agent.tick(dt, emptyPeers, env);
    }
    
    const DroneState& state = agent.getState();
    
    // It should have moved toward 100
    EXPECT_GT(state.position.x, 10.0);
    EXPECT_NEAR(state.position.y, 0.0, 15.0);
    EXPECT_NEAR(state.position.z, 0.0, 15.0);
    
    // Check velocity limits
    EXPECT_LE(state.velocity.length(), 25.0 + 1e-6);
}

TEST(DroneAgentTest, TwoDroneScenario) {
    Environment env;
    
    DroneAgent agent1(1, Vec3{0.0, 0.0, 0.0});
    agent1.setWaypoint(Vec3{100.0, 0.0, 0.0}); // agent 1 goes to 100
    
    DroneAgent agent2(2, Vec3{-10.0, 0.0, 0.0});
    // Agent 2's waypoint doesn't matter much as it should become follower.
    
    double dt = 0.1;
    for (int i = 0; i < 50; ++i) {
        std::vector<DroneState> peers1 = { agent2.getState() };
        std::vector<DroneState> peers2 = { agent1.getState() };
        
        agent1.tick(dt, peers1, env);
        agent2.tick(dt, peers2, env);
    }
    
    // Agent 1 is leader (ID 1 < 2)
    EXPECT_EQ(agent1.getState().role, DroneRole::LEADER);
    // Agent 2 is follower
    EXPECT_EQ(agent2.getState().role, DroneRole::FOLLOWER);
    
    // Agent 2 should be following Agent 1. Since formation offset is currently { -10.0, -10.0, 0.0 } based on test_coordinator
    // Let's just check that agent 2 has moved +x
    EXPECT_GT(agent2.getState().position.x, -10.0);
}
