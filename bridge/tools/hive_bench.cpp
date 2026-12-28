#include "hive/DroneAgent.hpp"
#include "hive/Environment.hpp"
#include "hive/HiveProtocol.hpp"
#include "hive/InProcessMessageBus.hpp"
#include "hive/SimEngine.hpp"
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <memory>
#include <sstream>
#include <string>
#include <sys/resource.h>
#include <vector>

using namespace hive;

namespace {

constexpr int kDefaultTicks = 200;
constexpr double kDefaultDt = 0.05; // 50ms fixed timestep (10.0s simulated time per run)
constexpr uint64_t kDefaultSeed = 42;
constexpr double kFormationSpacing = 14.0;
constexpr double kTwoPi = 6.283185307179586;

struct BenchResult {
    std::string mode;
    int droneCount = 0;
    int ticks = 0;
    double dt = 0.0;
    double totalWallMs = 0.0;
    double avgTickMs = 0.0;
    double p95TickMs = 0.0;
    double maxTickMs = 0.0;
    double ticksPerSec = 0.0;
    double snapshotSerializeMs = 0.0;
    size_t snapshotBytes = 0;
    bool snapshotValid = false;
    uint64_t messages = 0;
    uint64_t collisions = 0;
    double coveragePct = 0.0;
    double avgBattery = 0.0;
    double peakRssMb = 0.0;
};

Environment buildGrid07Environment() {
    WorldBounds bounds{-500.0, 500.0, -500.0, 500.0, 0.0, 250.0};
    Environment env(bounds);
    env.addObstacle({Vec3{80.0, 80.0, 40.0}, 20.0});
    env.addObstacle({Vec3{-90.0, 70.0, 45.0}, 18.0});
    env.addObstacle({Vec3{60.0, -100.0, 35.0}, 22.0});
    env.addObstacle({Vec3{-80.0, -80.0, 50.0}, 16.0});
    return env;
}

Vec3 hexagonalWaypoint(int index, int total, double spacing) {
    double angle = (static_cast<double>(index) / std::max(1, total)) * kTwoPi;
    double r = spacing * 2.5 + ((index % 5) * spacing * 0.8);
    return Vec3{std::cos(angle) * r, std::sin(angle) * r, 26.0 + ((index % 3) * 3.0)};
}

void spawnSwarm(SimEngine& engine, int count) {
    for (int i = 0; i < count; ++i) {
        uint32_t id = static_cast<uint32_t>(i + 1);
        double angle = (static_cast<double>(i) / std::max(1, count)) * kTwoPi;
        double radius = 35.0 + ((i * 19) % 120);
        double x = std::cos(angle) * radius;
        double y = std::sin(angle) * radius;
        double z = 20.0 + ((i * 3) % 14);
        auto agent = std::make_unique<DroneAgent>(id, Vec3{x, y, z});
        agent->setWaypoint(hexagonalWaypoint(i, count, kFormationSpacing));
        engine.addAgent(std::move(agent));
    }
}

BridgeSnapshot buildBenchmarkSnapshot(const SimEngine& engine, uint64_t tick, double simTime) {
    BridgeSnapshot snap;
    snap.simulationTick = tick;
    snap.simulationTimeSeconds = simTime;
    snap.status = "running";
    snap.scenarioId = "GRID-07";
    snap.formation = "HEXAGONAL_LATTICE";
    snap.speedMultiplier = 1.0;

    const WeatherState ws = engine.getWeatherState();
    snap.weather.condition = "clear";
    snap.weather.wind = {ws.wind.x, ws.wind.y, ws.wind.z};
    snap.weather.visibilityMeters = ws.visibilityMeters;
    snap.weather.dragMultiplier = ws.dragMultiplier;
    snap.weather.batteryMultiplier = ws.batteryMultiplier;
    snap.weather.isNight = ws.isNight;

    const SensorConfig sc = engine.getSensorConfig();
    snap.sensorConfig.gpsNoise = sc.gpsNoise;
    snap.sensorConfig.imuNoise = sc.imuNoise;
    snap.sensorConfig.compassNoise = sc.compassNoise;
    snap.sensorConfig.barometerNoise = sc.barometerNoise;
    snap.sensorConfig.lidarRange = sc.lidarRange;
    snap.sensorConfig.cameraRange = sc.cameraRange;

    snap.metrics = engine.getMetrics();
    const auto& agents = engine.getAgents();
    snap.drones.reserve(agents.size());
    for (const auto& a : agents) {
        snap.drones.push_back(a->getState());
    }
    return snap;
}

double getPeakRssMb() {
    struct rusage usage{};
    if (getrusage(RUSAGE_SELF, &usage) != 0) {
        return 0.0;
    }
    // On Linux, ru_maxrss is reported in kilobytes.
    return static_cast<double>(usage.ru_maxrss) / 1024.0;
}

double percentileNearestRank(std::vector<double> values, double quantile) {
    if (values.empty()) return 0.0;
    std::sort(values.begin(), values.end());
    size_t idx = static_cast<size_t>(std::ceil(quantile * static_cast<double>(values.size())));
    if (idx == 0) idx = 1;
    if (idx > values.size()) idx = values.size();
    return values[idx - 1];
}

BenchResult runBenchmark(bool usePeerBus, int droneCount, int ticks, double dt, uint64_t seed) {
    Environment env = buildGrid07Environment();
    SimEngine engine(env);
    engine.setDeterministicSeed(seed);

    std::shared_ptr<InProcessMessageBus> bus;
    if (usePeerBus) {
        bus = std::make_shared<InProcessMessageBus>();
        engine.setPeerBus(bus);
    }

    spawnSwarm(engine, droneCount);

    std::vector<double> tickDurationsMs;
    tickDurationsMs.reserve(static_cast<size_t>(ticks));

    const auto wallStart = std::chrono::steady_clock::now();
    for (int t = 0; t < ticks; ++t) {
        const auto t0 = std::chrono::steady_clock::now();
        engine.tick(dt);
        const auto t1 = std::chrono::steady_clock::now();
        tickDurationsMs.push_back(std::chrono::duration<double, std::milli>(t1 - t0).count());
    }
    const auto wallEnd = std::chrono::steady_clock::now();

    BenchResult res;
    res.mode = usePeerBus ? "InProcessMessageBus" : "SpatialPartition";
    res.droneCount = droneCount;
    res.ticks = ticks;
    res.dt = dt;
    res.totalWallMs = std::chrono::duration<double, std::milli>(wallEnd - wallStart).count();

    double sumMs = 0.0;
    double maxMs = 0.0;
    for (double v : tickDurationsMs) {
        sumMs += v;
        if (v > maxMs) maxMs = v;
    }
    res.avgTickMs = ticks > 0 ? sumMs / static_cast<double>(ticks) : 0.0;
    res.p95TickMs = percentileNearestRank(tickDurationsMs, 0.95);
    res.maxTickMs = maxMs;
    res.ticksPerSec = res.totalWallMs > 0.0 ? (static_cast<double>(ticks) / (res.totalWallMs / 1000.0)) : 0.0;

    BridgeSnapshot snap = buildBenchmarkSnapshot(engine, static_cast<uint64_t>(ticks), static_cast<double>(ticks) * dt);
    const auto s0 = std::chrono::steady_clock::now();
    std::string serialized = protocol::serializeSnapshot(snap);
    const auto s1 = std::chrono::steady_clock::now();
    res.snapshotSerializeMs = std::chrono::duration<double, std::milli>(s1 - s0).count();
    res.snapshotBytes = serialized.size();

    if (droneCount <= 100) {
        std::string err;
        res.snapshotValid = protocol::isValidSnapshotJson(serialized, &err);
        if (!res.snapshotValid) {
            std::cerr << "[WARN] Snapshot validation failed for " << res.mode
                      << " N=" << droneCount << ": " << err << "\n";
        }
    } else {
        res.snapshotValid = true; // skipped full re-parse for large payloads
    }

    auto metrics = engine.getMetrics();
    res.messages = metrics->getMessages();
    res.collisions = metrics->getCollisions();
    res.coveragePct = metrics->getCoveragePercentage();
    res.avgBattery = metrics->getAverageBattery();
    res.peakRssMb = getPeakRssMb();
    return res;
}

void printTableHeader() {
    std::cout << "| Mode | Drones | Wall (ms) | Avg (ms) | P95 (ms) | Max (ms) | Ticks/s | Snap Ser (ms) | Snap JSON (B / KB) | Messages | Collisions | Coverage % | Avg Batt % | Peak RSS (MB) |\n";
    std::cout << "|------|-------:|----------:|---------:|---------:|---------:|--------:|--------------:|-------------------:|---------:|-----------:|-----------:|-----------:|--------------:|\n";
}

void printResultRow(const BenchResult& r) {
    std::ostringstream snapSize;
    snapSize << r.snapshotBytes << " / " << std::fixed << std::setprecision(1) << (static_cast<double>(r.snapshotBytes) / 1024.0);
    std::cout << "| " << r.mode
              << " | " << r.droneCount
              << " | " << std::fixed << std::setprecision(2) << r.totalWallMs
              << " | " << std::fixed << std::setprecision(3) << r.avgTickMs
              << " | " << std::fixed << std::setprecision(3) << r.p95TickMs
              << " | " << std::fixed << std::setprecision(3) << r.maxTickMs
              << " | " << std::fixed << std::setprecision(1) << r.ticksPerSec
              << " | " << std::fixed << std::setprecision(3) << r.snapshotSerializeMs
              << " | " << snapSize.str()
              << " | " << r.messages
              << " | " << r.collisions
              << " | " << std::fixed << std::setprecision(2) << r.coveragePct
              << " | " << std::fixed << std::setprecision(2) << r.avgBattery
              << " | " << std::fixed << std::setprecision(2) << r.peakRssMb
              << " |\n";
}

} // namespace

