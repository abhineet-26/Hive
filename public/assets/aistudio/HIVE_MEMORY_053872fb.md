# HIVE — Project Memory / AI Context

> This document is the cold-start context for AI coding agents working on HIVE. **Architecture decision dated 2026-10-23:** HIVE's target client is a browser-based 3D simulator built with React + TypeScript + Three.js. Google Stitch is used for design, Google AI Studio for frontend prototyping, and Antigravity for repository integration and backend/C++/LLM engineering. The C++ core stays authoritative. The existing `unity/` directory is legacy/reference during migration, not the target client.

## 1. What HIVE Is

HIVE is a decentralized multi-drone swarm simulation, LLM-assisted mission-control system, and live 3D digital twin.

It combines:

- authoritative C++ swarm simulation
- peer-to-peer UDP multicast communication through a MessageBus abstraction
- browser-based React/TypeScript UI and Three.js 3D visualization
- bidirectional WebSocket snapshots/control and HTTP API endpoints
- server-side LLM tool-calling/structured command adapter
- fault injection, metrics, events, and replay
- optional Blender-authored GLB/glTF assets

## 2. The Most Important Concept

**HIVE is a simulation platform, not a game and not just an AI chat interface.**

C++ decides what the simulated swarm actually does. The browser renders and controls the simulation through an explicit command API. The LLM interprets high-level operator intent and may propose only approved structured commands; the command boundary and C++ core validate them. The LLM does not compute per-tick drone behavior or replace decentralized coordination.

Blender creates optional assets. Google Stitch and Google AI Studio are development tools, not runtime dependencies. Antigravity is used to integrate and test the source code.

## 3. Technology Baseline

### Runtime target

```text
C++20/23
CMake
Crow HTTP/WebSocket bridge (existing baseline; inspect before changing)
nlohmann/json (where already used)
UDP multicast via MessageBus
React + TypeScript
Vite (target web build/development tool)
Three.js (browser 3D rendering)
WebSocket + HTTP APIs
server-side LLM provider adapter with structured tools
GoogleTest (C++ tests)
Vitest / React Testing Library (frontend tests, target)
Git
```

### Design/build workflow

```text
Google Stitch    → visual design and interaction states
Google AI Studio → frontend prototype using mock data
Antigravity      → repository inspection, backend/C++/LLM integration, tests
Blender          → optional optimized GLB/glTF assets
```

These development tools must not be required to run HIVE. Do not put LLM secrets in browser code. Do not add optional libraries solely because an AI tool generated them.

## 4. Conceptual Data Flow

```text
Operator instruction / manual UI control
             ↓
React/TypeScript browser client
             ├── manual control → bridge command endpoint
             └── natural-language request → server-side LLM adapter
                                             ↓ finite tool registry
                                      validated command boundary
                                             ↓
                                          SimEngine
                                             ↓
                                         DroneAgents
                                             ↕
                                    UDP multicast / MessageBus
                                             ↓
                    snapshot + metrics + events + command results
                                             ↓
                                  Crow bridge / WebSocket
                                             ↓
                                    browser state store
                                             ↓
                                  Three.js scene + UI panels
```

A browser disconnect must not stop the C++ simulation. A model-provider failure must not disable manual controls.

## 5. Browser Visual Data Flow

```text
C++ authoritative snapshot
  ↓
WebSocket client / schema validation
  ↓
normalized SimStateStore
  ├── telemetry, metrics, event/log panels
  └── Three.js scene state
       ├── drone instances
       ├── environment/obstacles
       ├── leader/fault indicators
       ├── trails and optional overlays
       └── camera controller
```

Visual interpolation is allowed. The frontend must never write its interpolated transform back to the authoritative simulation.

## 6. Drone Mental Model

```text
peer input
→ observations
→ coordination
→ avoidance
→ motion integration
→ peer output
```

The normal coordination path is decentralized through MessageBus/network traffic, not direct calls to another agent and not LLM decisions on each tick.

## 7. Coordination Mental Model

Leader election baseline:

```text
eligible drones
→ lowest ID wins
→ leader publishes state
→ followers maintain formation
```

On leader loss:

```text
timeout
→ election
→ new leader
→ formation recovery
```

The browser displays reported leader state; it must not invent or independently elect the leader.

## 8. Avoidance Mental Model

```text
target attraction
+ neighbor separation
+ obstacle repulsion
= desired steering

steering → acceleration → velocity → position
```

This logic belongs in C++, not React components, Three.js, or the LLM prompt.

## 9. Important Baseline Numbers

