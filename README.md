# HIVE

HIVE is a decentralized multi-drone swarm simulation with an LLM-assisted mission-control layer and a browser-based 3D digital twin.

## Target architecture

- **C++20/23 core:** authoritative drone state, coordination, movement, communication, environment, faults, metrics, and replay.
- **Browser client:** React + TypeScript + Three.js for the 3D scene, telemetry, operator controls, and LLM mission console.
- **Bridge/backend:** existing C++ Crow/WebSocket foundation and validated command boundary, extended with a server-side LLM adapter as needed.
- **Drone peer networking:** UDP multicast through the MessageBus abstraction.
- **Optional assets:** Blender-authored GLB/glTF assets; procedural/low-poly fallback remains available.

## Design and implementation workflow

1. Use **Google Stitch** for interface design and interaction states.
2. Use **Google AI Studio** to prototype exportable React/TypeScript/Three.js frontend code with mock data.
3. Integrate that source into `hive/web/` and connect it to the real bridge using **Antigravity**.
4. Add the server-side LLM integration through an allow-listed, schema-validated command tool registry.
5. Run C++ unit/integration tests, frontend tests, protocol contract tests, fake-provider tests, and an end-to-end live smoke test.

Stitch and AI Studio are development tools, not runtime dependencies. LLM provider keys must remain server-side. Never treat mock data as live simulation telemetry.

## Current status note

This architecture/documentation update defines the target direction. It does **not** mean the browser frontend or LLM integration is already implemented. The supplied repository contains an existing C++ core/bridge foundation and legacy Unity-era material that must be inspected before each task. See `docs/HIVE_MEMORY.md` for the recorded current-state caveats and `docs/HIVE_AGENT_EXECUTION_PLAN.md` for scoped implementation tasks.

## Contributor notes

See [CONTRIBUTING.md](CONTRIBUTING.md) for C++/frontend standards and LLM/API safety rules. The existing sanitizer report is historical evidence for the tested C++ snapshot only; it does not validate the browser client or LLM integration.

## Start with these documents

1. [HIVE_PRD.md](docs/HIVE_PRD.md) — product goals and functional requirements.
2. [HIVE_ARCHITECTURE.md](docs/HIVE_ARCHITECTURE.md) — target system boundaries and protocol.
3. [HIVE_RULES.md](docs/HIVE_RULES.md) — invariants and safety rules.
4. [HIVE_MEMORY.md](docs/HIVE_MEMORY.md) — agent context and status.
5. [HIVE_DESIGN.md](docs/HIVE_DESIGN.md) — browser UI/3D design system and Stitch handoff.
6. [HIVE_PHASES.md](docs/HIVE_PHASES.md) — delivery roadmap.
7. [HIVE_AGENT_EXECUTION_PLAN.md](docs/HIVE_AGENT_EXECUTION_PLAN.md) — task scope, dependencies, tests, and exit criteria.
