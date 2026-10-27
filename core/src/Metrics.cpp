#include "hive/Metrics.hpp"
#include <fstream>

namespace hive {

void Metrics::exportToJson(const std::string& filepath) const {
    std::ofstream out(filepath);
    if (!out) return;

    out << "{\n"
        << "  \"collisions\": " << getCollisions() << ",\n"
        << "  \"messages\": " << getMessages() << ",\n"
        << "  \"dropped_packets\": " << getPacketLoss() << ",\n"
        << "  \"avg_recovery_time_ms\": " << getAverageRecoveryTime() << ",\n"
        << "  \"leader_changes\": " << getLeaderChanges() << ",\n"
        << "  \"avg_battery\": " << getAverageBattery() << ",\n"
        << "  \"coverage_percent\": " << getCoveragePercentage() << ",\n"
        << "  \"avg_tick_duration_ms\": " << getAverageTickDuration() << ",\n"
        << "  \"active_drones\": " << getActiveDrones() << "\n"
        << "}\n";
}

} // namespace hive
