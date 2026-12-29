# HIVE Performance & Benchmark Report

All metrics in this file are directly measured from tool output in this repository. Untested or pending browser measurements are explicitly labeled.

## Test Hardware & Toolchain

| Item | Value |
|------|-------|
| CPU | AMD Ryzen 7 5800H with Radeon Graphics (8 cores / 16 threads, x86_64) |
| CPU Frequency | 403 MHz min / 4,465 MHz max (43% scaling reported during run) |
| Memory | 13 GiB RAM (3.8 GiB swap) |
| Compiler / Build | `g++ 13.3.0` (Ubuntu 24.04), `CMake 3.28.3`, Ninja, `Release` (`-O3 -DNDEBUG`) |
| Web / Script Runtime | Node.js `v22.24.0`, Python `3.12.3` |

## C++ Headless Benchmark (`hive_bench`)

Command:

```bash
cmake --build build_cmake --target hive_bench --parallel
./build_cmake/bridge/hive_bench
```

Scenario: `GRID-07` (`[-500, 500] × [-500, 500] × [0, 250]`, 4 obstacles, `HEXAGONAL_LATTICE`, spacing `14 m`), `ticks = 200`, `dt = 0.05 s` (`10 s` simulated time), `seed = 42`.
Note: Peak RSS is cumulative process high-water mark via `getrusage(RUSAGE_SELF).ru_maxrss`.

### SpatialPartition Path (Direct Neighbor Queries, No MessageBus)

| Mode | Drones | Wall (ms) | Avg (ms) | P95 (ms) | Max (ms) | Ticks/s | Snap Ser (ms) | Snap JSON (B / KB) | Messages | Collisions | Coverage % | Avg Batt % | Peak RSS (MB) |
|------|-------:|----------:|---------:|---------:|---------:|--------:|--------------:|-------------------:|---------:|-----------:|-----------:|-----------:|--------------:|
| SpatialPartition | 25 | 11.72 | 0.059 | 0.087 | 0.286 | 17057.8 | 0.463 | 40824 / 39.9 | 0 | 0 | 5.62 | 99.00 | 152.87 |
| SpatialPartition | 50 | 37.67 | 0.188 | 0.254 | 1.028 | 5309.9 | 1.092 | 81067 / 79.2 | 0 | 0 | 7.38 | 99.00 | 152.87 |
| SpatialPartition | 100 | 96.59 | 0.483 | 0.735 | 0.838 | 2070.7 | 1.600 | 161329 / 157.5 | 0 | 0 | 11.56 | 99.00 | 152.87 |
| SpatialPartition | 250 | 261.87 | 1.309 | 2.050 | 3.264 | 763.7 | 3.854 | 402330 / 392.9 | 0 | 0 | 14.62 | 99.00 | 152.87 |
| SpatialPartition | 500 | 620.12 | 3.101 | 4.773 | 7.049 | 322.5 | 8.440 | 800375 / 781.6 | 0 | 0 | 15.94 | 99.00 | 152.87 |
| SpatialPartition | 1000 | 1961.86 | 9.809 | 14.059 | 16.078 | 101.9 | 25.319 | 1588398 / 1551.2 | 0 | 2 | 16.00 | 99.00 | 152.87 |

### InProcessMessageBus Path (Peer Broadcast/Receive, `maxHistory = 4096`)

| Mode | Drones | Wall (ms) | Avg (ms) | P95 (ms) | Max (ms) | Ticks/s | Snap Ser (ms) | Snap JSON (B / KB) | Messages | Collisions | Coverage % | Avg Batt % | Peak RSS (MB) |
|------|-------:|----------:|---------:|---------:|---------:|--------:|--------------:|-------------------:|---------:|-----------:|-----------:|-----------:|--------------:|
| InProcessMessageBus | 25 | 24.61 | 0.123 | 0.160 | 0.198 | 8125.5 | 0.376 | 41032 / 40.1 | 5000 | 0 | 5.94 | 99.00 | 152.87 |
| InProcessMessageBus | 50 | 83.92 | 0.420 | 0.472 | 0.501 | 2383.2 | 0.699 | 81355 / 79.4 | 10000 | 0 | 8.94 | 99.00 | 152.87 |
| InProcessMessageBus | 100 | 381.84 | 1.909 | 3.083 | 3.674 | 523.8 | 1.530 | 161422 / 157.6 | 20000 | 0 | 11.62 | 99.00 | 152.87 |
| InProcessMessageBus | 250 | 2717.58 | 13.588 | 15.082 | 17.528 | 73.6 | 3.981 | 399670 / 390.3 | 50000 | 0 | 14.69 | 99.00 | 152.87 |
| InProcessMessageBus | 500 | 13575.28 | 67.876 | 76.091 | 94.104 | 14.7 | 7.588 | 793930 / 775.3 | 100000 | 1 | 15.44 | 99.00 | 152.87 |

