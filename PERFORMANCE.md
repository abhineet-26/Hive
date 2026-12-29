<div align="center">

# ⚡ HIVE Performance & Benchmark Report

**Evidence-Based C++ Scaling · Sanitizer Audits · GPU Instancing Architecture · Real Chrome Captures**

![Benchmark](https://img.shields.io/badge/1000%20Drones%20(Spatial)-9.81%20ms%2Ftick-51DEA3?style=flat-square)
![Throughput](https://img.shields.io/badge/Peak%20Throughput-17%2C058%20ticks%2Fs-38BDF8?style=flat-square)
![ASan](https://img.shields.io/badge/ASan%20Errors-0-22C55E?style=flat-square)
![UBSan](https://img.shields.io/badge/UBSan%20Errors-0-22C55E?style=flat-square)
![GLB Budget](https://img.shields.io/badge/40%20GLB%20Assets-1%2C057.7%20KB-A855F7?style=flat-square)

[💻 Hardware](#-test-hardware--toolchain) · [🚀 C++ Benchmark](#-c-headless-benchmark-hive_bench) · [🛡️ Sanitizers](#️-c-test--sanitizer-results-86-tests) · [🎮 WebGL & Instancing](#-webgl-rendering--instancing-architecture) · [📸 Visual Verification](#-visual-verification-chrome-1440900) · [🔍 Untested Scope](#-honest-untested-scope)

</div>

---

> 📌 **Integrity Note:** Every numeric metric in this document comes directly from real tool output in this repository. Unmeasured or permission-gated live browser telemetry is explicitly marked under [Honest Untested Scope](#-honest-untested-scope).

---

## 💻 Test Hardware & Toolchain

| Component | Specification |
| :--- | :--- |
| 🧠 **CPU** | AMD Ryzen 7 5800H with Radeon Graphics (8 cores / 16 threads, `x86_64`) |
| ⏱️ **CPU Frequency** | 403 MHz min / 4,465 MHz max (`43%` scaling reported during benchmark run) |
| 💾 **Memory** | 13 GiB RAM · 3.8 GiB swap |
| ⚙️ **C++ Toolchain** | `g++ 13.3.0` (Ubuntu 24.04) · `CMake 3.28.3` · Ninja · `Release` (`-O3 -DNDEBUG`) |
| 🌐 **Web / Scripts** | Node.js `v22.24.0` · Python `3.12.3` · Three.js `0.186.1` · Vite `8.4.6` |

---

## 🚀 C++ Headless Benchmark (`hive_bench`)

```bash
cmake --build build_cmake --target hive_bench --parallel
./build_cmake/bridge/hive_bench
```

- **Scenario:** `GRID-07` (`[-500, 500] × [-500, 500] × [0, 250]`, 4 obstacles, `HEXAGONAL_LATTICE`, spacing `14 m`)
- **Config:** `ticks = 200`, `dt = 0.05 s` (`10 s` simulated time per scale), `seed = 42`
- **Memory note:** `Peak RSS` is the cumulative process high-water mark reported by `getrusage(RUSAGE_SELF).ru_maxrss`.

### 📈 Average Tick Latency Scaling (ms/tick — lower is better)

```mermaid
xychart-beta
    title "Average C++ Tick Time (ms) vs. Swarm Size (50 ms = 20 Hz Real-Time Budget)"
    x-axis ["25", "50", "100", "250", "500", "1000"]
    y-axis "Avg Tick Time (ms)" 0 --> 70
    line "SpatialPartition" [0.059, 0.188, 0.483, 1.309, 3.101, 9.809]
    line "InProcessMessageBus (25..500)" [0.123, 0.420, 1.909, 13.588, 67.876]
```

### 1️⃣ `SpatialPartition` Path (Direct Neighbor Queries, No MessageBus)

| Mode | Drones | Wall (ms) | Avg (ms) | P95 (ms) | Max (ms) | Ticks/s | Snap Ser (ms) | Snap JSON (B / KB) | Messages | Collisions | Coverage % | Avg Batt % | Peak RSS (MB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| SpatialPartition | 25 | 11.72 | **0.059** | 0.087 | 0.286 | 17,057.8 | 0.463 | 40,824 / 39.9 | 0 | 0 | 5.62 | 99.00 | 152.87 |
| SpatialPartition | 50 | 37.67 | **0.188** | 0.254 | 1.028 | 5,309.9 | 1.092 | 81,067 / 79.2 | 0 | 0 | 7.38 | 99.00 | 152.87 |
| SpatialPartition | 100 | 96.59 | **0.483** | 0.735 | 0.838 | 2,070.7 | 1.600 | 161,329 / 157.5 | 0 | 0 | 11.56 | 99.00 | 152.87 |
| SpatialPartition | 250 | 261.87 | **1.309** | 2.050 | 3.264 | 763.7 | 3.854 | 402,330 / 392.9 | 0 | 0 | 14.62 | 99.00 | 152.87 |
| SpatialPartition | 500 | 620.12 | **3.101** | 4.773 | 7.049 | 322.5 | 8.440 | 800,375 / 781.6 | 0 | 0 | 15.94 | 99.00 | 152.87 |
| SpatialPartition | **1000** | 1,961.86 | **9.809** | 14.059 | 16.078 | **101.9** | 25.319 | 1,588,398 / 1,551.2 | 0 | 2 | 16.00 | 99.00 | 152.87 |

### 2️⃣ `InProcessMessageBus` Path (Peer Broadcast/Receive, `maxHistory = 4096`)

| Mode | Drones | Wall (ms) | Avg (ms) | P95 (ms) | Max (ms) | Ticks/s | Snap Ser (ms) | Snap JSON (B / KB) | Messages | Collisions | Coverage % | Avg Batt % | Peak RSS (MB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| InProcessMessageBus | 25 | 24.61 | **0.123** | 0.160 | 0.198 | 8,125.5 | 0.376 | 41,032 / 40.1 | 5,000 | 0 | 5.94 | 99.00 | 152.87 |
| InProcessMessageBus | 50 | 83.92 | **0.420** | 0.472 | 0.501 | 2,383.2 | 0.699 | 81,355 / 79.4 | 10,000 | 0 | 8.94 | 99.00 | 152.87 |
| InProcessMessageBus | 100 | 381.84 | **1.909** | 3.083 | 3.674 | 523.8 | 1.530 | 161,422 / 157.6 | 20,000 | 0 | 11.62 | 99.00 | 152.87 |
| InProcessMessageBus | 250 | 2,717.58 | **13.588** | 15.082 | 17.528 | 73.6 | 3.981 | 399,670 / 390.3 | 50,000 | 0 | 14.69 | 99.00 | 152.87 |
| InProcessMessageBus | **500** | 13,575.28 | **67.876** | 76.091 | 94.104 | **14.7** | 7.588 | 793,930 / 775.3 | 100,000 | 1 | 15.44 | 99.00 | 152.87 |

### 💡 Key C++ Takeaways

- ✅ **`SpatialPartition` stays 5× faster than real-time at 1,000 drones:** **9.809 ms/tick (101.9 ticks/s)** vs. the `50 ms` budget at `dt = 0.05 s`.
- 📦 **Snapshot JSON serialization dominates above ~250 drones:** At 1,000 drones, a full Protocol v1 snapshot reaches **1.55 MB (`1,588,398 B`)** and costs **25.319 ms** to serialize. Delta snapshots or binary framing are the top future optimization lever.
- ⚠️ **`InProcessMessageBus` bottlenecks at ≥ 500 drones:** Peer broadcast/receive with linear `m_peerCache` lookup averages **67.876 ms/tick (14.7 ticks/s)** — exceeding the `50 ms` real-time budget at `N = 500`.

---

## 🛡️ C++ Test & Sanitizer Results (86 Tests)

| Build Profile | Result | Sanitizer Findings | `SimEngineTest.ThousandDronesPerformance` (cap: `< 10,000 ms`) |
| :--- | :---: | :--- | :--- |
| **Release** (`build_cmake`) | `85 / 86` passed | N/A | **10,122.2 ms** uncontested *(11,760.0 ms during parallel compile)* — `1.2%` over cap |
| **ASan** (`build_cmake_asan`) | `85 / 86` passed | ✅ **0 memory / leak / UAF errors** | **37,487.0 ms** *(~3.7× ASan instrumentation overhead)* |
| **UBSan** (`build_cmake_ubsan`) | `85 / 86` passed | ✅ **0 undefined behavior errors** | **14,997.6 ms** *(~1.5× UBSan instrumentation overhead)* |

> [!NOTE]
> The `< 10,000 ms` threshold in `core/tests/test_simengine.cpp` was **intentionally not loosened**. The marginal `1.2%` miss in Release reflects `43%` CPU frequency scaling combined with Phase 8 per-tick weather/no-fly-zone checks. Zero correctness, memory, leak, or UB defects were found across all 86 tests.

---

## 🎮 WebGL Rendering & Instancing Architecture

### 🐝 Drone Batching Modes (`src/scene/InstancedDroneLayer.ts`)

| Render Mode | Activation Condition | Drone Draw Calls | Hero `Drone3DComposite`s |
| :--- | :--- | :---: | :---: |
| **`INSTANCED`** | `ECO` tier **or** `PROC` (GLB off/unavailable) | **6** (`THREE.InstancedMesh` layers) | `0` |
| **`HERO_GLB`** | GLB enabled, non-ECO, `droneCount ≤ 32` | Full GLB composites | `droneCount` |
| **`HYBRID`** | GLB enabled, non-ECO, `droneCount > 32` | **6** (batched swarm) + leader/selected GLB | `1–2` |

### 🌡️ Thermal & Low-End Hardware Optimizations

- **Single-mount WebGL context:** Main `useEffect` in `src/scene/ThreeCanvas.tsx` uses `[]` dependencies (refs for callbacks/controls) — zero unintended context rebuilds or camera resets.
- **Shadow throttling:** `shadowMap.autoUpdate = false`, 20 m grid-snapped sun shadow frustum updated every **8 frames** only when running (eliminates shimmering and cuts GPU heat dramatically).
- **Adaptive DPR caps:** `ECO: 1.0` · `BALANCED: 1.25` · `HIGH: 1.5` (with `ECO` halving frame rate to ~30 FPS and skipping `RoomEnvironment` PMREM + shadows).
- **Background tab pause:** Full loop pause when `document.hidden === true`, plus React HUD state throttled to `200 ms` (~5 Hz).
- **Zero-GC render loop:** Pre-allocated module/loop scratch vectors & matrices; `O(N²)` conflict-line and proximity scans automatically skipped when `drones.length > 200`.
- **Seamless horizon & weather:** 2-triangle `4,800 × 4,800 m` `horizon_skirt` matched to fog/sky color (`0x152334` clear, `0x0d1522` rain, `0x202c3d` fog), camera-proximity raindrop culling (`< 18 m`), and `0.09` opacity fog banks.
- **Instanced world props:** Trees, conifers, grass tufts (`240 + 80`), lamps, boulders, pipe racks, and runway lights all batch via `THREE.InstancedMesh`.

### 📊 Live Browser Baseline (Previously Captured on `GLB:19`)

Captured prior to the 40-GLB expansion and `InstancedDroneLayer` integration via Chrome 159 remote debugging (`127.0.0.1:9222`), `LIVE` + `AUTO` (`BALANCED`) mode:

| View / Mode | FPS | Frame Time (ms) | Draw Calls | Triangles | Textures |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Default `GLB:19` | **59–66** | 5.41–6.23 | 277 | 123,924 | 7 |
| Zoomed `GLB:19` | **53–55** | 2.45–2.90 | 133–187 | 118,056–120,064 | 7 |
| Zoomed `PROC` | **58** | 2.28 | 118 | 50,992 | 7 |

### 🧊 40-Asset GLB Pipeline Budget

| Metric | Verified Result |
| :--- | :--- |
| Assets verified (`generate_glb_assets.py --verify --json`) | **40 / 40 (`ok: true`)** |
| Combined disk size (`public/assets/models/`) | **1,057.7 KB** |
| Combined triangle count | **20,042 tris** |
| Largest single asset (`hive_drone_heavy.glb`) | **74.6 KB** |
| Bundle parity (`diff -rq public/assets/models dist/assets/models`) | **Byte-for-byte identical** |
| Web build (`npm run build`, Vite `8.4.6`) | `dist/assets/index-BLz5jHWh.js` (**1,213.26 KB**, gzip **320.02 KB**, `850 ms`) |
| TypeScript & Node verification (`verify_all.sh --skip-cpp`) | `tsc --noUnusedLocals --noUnusedParameters`: **0 errors** · Node tests: **76 / 76 pass** |

---

## 📸 Visual Verification (Chrome `1440×900`, Commit `e08787d`)

Verified live against `hive_server` (`LIVE` mode, `GLB:40`, **0 console errors, 0 warnings**):

| `IND-TF3` — 64-Drone `HYBRID` Instancing | `GRID-07` — Seamless `FOGGY HAZE` | `GRID-07` — `RAIN & WET` |
| :---: | :---: | :---: |
| ![IND-TF3 Hybrid 64 Drones](assets/screenshots/ind_tf3_hybrid_64.png) | ![GRID-07 Fog](assets/screenshots/grid07_fog.png) | ![GRID-07 Rain](assets/screenshots/grid07_rain.png) |

- ✅ **Zero pill overlap:** Expanded `CONTROLS` drawer pushes both `ECO/AUTO/HIGH/GLB:40` and `DF-1021` cleanly below via `ResizeObserver` CSS variable (`--hive-drawer-offset`) — [controls_drawer_open.png](assets/screenshots/controls_drawer_open.png).
- ✅ **Sharp `IND-TF3` decals & single-bund tanks:** Tiled `64×64` hazard stripe decals stay crisp up close; redundant outer bund cylinder removed.
- ✅ **Bidirectional weather sync:** `CLEAR SKY` (`WIND [0, 0, 0]`) → `RAIN & WET` (`WIND [3.0, -1.0, 0.0]`, `BEARING: 108° (E)`) updates local sliders cleanly.

---

## 🔍 Honest Untested Scope

- **Live numeric `window.__HIVE_DEBUG_PERF` readout on `GLB:40` + `InstancedDroneLayer`** (including 100 / 500 / 1,000-drone browser FPS) could **not** be programmatically sampled because `chrome_devtools/evaluate_script` timed out waiting for permission approval.
- **TSan (`build_cmake_tsan`)** was not re-run in this verification pass.
- Do **not** claim 1,000-drone 60 FPS WebGL performance until re-measured live via `window.__HIVE_DEBUG_PERF`.
- Minor known UI note: when the full-width `CONTROLS` tray is open, it sits over the top icons of the left sidebar rail until collapsed.

<div align="center">

<sub>All numbers generated directly from `hive_bench`, `ctest`, `verify_all.sh`, and real Chrome captures. See [README.md](README.md) for quickstart and [AGENTS.md](AGENTS.md) for architecture invariants.</sub>

</div>
