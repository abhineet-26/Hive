# HIVE — Engineering Rules & Invariants

> **Revision — 2026-10-23:** The target presentation client is a browser application using React, TypeScript, and Three.js. The C++ core remains authoritative. Unity-specific rules are replaced with browser-rendering and API-boundary rules. Existing `unity/` files are legacy/reference material during migration and must not be extended as the target client.

## 1. Core Rule

**The C++ simulation engine is authoritative.** If a visual component, LLM answer, or frontend state disagrees with the engine, engine state wins.

## 2. Decentralization Rules

1. No central controller may make every drone's normal coordination decision.
2. Leader election is derived through peer communication according to the simulation rules.
3. Agents communicate through `MessageBus`/network abstractions.
4. Direct `DroneAgent`-to-`DroneAgent` internal method calls are prohibited for normal coordination.
5. The browser, bridge, and LLM must not become a hidden per-tick swarm controller.
6. High-level mission commands are permitted; they configure the simulation but do not replace decentralized agent behavior.

## 3. Threading Rules

1. In the baseline architecture, each `DroneAgent` owns an OS thread.
2. Threads are never detached.
3. Every thread must be joined during shutdown.
4. Shared `Environment` state requires synchronization.
5. Metrics use atomics where suitable.
6. Snapshot reads must be thread-safe and must not expose mutable internal references.
7. Never hold a mutex while performing slow network, file, LLM-provider, or rendering work.
8. Avoid nested locks unless lock ordering is explicitly documented.
9. Any future move to a worker pool must be justified by measurements and guarded by deterministic regression tests.

## 4. Simulation Rules

### Fixed timestep

Prefer a fixed simulation timestep for deterministic behavior. Simulation time is distinct from wall-clock time and browser render time. The frontend may interpolate visual positions but may not feed interpolated positions back into authoritative state.

### Units

Use SI units consistently:

- position: meters
- velocity: meters/second
- acceleration: meters/second²
- time: seconds
- battery: percentage or normalized energy

The browser scene should use a documented world-to-render mapping. For Three.js, establish a single conversion convention and keep simulation-space values in meters in network/store types. Never alter authoritative values just to make the scene look visually convenient.

## 5. Drone Rules

Each drone must maintain at least:

```text
id
position
velocity
acceleration
orientation
role
leaderId
battery
trail
state
```

Optional extended state includes sensor readings, health, radio quality, fault state, and energy consumption. Only render and expose fields that are actually available from the engine.

## 6. Coordination Rules

### Leader

- Lowest eligible ID wins the baseline election.
- Re-election follows approximately one second of leader timeout, with exact behavior controlled by the simulation settings.
- Leader status must be based on authoritative drone/engine state.

### Follower

- Follower targets derive from last-known leader position plus formation offset.
- A follower must tolerate temporary leader communication loss.
- The LLM and UI do not assign low-level formation positions per frame.

## 7. Avoidance Rules

Avoidance combines target seeking, neighbor separation, and obstacle repulsion. Baselines are approximately 60 m sensing/separation radius, 25 m/s maximum velocity, 12 m/s² maximum acceleration, and a 1000 × 1000 m world. Changes to those defaults must be documented and reflected in tests/configuration.

## 8. Communication Rules

Message types should be independently decodable and include, as appropriate, protocol version, sender ID, sequence, simulation tick, timestamp, type/tag, and payload. The system must tolerate packet loss, delay, duplicates, stale messages, and malformed messages. Peer traffic and browser-facing snapshot/control traffic are separate channels with separate schemas.

## 9. Browser Rendering Rules

The browser client must:

- Render authoritative engine state and clearly identify stale/disconnected state.
- Interpolate only for visual smoothness; never send interpolated transforms back as simulation commands.
- Keep simulation logic out of React components, Three.js scene objects, and browser animation loops.
- Use instancing/pooling for repeated drones and visual markers when appropriate.
- Avoid one DOM node per drone and avoid recreating large scene graphs on each snapshot.
- Cache geometry/material/resource references and dispose resources deliberately.
- Make expensive overlays toggleable and profile before optimizing.
- Continue showing errors and connection state when network requests fail.
- Keep the low-poly/procedural baseline runnable without Blender assets.

No UI visualization or asset may be required for simulation correctness.

## 10. Asset Rules

Blender is an optional asset authoring tool. Prefer glTF/GLB for browser loading. Assets must use sensible real-world scale, consistent axis/orientation conventions, optimized topology/materials/textures, useful LODs where needed, and documented licences. Asset failures must fall back to placeholder geometry instead of crashing the scene. Do not block the MVP on high-fidelity Blender work.

## 11. API and Command Rules

