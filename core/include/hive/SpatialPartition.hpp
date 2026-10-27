#pragma once

#include "hive/DroneState.hpp"
#include <vector>
#include <unordered_map>
#include <cstdint>

namespace hive {

class SpatialPartition {
public:
    explicit SpatialPartition(double cellSize);
    
    void build(const std::vector<DroneState>& states);
    
    // Returns drones in the same cell and 26 adjacent cells
    std::vector<DroneState> getNearbyDrones(const Vec3& position, double radius) const;
    
    // Check collisions for the whole grid efficiently
    // Returns pairs of drone IDs that are colliding
    std::vector<std::pair<uint32_t, uint32_t>> getCollisions(double collisionRadius) const;

private:
    struct Int3 {
        int64_t x, y, z;
        bool operator==(const Int3& other) const {
            return x == other.x && y == other.y && z == other.z;
        }
    };
    
    struct Int3Hash {
        std::size_t operator()(const Int3& k) const {
            return ((std::size_t)k.x * 73856093) ^ ((std::size_t)k.y * 19349663) ^ ((std::size_t)k.z * 83492791);
        }
    };
    
    double m_cellSize;
    std::unordered_map<Int3, std::vector<DroneState>, Int3Hash> m_grid;
    
    Int3 getCellIndex(const Vec3& position) const;
};

} // namespace hive
