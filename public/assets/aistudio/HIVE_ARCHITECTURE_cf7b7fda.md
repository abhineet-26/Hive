# HIVE — System Architecture

> **Architecture decision — 2026-10-23:** HIVE's target operator client is a browser-based 3D simulator built with React, TypeScript, and Three.js. Google Stitch is used for visual design, Google AI Studio for frontend prototyping, and Antigravity for repository integration and engineering. The C++ simulation remains authoritative. Unity is no longer the target runtime; existing `unity/` files are legacy/reference material and must not be extended as the primary client during this migration.

## 1. Architectural Decision

HIVE is a decentralized multi-drone simulation with a browser-based 3D digital twin and an LLM-assisted mission-control interface.

The target system has three main software boundaries:

1. **Web client** — React + TypeScript UI, Three.js 3D scene, telemetry, scenario controls, and natural-language command console.
2. **Bridge/backend** — the C++ Crow service and WebSocket/API boundary, plus a server-side LLM adapter where needed. It validates and routes requests and publishes snapshots. LLM credentials never live in browser code.
3. **C++ simulation core** — the sole authority for drone state transitions, environment effects, coordination, faults, metrics, and replay.

Blender remains an optional asset-production tool. Exported glTF/GLB assets may be consumed by Three.js, but Blender is not a required runtime and the initial experience must work with procedural/low-poly placeholder assets.

```text
                 Operator / Natural-language task
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│ Browser client: React + TypeScript + Three.js               │
│  3D scene · telemetry · mission console · charts · replay   │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTPS API + WebSocket
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Bridge / Backend                                            │
│ Crow HTTP/WebSocket · schema validation · command routing   │
│ server-side LLM adapter · audit/error responses             │
└──────────────────────────────┬──────────────────────────────┘
                               │ explicit validated commands
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ C++ Simulation Core                                         │
│ SimEngine · DroneAgents · Environment · MessageBus          │
│ Metrics · FaultInjector · ReplaySystem · ScenarioManager    │
└──────────────────────────────┬──────────────────────────────┘
                               │
                     UDP multicast peer bus
                               │
                        DroneAgent peers

       Blender (optional) ──► glTF/GLB assets ──► Three.js
```

The diagram describes the intended architecture, not a claim that every connection is already implemented. Existing repository code must be inspected before each integration change.

## 2. Core Invariants

- The C++ core owns simulation truth. The browser may render and interpolate state but never decides authoritative drone movement or directly mutates simulation state.
- Drone coordination remains decentralized. There is no central LLM, web server, or UI component deciding each drone's normal coordination behavior.
- Drones communicate through the MessageBus/network abstraction; UDP multicast is the intended networked peer transport.
- All operator actions and LLM-proposed actions become explicit, versioned commands and are validated by the backend and again by the C++ command boundary.
- The LLM may choose from approved tools; it cannot execute arbitrary code, issue raw memory/object mutations, or bypass C++ invariants.
- State snapshots and control commands are distinct message types, even if they share a WebSocket connection.
- Headless simulation must continue to function if the web client disconnects.
- Visual effects and asset availability must never be required for simulation correctness.

## 3. Technology Baseline

### Web client

- React + TypeScript
- Vite as the development/build tool unless repository constraints justify an alternative
- Three.js for 3D rendering; React Three Fiber may be considered only if its value is demonstrated and documented
- WebSocket for real-time snapshots and command responses
- A small charting library only when useful for real metrics
- Vitest and React Testing Library for frontend unit/component tests; browser automation can be added for critical end-to-end paths

### Backend / bridge

- Existing C++20/23 core and CMake build
- Existing Crow-based HTTP/WebSocket bridge where practical
- `nlohmann/json` for JSON payloads where already used
- Server-side LLM provider adapter behind an internal interface; provider SDK choice is implementation-specific
- No API key or provider secret in JavaScript bundles, checked-in `.env` files, or browser storage