```text
world: 1000 × 1000 m
max velocity: 25 m/s
max acceleration: 12 m/s²
neighbor/separation radius: 60 m
leader timeout: approximately 1 s
initial snapshot target: approximately 20 Hz
```

These are design defaults, not guarantees of current performance. Verify code/configuration before depending on them.

## 10. Implementation Roadmap Summary

1. Preserve and validate the C++ simulation foundation.
2. Align/define the shared snapshot, command, result, and error schemas.
3. Design the client in Stitch and build a mock-data prototype in AI Studio.
4. Integrate the frontend source in `hive/web/` and render real snapshots in Three.js.
5. Connect safe manual commands and reliable start/pause/stop/scenario workflows.
6. Add the server-side LLM adapter with finite tools, strict validation, confirmation policy, and grounded responses.
7. Complete metrics, event export, replay, fault injection, and environment scenarios.
8. Profile the simulation and browser renderer at increasing swarm sizes.
9. Add optimized optional Blender assets and final visual polish.

## 11. Premium Visual Identity

HIVE should feel like:

```text
professional aerospace simulator
+ research visualization platform
+ AI-assisted mission-control console
```

Avoid cartoon styling, excessive neon, faux holograms everywhere, unrealistic proportions, and unsupported metrics. Prefer restrained colors, clear status semantics, low-poly realism, good lighting, readable typography, and meaningful overlays.

## 12. Agent Instructions

When an AI coding agent starts work:

1. Read `HIVE_PRD.md`.
2. Read `HIVE_ARCHITECTURE.md`.
3. Read `HIVE_RULES.md`.
4. Read this file.
5. Read `HIVE_DESIGN.md`.
6. Read `HIVE_PHASES.md`.
7. Read `HIVE_AGENT_EXECUTION_PLAN.md` for exact task scope, dependencies, files, tests, and exit criteria.
8. Inspect the current repository before deciding what exists.
9. Do not assume planned web, LLM, UDP, or bridge features are implemented just because they are documented.
10. Make the smallest correct change and run relevant tests.
11. If a task materially implements or reshapes a planned capability, append a dated one-line entry to §14 before finishing.
12. Treat model-generated code and LLM output as untrusted until reviewed/validated.

## 13. What Not to Forget

- C++ is authoritative.
- Browser client = React/TypeScript + Three.js; one app holds 3D visualization and controls.
- LLM is a high-level command proposer/explainer, not a per-tick controller.
- LLM credentials stay server-side; tools are allow-listed and schema-validated.
- UDP multicast is the target drone peer-communication model.
- No central drone coordinator.
- No direct drone-to-drone method calls for normal coordination.
- Threads must be joined; shared state must be synchronized.
- Determinism matters; record accepted command inputs for reproducible scenarios.
- Performance must be measured in both C++ and browser rendering.
- Fault injection and replay are first-class features.
- Stitch/AI Studio/Antigravity are development workflow tools, not runtime components.
- Blender is optional and browser-loadable assets should prefer GLB/glTF.
- `unity/` is legacy/reference during migration; do not extend or delete it without explicit scope/approval.
- There is no requirement to introduce a separate Node backend unless the chosen LLM SDK or security boundary justifies it; inspect the existing Crow bridge first.

## 14. Build Log (living status)

Append one dated line whenever work implements, completes, or materially re-plans a task from `HIVE_AGENT_EXECUTION_PLAN.md`. This log records repository reality, not aspirations.

Format: `YYYY-MM-DD — TASK-ID(s) / decision — one-line status`

Historical entries:

- 2026-09-20 — (planning) — Engine decision changed from Godot to Unity; docs were regenerated around Unity.
- 2026-09-20 — (planning) — React/Vite dashboard was dropped in the prior architecture revision; WebSocket bridge was made bidirectional.
- 2026-10-23 — (architecture decision) — Target client changed to browser React/TypeScript + Three.js; Stitch is for design, AI Studio for frontend prototype, and Antigravity for repository/backend/LLM integration. Documentation migration recorded; this entry does not claim the web client or LLM path has been implemented or tested.

## 15. Current Status / Next Up

The supplied repository contains C++ simulation modules and tests, a Crow/WebSocket bridge foundation, and some Unity-era client scripts. Inspection previously identified integration gaps between threaded runner/network abstractions and the actual SimEngine path, plus a mismatch between documented and implemented WebSocket route names. These must be rechecked against the current working tree before implementation.

The web client and server-side LLM integration are target architecture items, not features to assume are already present. First task: inspect the current bridge routes and command pathway, define a shared versioned protocol contract, scaffold `web/`, and then integrate the Stitch/AI Studio frontend as a mock-data prototype before wiring live snapshots and controls.
