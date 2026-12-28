#include "hive/SpatialPartition.hpp"
#include <cmath>
#include <algorithm>

namespace hive {

namespace {

DroneState stripTrail(const DroneState& src) {
    DroneState dst;
    dst.id = src.id;
    dst.position = src.position;
    dst.velocity = src.velocity;
    dst.acceleration = src.acceleration;
    dst.orientation = src.orientation;
    dst.role = src.role;
    dst.leaderId = src.leaderId;
    dst.battery = src.battery;
    dst.state = src.state;
    dst.isAlive = src.isAlive;
    dst.motorFailed = src.motorFailed;
    dst.gpsFailed = src.gpsFailed;
    dst.sensorsFailed = src.sensorsFailed;
    dst.batteryDegradeRate = src.batteryDegradeRate;
    return dst;
}

} // namespace

SpatialPartition::SpatialPartition(double cellSize) : m_cellSize(cellSize > 0.0 ? cellSize : 1.0) {
}

SpatialPartition::Int3 SpatialPartition::getCellIndex(const Vec3& position) const {
    return Int3{
        static_cast<int64_t>(std::floor(position.x / m_cellSize)),
        static_cast<int64_t>(std::floor(position.y / m_cellSize)),
        static_cast<int64_t>(std::floor(position.z / m_cellSize))
    };
}

void SpatialPartition::build(const std::vector<DroneState>& states) {
    m_grid.clear();
    for (const auto& state : states) {
        if (!state.isAlive) continue;
        m_grid[getCellIndex(state.position)].push_back(stripTrail(state));
    }
}

std::vector<DroneState> SpatialPartition::getNearbyDrones(const Vec3& position, double radius) const {
    constexpr size_t kMaxNeighbors = 32;
    const double r2 = radius * radius;
    std::vector<DroneState> nearby;
    nearby.reserve(kMaxNeighbors);
    Int3 centerCell = getCellIndex(position);

    auto collectCell = [&](const Int3& cell) {
        auto it = m_grid.find(cell);
        if (it == m_grid.end()) return;
        for (const auto& state : it->second) {
            double dx = state.position.x - position.x;
            double dy = state.position.y - position.y;
            double dz = state.position.z - position.z;
            if (dx * dx + dy * dy + dz * dz <= r2) {
                nearby.push_back(state);
                if (nearby.size() >= kMaxNeighbors) return;
            }
        }
    };

    // Prioritize center cell before checking adjacent cells
    collectCell(centerCell);
    if (nearby.size() >= kMaxNeighbors) return nearby;

    // We assume radius is roughly <= m_cellSize so we only check adjacent cells
    // If radius can be larger, we need to compute how many cells to check
    int cellRadius = static_cast<int>(std::ceil(radius / m_cellSize));
    if (cellRadius < 1) cellRadius = 1;

    for (int dx = -cellRadius; dx <= cellRadius; ++dx) {
        for (int dy = -cellRadius; dy <= cellRadius; ++dy) {
            for (int dz = -cellRadius; dz <= cellRadius; ++dz) {
                if (dx == 0 && dy == 0 && dz == 0) continue;
                collectCell(Int3{centerCell.x + dx, centerCell.y + dy, centerCell.z + dz});
                if (nearby.size() >= kMaxNeighbors) return nearby;
            }
        }
    }

    return nearby;
}

std::vector<std::pair<uint32_t, uint32_t>> SpatialPartition::getCollisions(double collisionRadius) const {
    std::vector<std::pair<uint32_t, uint32_t>> collisions;
    double r2 = collisionRadius * collisionRadius;
    
    for (const auto& [cell, drones] : m_grid) {
        // Check collisions within the same cell
        for (size_t i = 0; i < drones.size(); ++i) {
            for (size_t j = i + 1; j < drones.size(); ++j) {
                double dx = drones[i].position.x - drones[j].position.x;
                double dy = drones[i].position.y - drones[j].position.y;
                double dz = drones[i].position.z - drones[j].position.z;
                if (dx*dx + dy*dy + dz*dz < r2) {
                    uint32_t id1 = drones[i].id;
                    uint32_t id2 = drones[j].id;
                    collisions.push_back(id1 < id2 ? std::make_pair(id1, id2) : std::make_pair(id2, id1));
                }
            }
            
            // Check adjacent cells (to avoid double counting, only check "positive" half of neighbors)
            for (int dx = 0; dx <= 1; ++dx) {
                for (int dy = (dx == 0 ? 0 : -1); dy <= 1; ++dy) {
                    for (int dz = (dx == 0 && dy == 0 ? 1 : -1); dz <= 1; ++dz) {
                        Int3 adj = {cell.x + dx, cell.y + dy, cell.z + dz};
                        auto it = m_grid.find(adj);
                        if (it != m_grid.end()) {
                            for (const auto& other : it->second) {
                                double ddx = drones[i].position.x - other.position.x;
                                double ddy = drones[i].position.y - other.position.y;
                                double ddz = drones[i].position.z - other.position.z;
                                if (ddx*ddx + ddy*ddy + ddz*ddz < r2) {
                                    uint32_t id1 = drones[i].id;
                                    uint32_t id2 = other.id;
                                    collisions.push_back(id1 < id2 ? std::make_pair(id1, id2) : std::make_pair(id2, id1));
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    return collisions;
}

} // namespace hive