### Simulation and assets

- C++20/23, CMake, GoogleTest
- UDP multicast for drone-to-drone messages
- JSON snapshots and commands for the MVP
- Blender optional; glTF/GLB is the preferred browser asset format

Do not add dependencies simply because they are available. Antigravity should inspect current dependencies and write a short justification before adding a new library or runtime.

## 4. Layer 1 — Browser Presentation and Control

The browser is the only target operator-facing client. It combines the 3D visualization and all controls in one responsive application; a separate React dashboard is not paired with another renderer because Three.js is itself the chosen browser 3D runtime.

Responsibilities:

- Render authoritative drone transforms and visual states.
- Display terrain, obstacles, mission zones, trails, leaders, faults, coverage, and optional communication/velocity overlays.
- Present live telemetry, metrics, events, logs, scenario controls, fault injection, and replay controls.
- Let an operator submit plain-language requests to the LLM control adapter.
- Show command validation, execution status, and error responses clearly.
- Reconnect to the bridge and request a fresh full snapshot after disconnect.

Recommended front-end module boundaries:

```text
web/src/
├── app/                 # app shell, routes/view composition
├── components/          # reusable UI controls and panels
├── features/
│   ├── missions/        # scenario selection and mission controls
│   ├── swarm/           # swarm list, selected-drone detail
│   ├── telemetry/       # charts, metrics, event/log views
│   ├── faults/          # guarded fault-injection controls
│   ├── replay/          # recording, timeline, seek/playback controls
│   └── llm-control/     # prompt composer, proposed actions, explanations
├── scene/
│   ├── WorldScene.tsx   # Three.js scene composition
│   ├── DroneLayer.tsx   # pooled/instanced drone rendering
│   ├── EnvironmentLayer.tsx
│   ├── CameraController.tsx
│   └── overlays/        # trails, vectors, coverage, links
├── store/               # normalized snapshot state and selectors
├── transport/            # WebSocket client, HTTP API, schemas
├── types/                # versioned protocol types
└── styles/               # design tokens and global styles
```

This is a target organization, not a requirement to create every directory before its first consumer exists. Keep the initial frontend small and split files only where the boundary is useful.

### State handling

- Treat incoming snapshots as authoritative server state.
- Keep transient UI state (selected drone, open panel, camera mode, form drafts) separate from simulation state.
- Interpolation is permitted for smooth rendering, but it must not alter stored authoritative state or be sent back as a drone transform.
- Do not create one DOM element per drone. Use Three.js instancing or merged/pooled render structures after profiling.
- If the WebSocket becomes unavailable, indicate stale/offline state rather than pretending the simulation is live.

## 5. Layer 2 — Bridge, API and LLM Adapter

The bridge is the trust boundary between an untrusted browser/LLM proposal and the simulation. It owns connection management, schema validation, command routing, JSON serialization, and command/event audit records.

### Network responsibilities

- WebSocket publishes state snapshots and returns command acknowledgements/errors.
- HTTP endpoints may provide health, configuration, scenario catalog, and LLM command requests where a request/response workflow is more appropriate.
- Bridge handlers must not hold simulation locks while writing to sockets or waiting on an LLM provider.
- A disconnected client must not stop the simulation.
- Reject malformed, unknown-version, unauthorized, out-of-range, or stale commands with an explicit error response.

### LLM adapter

The LLM is a high-level operator assistant, not a simulation engine. The browser sends natural-language intent to a server-side adapter. That adapter:

1. Passes only the necessary prompt/context to the configured model provider.
2. Requests structured output from a finite, documented tool set.
3. Parses and validates the proposed tool call against application schemas.
4. Applies risk limits and confirmation policy.
5. Submits the approved command through the same public command boundary used by manual UI controls.
6. Returns the proposed action, execution result, and a concise explanation to the browser.

For high-impact actions (for example, killing the leader, mass failure injection, resetting a run, or changing a large swarm size), require explicit confirmation unless the configured scenario policy clearly permits automation. Never expose provider API keys to the browser.

