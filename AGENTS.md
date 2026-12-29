# HIVE — Agent & Contributor Guide

This file is the canonical onboarding map for AI coding agents and human contributors working in the HIVE repository. Keep changes surgical, grounded in tool output, and respectful of the architecture invariants below.

## Architecture Map

| Path | Responsibility |
|------|----------------|
| `core/` | Authoritative C++20 swarm simulation engine (`SimEngine`, `DroneAgent`, `Coordinator`, `Avoider`, `Motion`, `Environment`, `SpatialPartition`, `CoverageGrid`, `InProcessMessageBus`, `UdpMessageBus`, `SensorSuite`, `FaultInjector`, `Metrics`, `Replay`). |
| `bridge/` | Versioned JSON WebSocket boundary (`ws://localhost:9002/ws`), HTTP health check (`http://localhost:9002/health`), `hive_server`, and `hive_bench` headless benchmark CLI. Contract: [bridge/PROTOCOL.md](bridge/PROTOCOL.md). |
| `server.ts`, `server/llmAdapter.ts` | Express backend hosting Vite (dev) / static bundle (prod) and server-side LLM mission planning (Gemini or deterministic fallback) with validation and bounded audit log (`GET /api/mission-audit`). |
| `src/` | React 19 + TypeScript + Vite + Three.js 3D digital twin cockpit (stays at repo root intentionally). |
| `src/simulation/engine.ts` | Frontend state adapter, WebSocket client, mock fallback when bridge is offline, and the **only** Z-up → Y-up coordinate transform. |
| `src/scene/ThreeCanvas.tsx` | Single-mount WebGL host (`ECO` / `AUTO` / `HIGH` quality tiers, `GLB` / `PROC` toggle, shadow throttling, `window.__HIVE_DEBUG_PERF`). |
| `src/scene/InstancedDroneLayer.ts` | 6-draw-call `THREE.InstancedMesh` drone swarm renderer (`HERO_GLB` ≤ 32 GLB drones, `INSTANCED` for ECO/PROC, `HYBRID` for > 32 GLB drones). |
| `src/scene/AssetPipeline.ts`, `public/assets/models/` | Optional 40-asset low-poly PBR GLB pipeline (manifest + procedural fallbacks so Blender is never required at runtime). |
| `blender/` | Offline Python scripts (`generate_glb_assets.py`, `export_hive_assets.py`) to regenerate and verify the 40 GLB assets. |
| `tests/` | Node unit/contract tests (`node --experimental-strip-types --test tests/*.test.mjs`) and C++ test target (`test_foundation.cpp`). |
| `scripts/verify_all.sh` | Single entry-point verification script (GLB verification, CMake Release + `ctest`, `npm run lint`, `npm test`, `npm run build`, asset parity diff). |

## Non-Negotiable Invariants

1. **C++ Engine Is Authoritative:** Browser interpolation, camera motion, and Three.js visuals are never written back as simulation state.
2. **Coordinate Boundary:** C++ `Vec3` is Z-up meters; Three.js is Y-up meters. The single conversion `(x, y, z) -> (x, z, y)` lives in `src/simulation/engine.ts`. Do not scatter axis swaps elsewhere.
3. **Versioned Control Boundary:** Every operator or LLM action goes through validated `control_command` payloads (Protocol v1) and produces an explicit `command_result` (`accepted` / `rejected`). Never bypass validation for destructive or high-impact commands (`blackout`, `packetLossPercent >= 50`).
4. **Honest Mode & Authority Labels:** Clearly distinguish `LIVE` / `MOCK` / `STALE` connection modes and `C++ AUTHORITATIVE` vs. `VISUAL ONLY — Three.js` telemetry. Never fabricate benchmark or runtime metrics.
5. **Secrets Stay Server-Side:** Provider API keys (`GEMINI_API_KEY`) live only in `server.ts` / `server/llmAdapter.ts` and `.env.local`. Never expose secrets in `src/` or Vite client bundles.
6. **Zero Runtime AI/Tooling Dependencies:** HIVE has zero runtime dependency on Stitch, AI Studio, Antigravity, or Blender. Optional GLB assets always have procedural fallbacks.
7. **Three.js Stability Rules:** Keep the main WebGL setup `useEffect` in `src/scene/ThreeCanvas.tsx` on an empty `[]` dependency array (use refs for callbacks/controls), avoid per-frame object allocations in `requestAnimationFrame`, and dispose geometries/materials/instanced meshes on teardown.

