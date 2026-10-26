# HIVE — Development Phases

> **Roadmap revision — 2026-10-23:** The primary client is now a browser-based React/TypeScript + Three.js 3D simulator. Google Stitch handles visual design, Google AI Studio is used for frontend prototyping, and Antigravity integrates the code with the C++ engine and LLM backend. Unity is no longer the target runtime; legacy files remain until migration acceptance. Phase numbers below describe product delivery order; `TASK-*` IDs in the execution plan are explicit engineering tasks and may not map one-to-one to phase numbers.

## Phase 0 — Foundation

### Goal

Create the repository, development contract, build pipeline, and test baseline.

### Deliverables

- Git repository and documented directory structure
- CMake project and GoogleTest baseline
- contribution/coding standards and CI
- documentation files and build scripts
- clean clone → build → test path

### Exit criteria

A clean machine can configure, build, run tests, and execute the test binary without relying on checked-in build artifacts.

---

## Phase 1 — Deterministic C++ Simulation

### Goal

Build the authoritative swarm engine without any graphics or network dependency.

### Implement

- `Vec3`, `DroneState`, `DroneAgent`, `SimEngine`, `Environment`
- coordinator, avoidance, and motion integration
- fixed timestep and deterministic seed
- world bounds and basic obstacles

### Test

Movement, bounds, leader election/re-election, formation, avoidance, collision detection, start/stop lifecycle, and deterministic scenarios.

### Exit criteria

A 100-drone baseline simulation runs continuously with stable, tested behavior; the measured performance is documented.

---

## Phase 2 — Peer Communication

### Goal

Replace implicit state exchange with explicit drone-to-drone communication.

### Implement

- MessageBus abstraction and in-process test implementation
- UDP multicast transport
- beacon/control message schema, sequence numbers, stale-message rejection
- packet drop, duplication, and latency injection hooks

### Exit criteria

The actual running DroneAgents coordinate through the bus rather than relying on direct inter-agent calls. Integration tests prove the path is connected.

---

## Phase 3 — Metrics & Observability

### Implement

- collision count, message count, dropped packets, leader changes
- recovery time, coverage, battery, tick duration, active drone count
- event log and versioned JSON export

### Exit criteria

Important behaviors can be measured independently of whether a web client is connected. Undefined metrics are explicitly identified rather than fabricated.

---

## Phase 4 — Replay System

### Implement

- recording and loading run data
- playback, pause, seek, fast-forward, and event markers
- deterministic seed/input capture where reproducible re-simulation is supported

### Exit criteria

A recording can be inspected. The UI and docs distinguish recorded snapshot playback from deterministic re-simulation.

---

## Phase 5 — Browser 3D Simulator Shell

### Goal

Create a usable browser client with a working 3D view and minimum operator controls before adding model-driven actions.

### Workflow

1. Use Google Stitch to settle the visual hierarchy, tokens, and key interaction states.
2. Use Google AI Studio to prototype React/TypeScript/Three.js with mock snapshots.
3. Move the source into `hive/web/` and make it build locally.
4. Replace mock snapshot input with the actual bridge WebSocket.

### Implement

- React + TypeScript web app and repeatable build instructions
- Three.js world scene using procedural/low-poly geometry
- live drone transforms, leader/fault markers, basic terrain/obstacles, camera controls
- normalized snapshot store and connection/reconnect status
- responsive mission console shell and telemetry panels
- start/pause/resume/stop, scenario selection, and spawn-N controls where matching engine commands exist
- protocol types and contract tests shared/kept in sync with C++

### Exit criteria

The browser app renders state from a running C++ simulation, clearly shows connection loss/stale state, and can issue at least the supported basic controls through a validated bridge command path. Mock mode remains available for frontend development but is visibly identified as mock mode.

---

## Phase 6 — LLM Mission Control

### Goal

Allow an operator to describe high-level tasks in natural language while keeping execution validated and auditable.

### Implement

- server-side LLM provider adapter and secret management
- finite tool registry with schemas, bounds, timeouts, and allow-list
- natural-language request endpoint and structured proposed-action response
- read-only tools for simulation status and metrics
- command tools for existing validated capabilities (for example scenario selection and spawn/start/pause/resume/stop)
- confirmation flow for high-impact actions
- request IDs, audit events, error/result handling, and a safe fallback when the provider is unavailable
- fake-provider tests that do not require real API keys

### Exit criteria

At least one LLM-generated structured command executes against the real C++ engine through the same validated command boundary as a manual control. A rejected or risky command is handled correctly, and provider credentials never reach the browser.

---

## Phase 7 — Blender Asset Pipeline (Optional Enhancement)

### Goal

Replace selected placeholders with optimized custom assets without making Blender a runtime requirement.

### Implement

- optional hero drone and alternate drone types
- buildings, terrain props, vehicles, vegetation, and scenario props as needed
- GLB/glTF export workflow and asset licence/source notes
- scale/orientation checks, optimization, and fallback geometry

### Exit criteria

