#pragma once

#include "hive/DroneState.hpp"
#include <vector>
#include <optional>
#include <unordered_map>

namespace hive {

class Coordinator {
public:
    Coordinator();

    // Updates the peer tracker with new messages/states received this tick.
    void receivePeerStates(const std::vector<DroneState>& peers);

    // Runs the coordination logic (leader election, timeout tracking).
    // Returns the new state (with updated role, leaderId).
    DroneState update(const DroneState& myState, double dt);

    // Gets the desired target position for a follower.
    std::optional<Vec3> getTargetPosition() const;

private:
    struct PeerRecord {
        DroneState state;
        double timeSinceLastSeen = 0.0;
    };
    
    std::unordered_map<uint32_t, PeerRecord> m_peers;
    std::optional<Vec3> m_targetPosition;
    
    static constexpr double LEADER_TIMEOUT = 1.0;
};

} // namespace hive
