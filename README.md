<div align="center">

# 🐝 HIVE — Autonomous Multi-Drone Swarm Simulation

**Authoritative C++20 Swarm Physics · Versioned WebSocket Bridge · Real-Time 3D Digital Twin · Server-Side AI Copilot**

![C++20](https://img.shields.io/badge/C%2B%2B-20-00599C?style=flat-square&logo=cplusplus&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-0.186-000000?style=flat-square&logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![GLB Assets](https://img.shields.io/badge/GLB%20Pipeline-40%20Assets-51DEA3?style=flat-square)
![Node Tests](https://img.shields.io/badge/Node%20Tests-76%2F76%20Pass-22C55E?style=flat-square)
![License](https://img.shields.io/badge/License-Apache--2.0-blue?style=flat-square)

[✨ Highlights](#-highlights) · [📸 Visual Tour](#-visual-tour) · [🏗️ Architecture](#️-architecture) · [🚀 Quick Start](#-quick-start) · [🧪 Verification](#-verification--ci) · [📚 Docs](#-documentation-index)

</div>

---

![HIVE Midtown Canyons 3D Cockpit](assets/screenshots/grid07_overview.png)

> **HIVE** is a decentralized multi-drone swarm simulator and 3D operations cockpit powered by an **authoritative C++20 simulation engine**, streamed over a **versioned JSON WebSocket Protocol v1 bridge**, and rendered in the browser with **React 19 + Three.js** featuring **40 artist-swappable PBR GLB assets**, **6-draw-call GPU instancing**, and an optional **server-side Gemini mission planner**.

---

## ✨ Highlights

| Pillar | What You Get |
| :--- | :--- |
| ⚙️ **Authoritative C++20 Core** | Fixed-timestep `SimEngine`, `DroneAgent`, `Coordinator` leader election, `Avoider` steering, `Motion` dynamics, `Environment` (weather, wind, no-fly zones), `SpatialPartition`, 40×40 `CoverageGrid`, `SensorSuite`, `FaultInjector`, `Metrics`, and `HIVE-REC v2` `Replay`. |
| 🌉 **Versioned Bridge (Protocol v1)** | Crow HTTP/WebSocket server (`ws://localhost:9002/ws` + `/health`) enforcing strict schema validation on every `control_command` and returning explicit `command_result` (`accepted` / `rejected`). |
| 🎨 **40-Asset Low-Poly PBR GLB Pipeline** | Full-world optional GLBs covering **3 drone classes**, **all 5 virtual corridors**, and **3 weather conditions** (`1,057.7 KB` total, `20,042` tris) with instant procedural fallbacks — **Blender is never required at runtime**. |
| ⚡ **Adaptive WebGL & GPU Instancing** | Live `ECO` / `AUTO` / `HIGH` quality selector, `GLB` / `PROC` toggle, shadow throttling, and `InstancedDroneLayer` (`HERO_GLB` ≤ 32 drones, `INSTANCED` 6 draw calls, `HYBRID` > 32 GLB drones). |
| 🌦️ **Dynamic Weather & Sensors** | Real-time `CLEAR SKY`, `RAIN & WET`, and `FOGGY HAZE` conditions synced bidirectionally with C++ wind vectors, drag, battery multipliers, visibility clamping, and soft volumetric fog/rain effects. |
| 🤖 **Server-Side AI Copilot** | Express backend (`server.ts`, `server/llmAdapter.ts`) supporting Gemini or deterministic fallback mission planning, tool allow-listing, forced confirmations on risky actions (`kill_leader`, `blackout`, `packetLossPercent >= 50`), and bounded audit logging (`GET /api/mission-audit`). |
| 🛡️ **Honest Telemetry & Safety** | Explicit `LIVE` / `MOCK` / `STALE` mode banners, `C++ AUTHORITATIVE` vs. `VISUAL ONLY — Three.js` labels, and zero API keys exposed in client bundles. |

---

## 📸 Visual Tour

All screenshots below are real **1440×900 Chrome captures** running live against `hive_server` (`LIVE` mode, `GLB:40`, **0 console errors, 0 warnings**).

### 🏙️ Midtown Canyons (`GRID-07`) & Responsive Controls Drawer
| Default Cockpit (`AUTO` · `GLB:40` · 24 Drones) | Expanded `CONTROLS` Drawer (Zero Pill Overlap) |
| :---: | :---: |
| ![GRID-07 Overview](assets/screenshots/grid07_overview.png) | ![Controls Drawer Open](assets/screenshots/controls_drawer_open.png) |

### 🌦️ Dynamic Weather Conditions (GLB Clouds, Rain & Soft Fog)
| `RAIN & WET` (Thinned Streaks & Wet Specular) | `FOGGY HAZE` (Seamless Horizon Skirt & Mist) |
| :---: | :---: |
| ![GRID-07 Rain](assets/screenshots/grid07_rain.png) | ![GRID-07 Fog](assets/screenshots/grid07_fog.png) |

### 🏭 Industrial Complex & ✈️ Tactical Airbase (`64`-Drone `HYBRID` Instancing)
| `IND-TF3` — GLB Leader + Instanced Hex Swarm & Sharp Decals | `BENCH-01` — Tactical Airbase & Runway Corridor |
| :---: | :---: |
| ![IND-TF3 Hybrid 64 Drones](assets/screenshots/ind_tf3_hybrid_64.png) | ![BENCH-01 Airbase](assets/screenshots/bench01_airbase.png) |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph CPP["⚙️ C++20 Authoritative Engine"]
        CORE["core/\nSimEngine · DroneAgent\nSpatialPartition · CoverageGrid\nWeather · Sensors · FaultInjector"]
        BUS["Messaging\nInProcessMessageBus · UdpMessageBus"]
        REC["HIVE-REC v2\nReplay & Metrics JSON"]
        BRIDGE["bridge/hive_server\nCrow WS :9002/ws · /health\nProtocol v1 Validator"]
        CORE <--> BUS
        CORE --> REC
        CORE <--> BRIDGE
    end

    subgraph NODE["🖥️ Express Server (:3000)"]
        API["server.ts + server/llmAdapter.ts\nGemini / Deterministic Fallback\nPOST /api/mission-planner\nGET /api/mission-audit"]
        KEYS["🔐 GEMINI_API_KEY\n(Server-Side Only)"]
        KEYS -.-> API
    end

    subgraph WEB["🌐 React 19 + Three.js Cockpit"]
        ADAPTER["src/simulation/engine.ts\nSingle Z-up → Y-up Transform\nLIVE / MOCK / STALE Adapter"]
        SCENE["src/scene/\nThreeCanvas · InstancedDroneLayer\nAssetPipeline · EnvironmentScene"]
        UI["src/components/\n10 Operator Views · Mini-Map\nQuality & Weather Controls"]
        ADAPTER --> SCENE
        ADAPTER --> UI
    end

    BRIDGE <-->|"JSON Snapshots &\ncontrol_command / command_result"| ADAPTER
    UI <-->|"Validated Proposals"| API
```

### Non-Negotiable Architecture Invariants

1. **C++ Engine Is Authoritative** — Browser interpolation, camera motion, and Three.js visuals are never written back as simulation state.
2. **Single Coordinate Boundary** — C++ `Vec3` is Z-up meters; Three.js is Y-up meters. The sole conversion `(x, y, z) -> (x, z, y)` lives in `src/simulation/engine.ts`.
3. **Versioned Control Boundary** — All operator and LLM actions pass through validated Protocol v1 `control_command` payloads with explicit `command_result` (`accepted` / `rejected`).
4. **Honest Mode Labels** — The UI visibly distinguishes `LIVE`, `MOCK`, and `STALE` states and never fabricates telemetry or benchmark metrics.
5. **Secrets Stay Server-Side** — `GEMINI_API_KEY` lives exclusively in `.env.local` / `server.ts` and is never bundled into `dist/`.
6. **Zero Runtime Tooling Dependencies** — No runtime dependency on Blender, Stitch, AI Studio, or Antigravity.

---

## 🗺️ Repository Layout

| Path | Responsibility |
| :--- | :--- |
| `core/` | Authoritative C++20 swarm engine, spatial partitioning, weather/sensor physics, fault injection, replay, and GoogleTest suite. |
| `bridge/` | Protocol v1 schema ([PROTOCOL.md](bridge/PROTOCOL.md)), `hive_server`, headless benchmark CLI (`hive_bench`), and contract tests. |
| `server.ts`, `server/` | Express dev/prod server, AI mission-planner adapter, allow-list validator, and bounded audit log. |
| `src/` | React 19 + TypeScript + Vite + Three.js cockpit (intentionally kept at repo root to preserve git history and tooling paths). |
| `src/scene/` | `ThreeCanvas`, `InstancedDroneLayer` (6 draw calls), `DroneModel`, `EnvironmentScene`, and `AssetPipeline`. |
| `public/assets/models/` | 40 verified low-poly PBR `.glb` models + `manifest.json` (`1,057.7 KB` total). |
| `assets/screenshots/` | Showcase Chrome screenshots used by `README.md` and `PERFORMANCE.md`. |
| `blender/` | Offline Python generation/export scripts, artist guide, and asset licenses. |
| `tests/` | Node unit/contract tests (`asset_pipeline`, `frontend_protocol`, `instanced_drone`, `llm_adapter`). |
| `scripts/verify_all.sh` | Single-command verification gate (GLB verify → CMake Release/CTest → lint → Node tests → build → asset diff). |

---

## 🚀 Quick Start

### 1️⃣ Build & Run the C++ Bridge Server

```bash
# Configure & build (Release)
cmake -S . -B build_cmake -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build_cmake --parallel
ctest --test-dir build_cmake --output-on-failure

# Start live bridge server (port 9002, 24 drones)
./build_cmake/bridge/hive_server 9002 24
```

- **WebSocket:** `ws://localhost:9002/ws`
- **Health Check:** `http://localhost:9002/health`

> 💡 **Offline CMake tip:** If GoogleTest is already cached in `build/_deps`, append `-DFETCHCONTENT_SOURCE_DIR_GOOGLETEST="$PWD/build/_deps/googletest-src"`.

### 2️⃣ Build & Run the Web Cockpit

```bash
npm install
npm run lint
npm test
npm run build
npm run dev
```

- Open **`http://localhost:3000`** in your browser.
- If `hive_server` is offline, the cockpit stays usable in visibly labeled **`MOCK`** mode and promotes automatically to **`LIVE`** when the first valid Protocol v1 snapshot arrives.

### Optional Environment & URL Flags

| Option | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` (`.env.local`) | Enables live Gemini mission planning via `server.ts` (otherwise deterministic fallback parsing is used). |
| `VITE_HIVE_WS_URL` | Overrides default bridge endpoint (`ws://localhost:9002/ws`). |
| `?quality=low` | Starts the 3D cockpit in **`ECO`** mode (DPR `1.0`, no shadows, 6-draw-call instancing). |
| `GET /api/mission-audit` | Returns the bounded server-side LLM audit log (no credentials or raw keys stored). |

---

## 🧭 Implemented Subsystems & Phases

| Phase | Subsystem | Summary |
| :--- | :--- | :--- |
| **2** | 💬 Messaging & Faults | Bounded, thread-safe `InProcessMessageBus`, stale/duplicate sequence rejection, `FaultInjector` (drop, latency, duplicate rate, blackout). |
| **3** | 📊 Coverage & Metrics | 40×40 spatial `CoverageGrid` (`resolvedCells` / `totalCells`) and versioned JSON metrics (`schema_version: 1`). |
| **4** | 📼 Replay (`HIVE-REC v2`) | Structured replay with `seed`, `dt`, `scenarioId`, `events`, `commands`, `faults`, and `frames` (`replay_start` / `stop` / `clear` / `save`). |
| **6** | 🤖 Server-Side LLM | Gemini + deterministic fallback mission planning, Protocol v1 validation, forced confirmations, and bounded audit log. |
| **7** | 🧊 40-Asset GLB Pipeline | Drones, 5 full scenarios (`GRID-07`, `VAL-B9`, `IND-TF3`, `MAR-16`, `BENCH-01`), and weather GLBs with procedural fallbacks. |
| **8–10** | 🌦️ Weather, Sensors & UI | C++ wind/drag/battery/visibility/no-fly steering, `set_weather` / `set_sensor_config` bridge commands, duplicate/blackout UI, replay save/clear UI. |
| **12** | ⚡ Performance Engineering | 6-draw-call `InstancedDroneLayer` (`HERO_GLB` / `INSTANCED` / `HYBRID`), `hive_bench`, ASan/UBSan audits, and [PERFORMANCE.md](PERFORMANCE.md). |
| **13** | 🤖 AI-Assisted Workflow | [AGENTS.md](AGENTS.md), [scripts/verify_all.sh](scripts/verify_all.sh), and GLB + `dist/` parity checks in CI. |

---

## 🧪 Verification & CI

Run the full local verification gate in one command:

```bash
bash scripts/verify_all.sh              # GLB + C++ Release/CTest + Web lint/test/build + asset parity
bash scripts/verify_all.sh --skip-cpp   # GLB + Web only
bash scripts/verify_all.sh --skip-web   # GLB + C++ only
```

### Sanitizer Builds & Benchmarks

```bash
# Headless C++ benchmark (25 → 1,000 drones)
./build_cmake/bridge/hive_bench

# ASan / UBSan / TSan
cmake -S . -B build_cmake_asan  -G Ninja -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=asan  && cmake --build build_cmake_asan  --parallel && ctest --test-dir build_cmake_asan  --output-on-failure
cmake -S . -B build_cmake_ubsan -G Ninja -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=ubsan && cmake --build build_cmake_ubsan --parallel && ctest --test-dir build_cmake_ubsan --output-on-failure
cmake -S . -B build_cmake_tsan  -G Ninja -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=tsan  && cmake --build build_cmake_tsan  --parallel && ctest --test-dir build_cmake_tsan  --output-on-failure
```

### GitHub Actions (`.github/workflows/ci.yml`)
- **`cpp-tests`**: Configures, builds (Release), and runs `ctest` across `core/` and `bridge/`.
- **`web-and-llm`**: Runs GLB verification (`generate_glb_assets.py --verify --json`), `npm install`, `npm run lint`, `npm run build`, `diff -rq public/assets/models dist/assets/models`, and `node --experimental-strip-types --test tests/*.test.mjs`.

---

## 📚 Documentation Index

- ⚡ [PERFORMANCE.md](PERFORMANCE.md) — Full `hive_bench` tables, charts, ASan/UBSan results, GLB budgets, and Chrome captures.
- 🤖 [AGENTS.md](AGENTS.md) — Architecture invariants, build commands, and multi-agent disjoint-ownership checklist.
- 🌉 [bridge/PROTOCOL.md](bridge/PROTOCOL.md) — WebSocket Protocol v1 schema and `control_command` contract.
- 🎨 [blender/README.md](blender/README.md) — Offline GLB generation and artist-replacement guide.
- 📜 [blender/ASSET_LICENSES.md](blender/ASSET_LICENSES.md) — Provenance and licensing for all 40 GLB assets.
- 🤝 [CONTRIBUTING.md](CONTRIBUTING.md) — Contribution guidelines.

<div align="center">

<sub>Built with authoritative C++20 physics, Three.js PBR instancing, and zero runtime magic. ✨</sub>

</div>