### Key C++ Takeaways

- **SpatialPartition scales cleanly:** 1,000 drones average **9.809 ms/tick (101.9 ticks/s)** — ~5× faster than a 20 Hz (`50 ms`) simulation budget.
- **Snapshot serialization dominates at large swarm sizes:** At 1,000 drones, a single full Protocol v1 JSON snapshot is **1,588,398 B (1.55 MB)** and takes **25.319 ms** to serialize. Delta snapshots or binary framing would be the next scaling lever above ~250 drones.
- **InProcessMessageBus bottleneck at ≥ 500 drones:** At 500 drones, peer broadcast/receive with linear `m_peerCache` lookup averages **67.876 ms/tick (14.7 ticks/s)**, exceeding the `50 ms` real-time budget at `dt = 0.05 s`.

## C++ Test & Sanitizer Results (86 Tests)

| Build | Result | Sanitizer Errors | `SimEngineTest.ThousandDronesPerformance` (cap: `< 10,000 ms`) |
|-------|--------|------------------|----------------------------------------------------------------|
| Release (`build_cmake`) | 85 / 86 passed | N/A | **10,122.2 ms** uncontested (11,760.0 ms during parallel sanitizer compile) — **1.2% over threshold** |
| ASan (`build_cmake_asan`) | 85 / 86 passed | **0 memory / leak / UAF errors** | **37,487.0 ms** (~3.7× ASan instrumentation overhead) |
| UBSan (`build_cmake_ubsan`) | 85 / 86 passed | **0 undefined behavior runtime errors** | **14,997.6 ms** (~1.5× UBSan instrumentation overhead) |

> [!NOTE]
> `SimEngineTest.ThousandDronesPerformance` previously passed before CPU scaling settled at 43% and Phases 8–10 added per-tick weather/zone logic. The threshold in `core/tests/test_simengine.cpp` was intentionally **not** loosened. No memory, leak, or undefined-behavior issues were found by ASan or UBSan across all 86 tests.

## WebGL Rendering Baseline & Instancing Architecture

### Drone Render Mode Architecture (`src/scene/InstancedDroneLayer.ts`)

| Mode | Condition | Drone Draw Calls | Hero Composites |
|------|-----------|------------------|-----------------|
| `INSTANCED` | `ECO` tier **or** `PROC` (GLB disabled/unavailable) | **6** (`InstancedMesh` layers) | `0` |
| `HERO_GLB` | GLB enabled, non-ECO, `droneCount <= 32` | Full GLB composites | `droneCount` |
| `HYBRID` | GLB enabled, non-ECO, `droneCount > 32` | **6** (batched swarm) + leader/selected GLB | `1–2` |

In addition, `src/scene/ThreeCanvas.tsx` skips the `O(N²)` pairwise conflict-line scan and per-drone proximity checks when `drones.length > 200`, pauses rendering when `document.hidden` is true, throttles shadow updates (`shadowMap.autoUpdate = false`, 20 m grid-snapped every 8 frames), and caps DPR (`ECO: 1.0`, `BALANCED: 1.25`, `HIGH: 1.5`).

### Live Browser Baseline (Previously Captured on `GLB:19`)

Captured prior to the 40-GLB expansion and `InstancedDroneLayer` integration via Chrome 159 remote debugging (`127.0.0.1:9222`), `LIVE` + `AUTO` (`BALANCED`) mode:

| View / Mode | FPS | Frame Time (ms) | Draw Calls | Triangles | Textures |
|-------------|----:|----------------:|-----------:|----------:|---------:|
| Default `GLB:19` | 59–66 | 5.41–6.23 | 277 | 123,924 | 7 |
| Zoomed `GLB:19` | 53–55 | 2.45–2.90 | 133–187 | 118,056–120,064 | 7 |
| Zoomed `PROC` | 58 | 2.28 | 118 | 50,992 | 7 |

### GLB Asset Pipeline Budget (40 Assets)

Verified with `python3 -B blender/scripts/generate_glb_assets.py --verify --json`: **40 / 40 assets verified (`ok: true`)**, **1,057.7 KB total** across drones, all 5 scenes, and weather assets; `dist/assets/models` matches `public/assets/models` byte-for-byte.

### Untested Scope

- **Live browser re-measurement with `GLB:40` + `InstancedDroneLayer`** (including 100 / 500 / 1,000-drone browser FPS and visual inspection of the newer 21 GLB assets) has **not** been executed because Chrome remote debugging (`127.0.0.1:9222`) was not active in this session.
- **TSan (`build_cmake_tsan`)** was not re-run in this pass.
- Do not extrapolate 1,000-drone 60 FPS WebGL claims until re-measured live via `window.__HIVE_DEBUG_PERF`.
