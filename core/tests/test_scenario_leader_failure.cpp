#include <gtest/gtest.h>
#include "hive/SimEngine.hpp"
#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include <memory>
#include <algorithm>

using namespace hive;

TEST(ScenarioTest, LeaderFailureAndReelection) {
    Environment env;
    SimEngine engine(env);

    // Spawn 5 drones with IDs 1 to 5
    for (int i = 1; i <= 5; ++i) {
        Vec3 pos{i * 10.0, 0.0, 0.0};
        auto agent = std::make_unique<DroneAgent>(i, pos);
        engine.addAgent(std::move(agent));
    }

    double dt = 0.1;

    // Tick enough times for initial leader election (leader should be 1)
    for (int i = 0; i < 20; ++i) {
        engine.tick(dt);
    }

    // Verify initial leader is 1 and everyone else is a follower
    uint32_t currentLeader = 0;
    for (const auto& agent : engine.getAgents()) {
        const DroneState& state = agent->getState();
        if (state.role == DroneRole::LEADER) {
            EXPECT_EQ(currentLeader, 0u) << "Multiple leaders found!";
            currentLeader = state.id;
        } else {
            EXPECT_EQ(state.leaderId, 1u);
        }
    }
    EXPECT_EQ(currentLeader, 1u);

    // Kill the leader (drone 1)
    engine.removeAgent(1);

    // The remaining drones should timeout the leader (~1 second) and re-elect
    // At dt=0.1, we need more than 10 ticks (e.g. 15 ticks) for timeout + election
    for (int i = 0; i < 15; ++i) {
        engine.tick(dt);
    }

    // Verify new leader is 2 and others follow 2
    currentLeader = 0;
    for (const auto& agent : engine.getAgents()) {
        const DroneState& state = agent->getState();
        if (state.role == DroneRole::LEADER) {
            EXPECT_EQ(currentLeader, 0u) << "Multiple leaders found!";
            currentLeader = state.id;
        } else {
            EXPECT_EQ(state.leaderId, 2u);
        }
    }
    EXPECT_EQ(currentLeader, 2u);
}