int main(int argc, char** argv) {
    int ticks = kDefaultTicks;
    double dt = kDefaultDt;
    uint64_t seed = kDefaultSeed;
    double bus500GateMs = 5000.0; // run bus N=500 only if N=250 completes within 5s

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--ticks" && i + 1 < argc) {
            ticks = std::max(1, std::stoi(argv[++i]));
        } else if (arg == "--dt" && i + 1 < argc) {
            dt = std::stod(argv[++i]);
        } else if (arg == "--seed" && i + 1 < argc) {
            seed = static_cast<uint64_t>(std::stoull(argv[++i]));
        } else if (arg == "--bus500-gate-ms" && i + 1 < argc) {
            bus500GateMs = std::stod(argv[++i]);
        } else if (arg == "--help") {
            std::cout << "Usage: hive_bench [--ticks N] [--dt S] [--seed S] [--bus500-gate-ms MS]\n";
            return 0;
        }
    }

    std::cout << "# HIVE Headless C++ Benchmark\n";
    std::cout << "Scenario: GRID-07 (bounds [-500,500]x[-500,500]x[0,250], 4 obstacles, HEXAGONAL_LATTICE spacing=14m)\n";
    std::cout << "Config: ticks=" << ticks << ", dt=" << dt << "s (sim time=" << (ticks * dt) << "s), seed=" << seed << "\n";
    std::cout << "Note: Peak RSS is cumulative process high-water mark via getrusage(RUSAGE_SELF).ru_maxrss.\n\n";

    std::cout << "## SpatialPartition Path (Direct Neighbor Queries, No MessageBus)\n\n";
    printTableHeader();
    const std::vector<int> spatialScales = {25, 50, 100, 250, 500, 1000};
    for (int n : spatialScales) {
        BenchResult r = runBenchmark(false, n, ticks, dt, seed);
        printResultRow(r);
        std::cout << std::flush;
    }

    std::cout << "\n## InProcessMessageBus Path (Peer Broadcast/Receive, maxHistory=4096)\n\n";
    printTableHeader();
    const std::vector<int> busScales = {25, 50, 100, 250};
    double bus250WallMs = 0.0;
    for (int n : busScales) {
        BenchResult r = runBenchmark(true, n, ticks, dt, seed);
        printResultRow(r);
        std::cout << std::flush;
        if (n == 250) {
            bus250WallMs = r.totalWallMs;
        }
    }

    if (bus250WallMs <= bus500GateMs) {
        BenchResult r = runBenchmark(true, 500, ticks, dt, seed);
        printResultRow(r);
        std::cout << std::flush;
    } else {
        std::cout << "\nSkipped InProcessMessageBus N=500: N=250 wall time was "
                  << std::fixed << std::setprecision(2) << bus250WallMs
                  << " ms (> gate " << bus500GateMs
                  << " ms). Bus receive + linear m_peerCache lookup scales super-quadratically.\n";
    }

    return 0;
}