The browser client receives snapshots and sends requests over the bridge. A browser action is only a request until the C++ command boundary validates and applies it.

- Snapshot and control commands are distinct, versioned message types.
- Every state-changing request must include a request ID and use a finite command name with schema-validated payload.
- Unknown commands, unsupported versions, malformed payloads, and out-of-range values are rejected explicitly.
- Applied commands are recorded as auditable events; rejected commands are surfaced to the frontend.
- Never expose raw pointers, internal object references, arbitrary file access, shell execution, or arbitrary code execution through the API.
- WebSocket/API handlers must not block on slow work or hold simulation locks while writing responses.
- The simulator must operate headlessly if no browser is connected.

## 12. LLM Integration Rules

1. All LLM provider calls happen server-side. Provider secrets must not appear in frontend bundles, Vite `VITE_*` variables, browser storage, committed files, logs, or source maps.
2. LLM output is untrusted data, not executable instructions. Parse it and validate against strict tool schemas.
3. The model can invoke only allow-listed tools with bounded parameters. No arbitrary C++, shell, SQL, file-system, or network tool is permitted for mission control.
4. The LLM must call the same validated command registry as manual controls; it must not create a privileged bypass.
5. The C++ engine independently validates commands before applying them.
6. Risky operations, including kill-leader, mass fault injection, reset, and very large spawn counts, require confirmation or an explicitly configured safe test policy.
7. Distinguish read-only requests from state-changing requests, and show proposed actions and execution results to the operator.
8. The LLM may explain metrics only from supplied engine metrics/events/recordings. It must not invent data, imply unavailable measurements exist, or treat its own narrative as ground truth.
9. Handle timeouts, rate limits, provider outages, malformed responses, and refusals without stopping the simulation. Manual controls remain available.
10. Log tool name, validated arguments (redacted where needed), request ID, timestamp/tick if available, and result status. Avoid logging secrets.

## 13. Determinism Rules

Deterministic mode requires explicit random seed, fixed timestep, deterministic RNG, reproducible initial conditions, stable iteration order where relevant, and controlled fault inputs. Avoid wall-clock timing, unordered container iteration, uncontrolled thread scheduling, and LLM responses as hidden random inputs during replay.

For reproducible LLM-controlled scenarios, record the accepted structured commands and their order as simulation inputs. Replay of saved snapshots is not the same as deterministic re-simulation.

## 14. Testing Rules

Every new subsystem needs tests. Minimum categories:

```text
unit
integration
network/protocol contract
stress/performance
replay
fault recovery
LLM schema/tool validation
frontend component/state tests
end-to-end smoke tests
```

C++ algorithms require deterministic scenarios. Frontend tests must cover snapshot parsing, reconnection/stale-state handling, command submission/result handling, and critical scene/store logic. LLM tests should use a fake provider; normal automated test runs must not require paid model calls or real API secrets.

## 15. Performance Rules

Never optimize based on intuition alone. Measure simulation tick duration, per-agent update duration, network throughput/drop rate, CPU/RAM, browser FPS, GPU usage, draw calls, snapshot payload size, React render churn, scene-resource count, memory growth, and reconnect behavior.

Scale test progressively at 25, 50, 100, 250, 500, and 1000 drones. Record the machine, build type, scenario, test duration, settings, and actual results. Do not describe a target size as supported until it has been tested successfully.

## 16. AI Coding and Design Tool Rules

AI agents must:

1. Read the architecture, rules, memory, phases, and task plan before editing.
2. Never silently rewrite architecture or protocol contracts.
3. Inspect repository reality; do not assume planned features already exist.
4. Keep diffs scoped and avoid speculative abstractions.
5. Never delete working behavior or legacy material without evidence and approval.
6. Run relevant tests and report failures honestly.
7. Update interface docs and `HIVE_MEMORY.md`'s build log when a task materially changes implementation.
8. Do not add a dependency or runtime without documenting why.

Tool responsibilities:

- **Google Stitch:** visual exploration and interface design; not runtime code or backend authority.
- **Google AI Studio:** generate/prototype frontend source with mock data; keep the resulting source exportable and reviewable.
- **Antigravity:** inspect the repository, integrate generated frontend code, implement backend/C++/LLM work, run tests, and update documentation.

Generated code must be reviewed, integrated into `hive/web/`, and tested locally. HIVE must not depend on Stitch or AI Studio being open or online at runtime.

## 17. Definition of Done

A task is done only when its exit criterion is observable, relevant tests pass, failure behavior is defined, documentation is updated where contracts changed, and limitations are recorded. A UI mock connected only to fake data is a prototype, not a completed simulator integration. A successful LLM response is not sufficient evidence that the proposed command was safely applied to the engine.
