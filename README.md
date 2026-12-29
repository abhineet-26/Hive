# HIVE — Autonomous Multi-Drone Swarm Simulation

HIVE is a decentralized multi-drone swarm simulation, LLM-assisted mission-control platform, and browser-based 3D digital twin.

- **Authoritative C++20 Simulation Core** (`core/`): `SimEngine`, `DroneAgent`, `Coordinator`, `Avoider`, `Motion`, `Environment`, `SpatialPartition`, `CoverageGrid` (40×40 spatial grid), `MessageBus` (`InProcessMessageBus`, `UdpMessageBus`), `SensorSuite`, `FaultInjector`, `Metrics`, and `Replay`.
- **C++ Crow Bridge** (`bridge/`): Versioned JSON WebSocket boundary (`ws://localhost:9002/ws`) + HTTP health endpoint (`http://localhost:9002/health`). See [bridge/PROTOCOL.md](bridge/PROTOCOL.md).
- **Browser 3D Client & LLM Console** (`src/`, `server.ts`): React 19 + TypeScript + Vite + Three.js cockpit running at repo root. Connects live to `hive_server` when available and clearly displays `MOCK` / `STALE` / `LIVE` mode.

## Implemented Subsystems

- **Phase 2 — Messaging & Network Faults**: Bounded, thread-safe `InProcessMessageBus` (mutex-guarded history ring with per-receiver cursors), sequence/stale-message rejection in agents, and `FaultInjector` support for packet drop, latency, duplicate rate, and full blackout.
- **Phase 3 — Coverage & Metrics**: 40×40 spatial `CoverageGrid` tracking `resolvedCells` / `totalCells` and versioned `Metrics` JSON export (`schema_version: 1`).
- **Phase 4 — Replay (HIVE-REC v2)**: Structured replay recording/loading storing `version: 2`, `mode: "recorded_snapshot_playback"`, `seed`, `dt`, `scenarioId`, `events`, `commands`, and `frames`, controllable over the bridge via `replay_start`, `replay_stop`, `replay_clear`, and `replay_save`.
- **Phase 6 — Server-Side LLM Adapter**: Express backend (`server.ts`, `server/llmAdapter.ts`) handling Gemini or deterministic fallback mission planning with protocol v1 validation and a bounded audit log exposed at `GET /api/mission-audit`.
- **Phase 7 — Optional 3D Assets**: 40 artist-swappable low-poly PBR GLB assets under `public/assets/models/` (drones, all 5 scenes, and weather effects) generated via offline scripts under `blender/`, with procedural geometry fallback so Blender is never required at runtime.
- **Phases 8–10 — Weather, Sensors, Faults & Replay UI**: C++ and bridge support for `set_weather` / `set_sensor_config`, wind/drag/visibility/no-fly zone steering, duplicate/blackout fault controls, and `HIVE-REC v2` save/clear actions, mirrored in the React console and validated `server/llmAdapter.ts`.
- **Phase 12 — Performance Engineering**: 6-draw-call `THREE.InstancedMesh` drone layer (`src/scene/InstancedDroneLayer.ts`) with `HERO_GLB` / `INSTANCED` / `HYBRID` mode selection, headless C++ benchmark (`bridge/tools/hive_bench.cpp`), and measured results in [PERFORMANCE.md](PERFORMANCE.md).
- **Phase 13 — AI-Assisted Workflow & Guardrails**: Repository guide in [AGENTS.md](AGENTS.md), one-command verification via [scripts/verify_all.sh](scripts/verify_all.sh), and GLB asset verification + `dist/` parity checks in CI.
- **WebGL Quality Tiers**: Live `ECO` / `AUTO` / `HIGH` render quality selector in the 3D viewport (force low-end mode on load with `?quality=low`).

## Repository Layout Decision

The React/Vite frontend intentionally remains at the repository root (`src/`, `index.html`, `package.json`, `vite.config.ts`, `server.ts`) rather than moving under `web/` in order to preserve git history and avoid unnecessary churn across tooling configs. AI Studio prototype artifacts (`public/assets/aistudio/`, `tmp/`, `metadata.json`, boilerplate `README.md`) have been removed.

## Building & Running the C++ Engine

### Using CMake (standard)

```bash
cmake -S . -B build_cmake -G Ninja
cmake --build build_cmake
ctest --test-dir build_cmake --output-on-failure
```

Sanitizer builds:

```bash
cmake -S . -B build_cmake_asan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=asan && cmake --build build_cmake_asan && ctest --test-dir build_cmake_asan --output-on-failure
cmake -S . -B build_cmake_tsan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=tsan && cmake --build build_cmake_tsan && ctest --test-dir build_cmake_tsan --output-on-failure
cmake -S . -B build_cmake_ubsan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=ubsan && cmake --build build_cmake_ubsan && ctest --test-dir build_cmake_ubsan --output-on-failure
```

### Run the Live Bridge Server

```bash
./build_cmake/bridge/hive_server 9002 24
```

- WebSocket endpoint: `ws://localhost:9002/ws`
- Health check: `http://localhost:9002/health`

## Running & Testing the Browser Client

```bash
npm install
npm run lint
npm test
npm run build
npm run dev
```

- Optional: set `GEMINI_API_KEY` in `.env.local` for live Gemini mission-planning proposals via `server.ts` (otherwise deterministic fallback parsing is used).
- Optional: set `VITE_HIVE_WS_URL` (defaults to `ws://localhost:9002/ws`) to point the browser at a different bridge host/port.
- Optional: append `?quality=low` to the browser URL to start the 3D scene in `ECO` quality mode.
- Audit log: `GET http://localhost:3000/api/mission-audit` returns the bounded server-side LLM audit log (no credentials or raw secrets stored).

The frontend automatically connects to `ws://localhost:9002/ws`. If the C++ bridge is offline, the UI stays usable in visibly labeled **`MOCK`** mode and promotes to **`LIVE`** as soon as the first valid protocol v1 snapshot arrives.

## CI & Verification

Run the full local verification gate (GLB verification, C++ Release + `ctest`, TypeScript lint, Node tests, Vite build, and `dist/` asset parity diff) with:

```bash
bash scripts/verify_all.sh
```

See [AGENTS.md](AGENTS.md) for architecture invariants and multi-agent workflow rules, and [PERFORMANCE.md](PERFORMANCE.md) for benchmark results.

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main`:
- **C++ Engine & Contract Tests**: configures, builds, and runs `ctest` across `core/` and `bridge/`.
- **Web Build & LLM Adapter Tests**: verifies the GLB asset pipeline, runs `npm run lint`, `npm run build`, checks `diff -rq public/assets/models dist/assets/models`, and runs `node --experimental-strip-types --test tests/*.test.mjs`.

## Architecture Invariants

- The C++ simulation engine is authoritative; browser interpolation is never written back as simulation state.
- All operator/LLM actions go through the versioned, validated `control_command` boundary and receive an explicit `command_result` (`accepted` / `rejected`).
- Provider API keys stay server-side in `server.ts` and are never exposed in frontend bundles.
