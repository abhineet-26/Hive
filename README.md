# HIVE — Autonomous Multi-Drone Swarm Simulation

HIVE is a decentralized multi-drone swarm simulation, LLM-assisted mission-control platform, and browser-based 3D digital twin.

- **Authoritative C++20 Simulation Core** (`core/`): `SimEngine`, `DroneAgent`, `Coordinator`, `Avoider`, `Motion`, `Environment`, `SpatialPartition`, `MessageBus` (`InProcessMessageBus`, `UdpMessageBus`), `SensorSuite`, `FaultInjector`, `Metrics`, and `Replay`.
- **C++ Crow Bridge** (`bridge/`): Versioned JSON WebSocket boundary (`ws://localhost:9002/ws`) + HTTP health endpoint (`http://localhost:9002/health`). See [bridge/PROTOCOL.md](bridge/PROTOCOL.md).
- **Browser 3D Client & LLM Console** (`src/`, `server.ts`): React 19 + TypeScript + Vite + Three.js cockpit running at repo root. Connects live to `hive_server` when available and clearly displays `MOCK` / `STALE` / `LIVE` mode.

## Repository Layout Decision

The React/Vite frontend intentionally remains at the repository root (`src/`, `index.html`, `package.json`, `vite.config.ts`, `server.ts`) rather than moving under `web/` in order to preserve git history and avoid unnecessary churn across tooling configs. AI Studio prototype artifacts (`public/assets/aistudio/`, `tmp/`, `metadata.json`, boilerplate `README.md`) have been removed.

## Building & Running the C++ Engine

### Using CMake (standard)

```bash
cmake -S . -B build -G Ninja
cmake --build build
ctest --test-dir build --output-on-failure
```

Sanitizer builds:

```bash
cmake -S . -B build_asan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=asan && cmake --build build_asan && ctest --test-dir build_asan --output-on-failure
cmake -S . -B build_tsan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=tsan && cmake --build build_tsan && ctest --test-dir build_tsan --output-on-failure
cmake -S . -B build_ubsan -DHIVE_SANITIZE=ON -DHIVE_SANITIZE_TYPE=ubsan && cmake --build build_ubsan && ctest --test-dir build_ubsan --output-on-failure
```

### Run the Live Bridge Server

```bash
./build/bridge/hive_server 9002 24
```

- WebSocket endpoint: `ws://localhost:9002/ws`
- Health check: `http://localhost:9002/health`

## Running the Browser Client

```bash
npm install
npm run dev
```

- Optional: set `GEMINI_API_KEY` in `.env.local` for live Gemini mission-planning proposals via `server.ts` (otherwise deterministic fallback parsing is used).
- Optional: set `VITE_HIVE_WS_URL` (defaults to `ws://localhost:9002/ws`) to point the browser at a different bridge host/port.

The frontend automatically connects to `ws://localhost:9002/ws`. If the C++ bridge is offline, the UI stays usable in visibly labeled **`MOCK`** mode and promotes to **`LIVE`** as soon as the first valid protocol v1 snapshot arrives.

## Architecture Invariants

- The C++ simulation engine is authoritative; browser interpolation is never written back as simulation state.
- All operator/LLM actions go through the versioned, validated `control_command` boundary and receive an explicit `command_result` (`accepted` / `rejected`).
- Provider API keys stay server-side in `server.ts` and are never exposed in frontend bundles.