Assets load in the browser with correct scale and orientation, and the app still starts if optional asset loading fails. This phase must not block the procedural MVP.

---

## Phase 8 — Realistic Environments and Weather

### Implement

- urban, industrial, rural/open-terrain, search-and-rescue, and disaster scenarios as supported by the roadmap
- obstacles and mission/coverage zones
- simulation-affecting weather, wind, fog/sensor effects, and day/night state
- C++ computes the simulation consequences; Three.js displays the provided state

### Exit criteria

Selecting a scenario updates the actual C++ environment and changes both simulation behavior and browser visualization.

---

## Phase 9 — Sensor & Perception Model

### Implement

- GPS, IMU, compass, barometer, proximity, approximate LiDAR/camera sensing
- configurable sensor noise and sensor availability/failure states

### Rule

Agents should increasingly base decisions on imperfect observations rather than perfect global truth.

### Exit criteria

Sensor degradation changes behavior in measurable and repeatable tests.

---

## Phase 10 — Fault Injection & Resilience

### Implement

- drone and leader failure, motor failure, battery degradation
- packet loss/delay/duplication, network blackout
- GPS and sensor failures
- guarded UI controls and LLM tool calls for supported faults

### Measure

Recovery time, formation stability, coverage loss, leader changes, collision changes, battery impact, and command outcomes.

### Exit criteria

Fault scenarios are reproducible and measurable, and high-impact actions follow confirmation policy.

---

## Phase 11 — Browser Console: Full Feature Wiring

### Goal

Finish the complete operator console after the C++ features are available.

### Implement

- overview, swarm, and selected-drone panels
- environment, network, faults, LLM mission control, replay, metrics, and logs/events
- command-result history and error/connection handling
- data exports and clear labels for unavailable metrics
- responsive layout, keyboard/accessibility behavior, and consistent design tokens

### Exit criteria

A user can monitor and control the supported running HIVE session in the browser, including LLM-assisted requests, faults, and replay, without relying on a separate dashboard or Unity runtime.

---

## Phase 12 — Performance Engineering

### Test scale

25, 50, 100, 250, 500, and 1000 drones where practical.

### Measure

CPU, GPU, RAM, simulation tick duration, message throughput/drop rate, browser FPS, draw calls, snapshot size, state update cost, scene resource count, memory growth, and LLM request latency separately.

### Optimize only after measurement

- spatial partitioning and neighbor search
- agent scheduling/worker pool if justified
- object/geometry pooling and Three.js instancing
- LOD, batched overlays, and capped trail history
- reduced snapshot payloads and tuned snapshot rate
- lock contention and serialization costs

### Exit criteria

Performance bottlenecks and tested operating limits are measured and documented. Do not promise 1000-drone smooth rendering without evidence.

---

## Phase 13 — AI-Assisted Development Workflow

### Goal

Make HIVE easier for coding agents and contributors to maintain without making AI coding tools part of the runtime.

### Implement

- task-scoped agent assignments based on `HIVE_AGENT_EXECUTION_PLAN.md`
- clear repository instructions and build/test scripts
- architecture/protocol guardrails in CI where practical
- reproducible frontend/backend setup and fake-provider tests

### Exit criteria

A fresh agent can read the docs, select a bounded task, understand which files it may touch, and verify its change with tests. Stitch, AI Studio, and Antigravity are not runtime dependencies.

---

## Phase 14 — Showcase / Research Release

### Add

- complete demonstration scenario and scripted command sequence
- exportable metrics/events and replay artifact
- comparison of baseline vs faulted behavior backed by measured data
- installation and run instructions
- screenshots/video captured from the actual integrated app
- limitations, performance results, and known gaps

### Demonstration sequence

1. Launch the C++ engine and browser client.
2. Start a scenario and spawn a swarm.
3. Use natural language to request a supported action and inspect the proposed command.
4. Observe the simulation and real telemetry.
5. Inject a controlled fault with confirmation.
6. Observe recovery and review measured metrics/events.
7. Record and replay the run.

### Exit criteria

The demonstration is repeatable on a documented machine, works without AI Studio/Stitch being open, reports real rather than invented metrics, and clearly identifies unsupported behavior.

---

# Recommended Milestone Strategy

## M0 — It Runs

Clean build, C++ tests, headless simulation.

## M1 — It Communicates

Real peer bus and validated snapshot/command contract.

## M2 — It Has a 3D Browser Twin

Browser draws real engine state and basic manual controls work.

## M3 — It Understands Mission Intent

LLM produces schema-valid approved commands and receives grounded results.

## M4 — It Explains and Measures Itself

Metrics, events, fault outcomes, exports, and replay are usable.

## M5 — It Looks and Performs Well

Optional Blender assets, visual refinement, and tested scale targets.

## M6 — It Is Showcase Ready

Repeatable demonstration, setup documentation, test report, and known-limitations list.

## Priority Rule

**Correctness → deterministic behavior → real end-to-end integration → decentralized communication → observability → LLM safety → performance → visual realism → decorative polish.**
