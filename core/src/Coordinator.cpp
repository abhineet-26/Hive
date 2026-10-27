#include "hive/Coordinator.hpp"

namespace hive {

Coordinator::Coordinator() {}

void Coordinator::receivePeerStates(const std::vector<DroneState>& peers) {
    for (const auto& p : peers) {
        m_peers[p.id] = PeerRecord{p, 0.0};
    }
}

DroneState Coordinator::update(const DroneState& myState, double dt) {
    DroneState nextState = myState;

    // Age peers and remove timed out ones
    for (auto it = m_peers.begin(); it != m_peers.end(); ) {
        it->second.timeSinceLastSeen += dt;
        if (it->second.timeSinceLastSeen > LEADER_TIMEOUT) {
            it = m_peers.erase(it);
        } else {
            ++it;
        }
    }

    // Leader election: lowest eligible ID wins
    // Eligible IDs: myself + all currently known non-timed-out peers
    uint32_t lowestId = nextState.id;
    for (const auto& [id, record] : m_peers) {
        if (id < lowestId) {
            lowestId = id;
        }
    }

    nextState.leaderId = lowestId;
    if (lowestId == nextState.id) {
        nextState.role = DroneRole::LEADER;
        m_targetPosition = std::nullopt;
    } else {
        nextState.role = DroneRole::FOLLOWER;
        // Follower target = last known leader position + formation offset
        auto leaderIt = m_peers.find(lowestId);
        if (leaderIt != m_peers.end()) {
            Vec3 leaderPos = leaderIt->second.state.position;
            // A simple arbitrary formation offset based on this drone's ID
            // to spread them out around the leader.
            double offsetX = (double)(nextState.id - lowestId) * 15.0;
            double offsetY = 15.0;
            m_targetPosition = leaderPos + Vec3{offsetX, offsetY, 0.0};
        }
    }

    return nextState;
}

std::optional<Vec3> Coordinator::getTargetPosition() const {
    return m_targetPosition;
}

} // namespace hive
