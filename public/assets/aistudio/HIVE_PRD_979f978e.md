# HIVE — Product Requirements Document

> **Revision: 2026-10-23.** HIVE's target client is a browser-based 3D simulator built with React, TypeScript, and Three.js. Stitch is used for visual design, Google AI Studio for frontend prototyping, and Antigravity for backend integration and engineering. The C++ simulation remains authoritative. Unity is not the target client for this revision; existing Unity files are legacy/reference material until migration acceptance.

## 1. Product Identity

**Product:** HIVE  
**Expansion:** Decentralized Multi-Drone Swarm Simulation, LLM-Assisted Control & 3D Digital Twin  
**Primary goal:** Build a technically credible, interactive 3D simulation where decentralized swarm behavior can be observed, controlled through explicit commands or natural language, measured, fault-tested, and replayed.

HIVE is not a game. It is an experimentation and demonstration platform. C++ simulates swarm behavior; a browser-based Three.js scene visualizes the authoritative results; an LLM helps the operator translate mission intent into validated high-level commands. Blender may provide optional assets but is not required to run the simulator.

## 2. Product Vision

HIVE should allow an operator to:

- Spawn and manage drone swarms at configurable sizes.
- Observe decentralized coordination in a 3D environment.
- Inspect leader election, formation, obstacle avoidance, communication, coverage, and failures.
- Issue commands using buttons/forms or plain-language requests.
- Ask the LLM to configure a scenario, explain available controls, or summarize metrics derived from actual engine data.
- Inject controlled faults such as packet loss, delay, leader failure, GPS noise, and motor failure.
- Record and inspect simulation runs and replay recorded state.
- Compare swarm performance across scenarios and export telemetry, metrics, events, and recordings.
- Run the 3D client on a typical development PC without requiring the Unity editor or a high-end workstation for the initial low-poly renderer.

## 3. Core Product Principles

1. **C++ owns simulation authority.** The UI and LLM do not compute authoritative drone motion.
2. **The browser is the only target operator client.** The 3D scene and control console coexist in one React application.
3. **LLM control is constrained and auditable.** The model may propose only approved tools and structured arguments; backend and C++ validation remain mandatory.
4. **Drone coordination is decentralized.** The LLM and bridge do not become a central per-tick swarm coordinator.
5. **Every applied operator command is explicit, versioned, validated, and logged.** Rejections must be surfaced to the client.
6. **Important behaviors are observable and measurable.** Do not fabricate telemetry to make the UI look complete.
7. **Deterministic mode requires reproducible inputs and controlled timing.** Recorded-snapshot playback must not be mislabeled as deterministic re-simulation.
8. **Subsystems are independently testable.** C++, bridge, LLM adapter, frontend, and end-to-end paths need their own tests.
9. **AI coding tools may implement software, but architecture and invariants remain human-controlled.**
10. **Performance and correctness come before visual polish.**

## 4. Target Users

### Primary

- Software engineering students and teams developing advanced simulation systems.
- Researchers exploring swarm coordination and multi-agent systems.
- Developers demonstrating distributed systems, resilience, and fault recovery.
- Hackathon teams building a technically credible AI + simulation demonstration.

### Secondary

- Educators demonstrating decentralized algorithms.
- Robotics and simulation enthusiasts.
- Digital-twin developers.

## 5. Core User Stories

### Simulation

- As an operator, I can start, pause, resume, reset, and stop a simulation.
- I can spawn a requested number of drones and choose a scenario.
- I can control simulation speed where the engine supports it.
- I can inspect a drone's role, leader, position, velocity, battery, state, and available health/sensor fields.

### Natural-language control

- I can ask HIVE to configure a mission in plain language.
- I can preview the structured actions the LLM proposes before risky commands are executed.
- I can see which commands were accepted, rejected, or require confirmation.
- I can ask for an explanation of current metrics and recent events; answers must be grounded in the engine's actual data.
- I can continue using manual controls if the LLM provider is unavailable.

### Coordination and environment

- I can see the current leader and follower relationships where data is available.
- I can observe leader re-election and formation recovery after failures.
- I can select urban, industrial, rural, open-terrain, disaster, or search-and-rescue scenarios as those scenarios become implemented.
- I can configure obstacles and environmental conditions through validated controls.

### Fault injection

- I can kill a selected/random drone or the current leader where supported.
- I can inject packet loss, communication delay, GPS noise, sensor failure, motor failure, or battery degradation where supported.
- I can observe the resulting recovery behavior and metrics.
- Risky controls require explicit confirmation or a clearly configured test policy.

### Analytics and replay

- I can see collision count, message count, dropped packets, leader changes, average battery, active drone count, coverage, tick duration, and recovery time where implemented.
- I can export metrics and events in a documented format.
- I can record runs, load recordings, pause, seek, and inspect events.
- The UI distinguishes recorded-frame playback from deterministic re-simulation.

## 6. Functional Requirements

### FR-01 — Drone Simulation

Each `DroneAgent` shall maintain at minimum: ID, position, velocity, acceleration, orientation, role, leader ID, battery, trail, and behavioral state. Sensor and communication state may be added as extended state. The baseline implementation uses one OS thread per agent; threads must be joined on shutdown.

### FR-02 — Coordination

The coordinator shall support lowest-eligible-ID leader election, configurable/approximately one-second leader timeout, leader target selection, follower formation offsets, and last-known leader-position handling. Behavior must not depend on a central UI/LLM decision each tick.