The first implementation should prefer a provider-neutral `LLMProvider` interface and one configured provider. Multi-provider routing is a later enhancement, not an MVP dependency.

## 6. Layer 3 — C++ Simulation Engine

The C++ simulation remains authoritative and owns:

- `SimEngine` and the lifecycle of all `DroneAgent` instances
- fixed-timestep advancement and deterministic seed handling
- `Environment`, world bounds, obstacles, weather/wind fields, and scenario state
- `Coordinator`, `Avoider`, and `Motion`
- `MessageBus` and the drone-to-drone transport abstraction
- metrics, event recording, replay, and fault injection
- validation and application of explicit external control commands

Do not move simulation algorithms into React, Three.js components, browser workers, or LLM prompts. A browser worker may help presentation-side work, but it is never authoritative.

## 7. Per-Drone Agent and Coordination

Baseline per-drone processing remains:

```text
receive peer messages
    → update observations
    → coordinate / elect leader
    → avoid neighbors and obstacles
    → integrate motion
    → publish peer messages
```

The intended baseline is one OS thread per `DroneAgent`, with join-on-shutdown and synchronized shared state. The current implementation must be inspected before assuming all threaded and UDP behavior is integrated. A future worker-pool architecture may be justified by measurements but requires a documented design decision and deterministic regression tests.

Leader election baseline:

- Lowest eligible drone ID wins.
- A leader timeout of approximately one second triggers reelection.
- Followers use the last-known leader position plus a formation offset.
- Temporary peer-message loss is handled without requiring the web application to coordinate drones.

Avoidance combines target seeking, neighbor separation, and obstacle repulsion, subject to the rules and limits in `HIVE_RULES.md`.

## 8. Environment, Metrics, Faults and Replay

`Environment` is shared simulation state and requires synchronization. It contains the world bounds, obstacles, spatial/coverage grid, scenario objects, and configured environmental conditions. Simulation-affecting weather, wind, sensor effects, and faults are computed in C++; the browser only requests changes and visualizes their effects.

Metrics must be produced by the C++ core independently of an attached client. At minimum, track collision count, message count, dropped packets, leader changes, active drones, average battery, coverage, tick duration, and recovery time where defined. Do not display a metric as measured unless it is backed by engine data; label unavailable values clearly.

Replay must distinguish playback of recorded snapshots from deterministic re-simulation. Reproduction claims require stable seeds, fixed timestep, ordered inputs, controlled fault injection, and tests. Export schemas should be versioned.

## 9. Bridge Protocol

### Canonical target endpoint

The architecture target is `ws://localhost:9002/ws` for local WebSocket communication, with HTTP endpoints on the same local bridge service where practical. The repository currently contains route naming that may differ; integration work must inspect and reconcile the actual Crow route and client URL rather than assume it already matches this target.

### Message families

Every message must include a protocol version and a distinct message type. Names below are examples of the target contract; final field names must be defined in a shared schema and kept in sync between C++ and TypeScript.

Snapshot envelope:

```json
{
  "version": 1,
  "type": "snapshot",
  "simulationTick": 1200,
  "simulationTimeSeconds": 60.0,
  "status": "running",
  "drones": [],
  "environment": {},
  "metrics": {},
  "events": []
}
```

Control envelope:

```json
{
  "version": 1,
  "type": "control_command",
  "requestId": "client-generated-id",
  "command": "spawn_drones",
  "payload": {"count": 10}
}
```

Acknowledgement/error envelope:

```json
{
  "version": 1,
  "type": "command_result",
  "requestId": "matching-request-id",
  "status": "accepted",
  "error": null
}
```

These examples illustrate separation of message kinds; they are not permission to guess implementation schemas. Define canonical C++/TypeScript types, validate at both boundaries, and add contract tests before wiring the complete UI.

## 10. Rendering and Scale

