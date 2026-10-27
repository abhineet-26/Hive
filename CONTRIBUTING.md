# Contributing to HIVE

Welcome to HIVE. Contributions may touch the C++ simulation, bridge/API, browser 3D client, LLM adapter, tests, or optional assets. Read `docs/HIVE_PRD.md`, `docs/HIVE_ARCHITECTURE.md`, `docs/HIVE_RULES.md`, and `docs/HIVE_AGENT_EXECUTION_PLAN.md` before making architectural changes.

## Core principle

**The C++ simulation is authoritative.** The browser is a visualization and operator-control client. The LLM proposes high-level commands through an allow-listed tool registry; neither the UI nor the model directly mutates `DroneState` or calculates authoritative drone motion.

## Decentralization

1. Drone coordination remains peer-to-peer.
2. Agents communicate through the MessageBus/network abstraction.
3. Direct `DroneAgent`-to-`DroneAgent` internal method calls are prohibited for normal coordination.
4. The bridge/LLM layer must not become a per-tick central swarm controller.

## Concurrency and threading

1. The baseline design gives each `DroneAgent` an OS thread.
2. Threads are never detached and must be joined during shutdown.
3. Shared `Environment` state requires synchronization; use atomics for suitable metrics.
4. Snapshot reads must be thread-safe and must not expose mutable internal references.
5. Never hold a mutex during slow network, rendering, file, or LLM-provider work.
6. Avoid nested locks unless lock ordering is explicitly documented.

## Simulation and units

Use SI units consistently:

- Position: meters (m)
- Velocity: meters/second (m/s)
- Acceleration: meters/second² (m/s²)
- Time: seconds (s)

Prefer a fixed simulation timestep. Do not rely on wall-clock timing, unordered iteration, or uncontrolled scheduling for deterministic decisions. Browser render interpolation must not be sent back as authoritative simulation state.

## Browser client

- The target client is React + TypeScript + Three.js under `web/`.
- Treat snapshots as authoritative and show disconnected/stale states clearly.
- Use instancing/batching for large repeated 3D objects; measure before optimizing.
- Keep simulation logic out of React components and the Three.js render loop.
- Mock/demo data must be visibly identified and must never masquerade as live telemetry.
- Stitch, Google AI Studio, and Antigravity are development tools, not runtime dependencies.

## LLM and API safety

- Provider credentials stay server-side; never put secrets in frontend bundles, `VITE_*` variables, committed files, or browser storage.
- Treat LLM output as untrusted input. Validate tool names, versions, and arguments against strict schemas.
- Use a finite allow-list of tools. Never expose arbitrary shell/code execution or raw simulation-memory access.
- Route LLM actions through the same validated command boundary as manual controls.
- Require confirmation for high-impact operations according to project policy.
- Report accepted/rejected outcomes honestly and ground explanations in actual engine telemetry.

## Code quality and tests

- Make the smallest correct change.
- Do not silently rewrite architecture or protocol contracts.
- Do not hide failures with broad exception handling.
- Every new subsystem requires relevant unit, integration, contract/network, fault/replay, or frontend tests.
- Normal automated tests should use a fake LLM provider; paid API calls and real secrets must not be required.
- Update the documentation and append a dated build-log entry to `docs/HIVE_MEMORY.md` when a task materially changes implementation.
- Do not delete legacy `unity/` files as part of unrelated work. Removal requires a separate, approved cleanup after browser-client acceptance.