### FR-03 — Avoidance and Motion

The avoidance model shall combine target seeking, neighbor separation, and obstacle repulsion. Baseline values are approximately 60 m neighbor/separation radius, 25 m/s maximum velocity, 12 m/s² maximum acceleration, and a 1000 × 1000 m world, unless explicitly changed and documented.

### FR-04 — Peer Communication

Agents shall use the `MessageBus` abstraction. The target network transport is UDP multicast, with versioned/tagged messages for beacons and control/state information, sequence numbers, stale-message rejection, and configurable packet-drop/latency testing. Direct agent-to-agent method calls are prohibited for normal coordination.

### FR-05 — Browser 3D Visualization

The React/Three.js application shall display available authoritative data for drones, orientation, trails, terrain, obstacles, environment, leader/follower roles, targets/vectors, communication, coverage, fault indicators, and battery. Missing data must be represented honestly rather than fabricated.

### FR-06 — Operator Console

The browser application shall provide a responsive console integrated with the 3D viewport. Required feature groups are mission/scenario controls, swarm statistics, logs/events, selected-drone detail, network status, fault controls, replay controls, and LLM prompt/confirmation/results. All control actions flow through the documented bridge boundary.

### FR-07 — LLM Mission Control

The LLM integration shall:

- Live behind a server-side adapter; provider secrets must not be sent to the browser.
- Use a finite tool registry with strict schemas and argument bounds.
- Support an initial useful set of commands such as `get_simulation_status`, `get_metrics`, `select_scenario`, `start_simulation`, `pause_simulation`, `resume_simulation`, `stop_simulation`, `spawn_drones`, and approved fault-injection actions when those capabilities exist in C++.
- Distinguish explanation/read-only requests from state-changing actions.
- Require confirmation for configured high-impact actions.
- Validate every proposed action in the backend and again at the C++ command boundary.
- Return clear accepted/rejected/needs-confirmation results and an auditable request ID.
- Report provider failures safely and leave manual controls usable.
- Base summaries on actual telemetry, metrics, events, or recordings. It must not invent data.

### FR-08 — Metrics

The C++ core shall track, at minimum where measurable: collisions, messages, dropped packets, recovery time, leader changes, average battery, coverage, tick duration, and active drone count. Metrics export must work without an attached browser client.

### FR-09 — Replay

The system shall record and load run data and provide pause, seek, playback-speed controls, and event markers where implemented. The format must be versioned. Deterministic re-simulation is a separate capability requiring deterministic inputs, seeds, timestep, and iteration order.

### FR-10 — Bridge and Protocol

The bridge shall publish versioned snapshots and receive distinct versioned control messages. Each control request has a request ID and returns an explicit acknowledgement/error. The architecture target is `ws://localhost:9002/ws`; integration tasks must inspect and reconcile the existing implementation's actual route before updating client configuration. Contract tests must cover the shared C++/TypeScript schema.

### FR-11 — Runtime resilience

A browser disconnect, model-provider outage, malformed command, or asset-load failure must not crash or corrupt the simulation. The client shall visibly indicate stale telemetry, disconnected status, rejected requests, and unavailable features.

## 7. Non-Functional Requirements

### Performance

- Establish an initial render/snapshot target near 20 Hz, then tune from measurements.
- Use instanced drone rendering and resource pooling for repeated visual elements where appropriate.
- Avoid per-drone DOM nodes and per-frame React churn.
- Measure simulation tick duration, frontend FPS, CPU/GPU use, memory, draw calls, snapshot payload size, WebSocket throughput, and event-loop/network pressure.
- Test progressively at 25, 50, 100, 250, 500, and 1000 drones. Record actual results; targets are not claims of current capability.

### Determinism

Use explicit seeds, fixed timestep, deterministic RNG, reproducible initialization, stable iteration order where relevant, and controlled fault inputs for deterministic mode.

### Reliability

Threads must be joined, shared state synchronized, network errors surfaced, messages validated, and the server-side simulation must survive client disconnects. Never swallow failures through broad exception handling.

### Security

- No provider secret in browser code or repository.
- LLM output is untrusted input and always schema-validated.
- No arbitrary code execution, internal pointer exposure, or direct simulation-memory access through the API.
- Apply bounded numeric inputs, maximum swarm limits, request timeouts, rate limits where appropriate, and confirmation for destructive/high-impact commands.
- Log command identity and outcome without storing unnecessary sensitive user text or secrets.

### Maintainability

Keep shared protocol definitions and examples synchronized, update documentation on contract changes, and run relevant tests after changes. The Stitch/AI Studio prototype must be integrated into the repository as source code, not depend on an externally hosted prototype as the only running UI.

## 8. Success Criteria

HIVE is ready for its initial integrated demonstration when:

- The C++ simulation can run and be tested independently of the browser.
- The browser renders live state from the real C++ bridge, not only mock data.
- Manual controls change simulation state only through validated commands.
- At least one LLM request creates a structured proposed action, passes through validation, executes against the real engine, and returns a grounded result.
- Provider/API credentials remain server-side.
- A fault can be injected and its effect can be observed in real telemetry/events.
- The application clearly shows disconnection/errors and manual control still works when the LLM is unavailable.
- Core C++ tests, frontend tests, protocol tests, and a documented end-to-end smoke test pass.
- Performance results are recorded at several swarm sizes, including the highest size that is actually stable on the target machine.