The browser renderer is designed for a range of machines. Start with a performant, readable low-poly scene rather than photorealistic assets.

- Use `InstancedMesh` or equivalent instancing for repeated drone geometry where appropriate.
- Pool and reuse trails, markers, and overlay resources.
- Avoid per-drone React component churn on every snapshot; keep rendering state updates batched and separate from high-frequency scene updates.
- Make expensive overlays optional: neighbor links, labels, vectors, sensor cones, and per-drone trails.
- Use level-of-detail, capped trail history, batched terrain geometry, compressed glTF assets, and restrained shadows.
- Profile CPU, GPU, draw calls, memory, snapshot size, update rate, and FPS at increasing swarm sizes. Never claim a scale target without measurements.
- The initial scene must be usable without Blender or downloaded assets; procedural geometry is the fallback.

A target baseline of roughly 20 snapshots/second (50 ms) can be used for initial integration, but the real rate should be tunable and measured.

## 11. Blender Asset Pipeline (Optional)

Blender may be used to create high-quality drone models, terrain props, vehicles, vegetation, and industrial/disaster assets. It is not required to run the simulator.

- Prefer GLB/glTF for the browser client.
- Confirm real-world dimensions and consistent orientation.
- Optimize mesh/material/texture complexity and include levels of detail where needed.
- Use neutral fallback materials if assets fail to load.
- Keep asset files and licences documented; do not embed unverified third-party assets.

Blender is an authoring tool, not part of the runtime critical path.

## 12. Repository Architecture

Target structure:

```text
hive/
├── core/                  # authoritative C++ simulation
├── bridge/                # Crow API/WebSocket and command boundary
│   └── llm/               # server-side LLM adapter (target)
├── web/                   # React + TypeScript + Three.js client (target)
│   ├── public/
│   └── src/
├── blender/               # optional source assets and export scripts
├── scenarios/             # scenario/configuration files
├── tests/                 # C++ and integration tests
├── tools/                 # developer scripts and profiling tools
├── docs/                  # all seven HIVE documents and supporting notes
├── unity/                 # legacy/reference only during migration; not target runtime
├── CMakeLists.txt
├── CONTRIBUTING.md
└── README.md
```

Keep the existing `unity/` directory until the browser client passes the acceptance criteria and the owner explicitly approves cleanup. Do not extend Unity as the primary client, and do not delete legacy files as part of a documentation-only migration.

## 13. Architecture Boundaries

Allowed:

```text
Browser → documented bridge API/WebSocket
Browser → server-side LLM endpoint (natural-language request only)
LLM adapter → finite tool registry → validated command boundary
Bridge → SimEngine public command interface
SimEngine → snapshot/event/metrics data → bridge → browser
DroneAgent ↔ MessageBus ↔ DroneAgent
Blender → GLB/glTF assets → Three.js
```

Prohibited:

```text
Browser/Three.js → direct mutation of authoritative DroneState
LLM → arbitrary C++ execution or unrestricted shell access
LLM → direct writes to simulation memory
One DroneAgent → direct internal method calls on another for normal coordination
UI/LLM → bypassing command validation or audit logging
Web client → provider API key embedded in bundled JavaScript
```

## 14. Migration Strategy

1. Preserve and test the C++ core before changing it for frontend convenience.
2. Define the shared protocol schema and command-result semantics.
3. Generate a visual design in Stitch and use Google AI Studio to prototype the React/TypeScript/Three.js client with mock data.
4. Copy the frontend into `hive/web/`; remove mock adapters only as real integrations are verified.
5. Make snapshot streaming and manual control work before adding LLM requests.
6. Add the server-side LLM adapter using the same validated command registry.
7. Keep Unity files untouched until the browser client is accepted; then decide separately whether they should be archived or removed.

A generated prototype is not considered integrated until it builds from inside the repository, uses the shared protocol types, handles disconnection/error states, and has tests for its critical control paths.
