#pragma once

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <vector>
#include "hive/Environment.hpp"
#include "hive/Vec3.hpp"

namespace hive {

class CoverageGrid {
public:
    explicit CoverageGrid(const WorldBounds& bounds = WorldBounds{}, size_t cols = 40, size_t rows = 40)
        : m_bounds(bounds), m_cols(cols), m_rows(rows), m_visited(cols * rows, 0) {}

    void reset(const WorldBounds& bounds) {
        m_bounds = bounds;
        reset();
    }

    void reset() {
        std::fill(m_visited.begin(), m_visited.end(), static_cast<uint8_t>(0));
        m_visitedCount = 0;
    }

    void setBounds(const WorldBounds& bounds) {
        if (bounds.xMin == m_bounds.xMin && bounds.xMax == m_bounds.xMax &&
            bounds.yMin == m_bounds.yMin && bounds.yMax == m_bounds.yMax &&
            bounds.zMin == m_bounds.zMin && bounds.zMax == m_bounds.zMax) {
            return;
        }
        reset(bounds);
    }

    void markVisited(const Vec3& pos) {
        if (m_cols == 0 || m_rows == 0) return;

        const double width = m_bounds.xMax - m_bounds.xMin;
        const double height = m_bounds.yMax - m_bounds.yMin;
        if (width <= 0.0 || height <= 0.0) return;

        const double normX = std::clamp((pos.x - m_bounds.xMin) / width, 0.0, 1.0);
        const double normY = std::clamp((pos.y - m_bounds.yMin) / height, 0.0, 1.0);

        const size_t col = std::min(static_cast<size_t>(normX * static_cast<double>(m_cols)), m_cols - 1);
        const size_t row = std::min(static_cast<size_t>(normY * static_cast<double>(m_rows)), m_rows - 1);

        const size_t idx = row * m_cols + col;
        if (m_visited[idx] == 0) {
            m_visited[idx] = 1;
            ++m_visitedCount;
        }
    }

    size_t getVisitedCells() const { return m_visitedCount; }
    size_t getTotalCells() const { return m_visited.size(); }

    double getCoveragePercentage() const {
        if (m_visited.empty()) return 0.0;
        return (static_cast<double>(m_visitedCount) / static_cast<double>(m_visited.size())) * 100.0;
    }

private:
    WorldBounds m_bounds;
    size_t m_cols;
    size_t m_rows;
    std::vector<uint8_t> m_visited;
    size_t m_visitedCount = 0;
};

} // namespace hive