## Exact Build, Test, and Run Commands

### Full Verification Gate

```bash
bash scripts/verify_all.sh              # GLB + C++ Release/CTest + Web lint/test/build + asset diff
bash scripts/verify_all.sh --skip-cpp   # GLB + Web only
bash scripts/verify_all.sh --skip-web   # GLB + C++ only
```

### C++ Core, Bridge, and Benchmarks

```bash
# Standard Release configure & build
cmake -S . -B build_cmake -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build_cmake --parallel
ctest --test-dir build_cmake --output-on-failure

# Offline configure (when GoogleTest is already cached in build/_deps)
cmake -S . -B build_cmake -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DFETCHCONTENT_SOURCE_DIR_GOOGLETEST="$PWD/build/_deps/googletest-src"

# Run live bridge server (port 9002, 24 drones)
./build_cmake/bridge/hive_server 9002 24

# Run headless C++ benchmark (25..1000 drones)
./build_cmake/bridge/hive_bench

# Sanitizer builds (ASan / UBSan / TSan)
cmake -S . -B build_cmake_asan -G Ninja -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=asan && cmake --build build_cmake_asan --parallel && ctest --test-dir build_cmake_asan --output-on-failure
cmake -S . -B build_cmake_ubsan -G Ninja -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=ubsan && cmake --build build_cmake_ubsan --parallel && ctest --test-dir build_cmake_ubsan --output-on-failure
```

### Web Client, Node Tests, and GLB Pipeline

```bash
npm install
npm run lint
npm test
npm run build
npm run dev

# Verify GLB manifest, budgets, and binary headers (40 assets)
python3 -B blender/scripts/generate_glb_assets.py --verify --json
diff -rq public/assets/models dist/assets/models
```

## Multi-Agent Disjoint-Ownership Checklist

When delegating work across parallel agents, assign strictly disjoint file sets and re-run a single verification gate after all edits land:

- [ ] **C++ Core Agent:** `core/**` only (no edits to `src/` or `bridge/` without explicit handoff).
- [ ] **Bridge / Protocol Agent:** `bridge/**` (keep `bridge/PROTOCOL.md` and `bridge/tests/test_protocol_contract.cpp` in sync).
- [ ] **3D / Scene Agent:** `src/scene/**`, `tests/instanced_drone.test.mjs`, `blender/**` (preserve `[]` WebGL deps and camera lock).
- [ ] **Frontend / LLM Agent:** `src/components/**`, `src/types/**`, `server/**`, `server.ts`, `tests/frontend_protocol.test.mjs`, `tests/llm_adapter.test.mjs`.
- [ ] **DevOps / Docs Agent:** `AGENTS.md`, `PERFORMANCE.md`, `README.md`, `scripts/**`, `.github/workflows/**`.
- [ ] **QA Reality Check:** After merging edits, run `bash scripts/verify_all.sh` and report exact pass/fail counts plus any untested live-browser paths.

## Documentation Index

- [README.md](README.md) — Project overview and quickstart.
- [PERFORMANCE.md](PERFORMANCE.md) — Hardware specs, `hive_bench` tables, ASan/UBSan status, and WebGL baseline.
- [bridge/PROTOCOL.md](bridge/PROTOCOL.md) — WebSocket Protocol v1 schema and control commands.
- [blender/README.md](blender/README.md) — Offline GLB generation and artist-replacement guide.
- [blender/ASSET_LICENSES.md](blender/ASSET_LICENSES.md) — Provenance and licensing for all 40 GLB assets.
- `.github/workflows/ci.yml` — Automated CI checks for C++, GLB assets, web build, and Node tests.
