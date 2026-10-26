# HIVE — Agent Execution Plan

> This document is the bridge between HIVE_PHASES.md ("what should be
> built, and when") and actual agent work ("who builds it, exactly what
> files, exactly what tests, exactly what they may not touch").
>
> Hierarchy:
>
> ```
> HIVE_PRD.md          → WHY
> HIVE_ARCHITECTURE.md → HOW (system shape)
> HIVE_RULES.md        → CONSTRAINTS (invariants)
> HIVE_MEMORY.md       → CONTEXT (orientation for agents)
> HIVE_DESIGN.md        → LOOK & EXPERIENCE
> HIVE_PHASES.md        → WHAT / WHEN
> HIVE_AGENT_EXECUTION_PLAN.md → WHO / EXACTLY HOW (this file)
> ```
>
> This file does not override any of the other six documents. If
> anything here conflicts with HIVE_ARCHITECTURE.md or HIVE_RULES.md,
> those documents win and this file is wrong and must be corrected.

## 0. How to use this document

Every task below has a fixed schema:

```
### TASK-ID: Name
Agent:        which specialist role owns this
Reads:        which sections of the six core docs are mandatory context
Depends on:   TASK-IDs that must be done and tested first
Files:        exact paths this task may create/modify
Do:           the scope of work
Do NOT:       explicit out-of-bounds behavior
Tests:        what must exist and pass before this task is "done"
Exit:         the observable condition that proves completion
```

An agent should never be handed a phase. It should be handed one
TASK-ID at a time. If a task turns out to need more than ~1 file
group or touches more than one module boundary, split it further
before assigning it.

TASK-0.x through TASK-8.x cover the repository skeleton through
concurrency + sanitizer QA in this execution plan. These task IDs are
engineering workstreams and do not map one-to-one to product phase numbers
in HIVE_PHASES.md after the foundational simulation tasks.
This is intentional — this is the C++ simulation foundation, per
HIVE_PHASES.md's own priority order (Correctness → Determinism →
Decentralization → Observability → Performance → Visual realism →
Decorative polish). Everything past threading depends on this
foundation being solid, so downstream browser, LLM, asset, and
performance work is kept as scoped workstreams below and must be
assigned one task at a time. The docs describe target architecture;
they do not imply these tasks have already been implemented.

---

## TASK GROUP 0 — Foundation

Corresponds to HIVE_PHASES.md Phase 0.

### TASK-0.1: Repository skeleton
Agent: ARCHITECT
Reads: HIVE_ARCHITECTURE.md §12 (Repository Architecture)
Depends on: none
Files:
```
hive/core/{simulation,agents,networking,environment,metrics,replay,faults}/
hive/bridge/{websocket,serialization,input}/
hive/web/public/
hive/web/src/{app,components,features,scene,store,transport,types,styles}/
hive/bridge/llm/  (created when the LLM task is assigned; no placeholder implementation)
# hive/unity/ is legacy/reference and is not scaffolded as the target client
hive/blender/{models,environments,scripts}/
hive/{tests,docs,scenarios,tools}/
hive/.gitignore
hive/README.md
```
Do: Create the target directory tree described in
HIVE_ARCHITECTURE.md §12. Copy the seven HIVE_*.md docs (including
this one) into `hive/docs/`. Write a minimal README describing the
C++ core, browser-based React/TypeScript + Three.js client, bridge,
LLM adapter boundary, and optional Blender asset pipeline. Preserve
any existing `unity/` folder as legacy/reference; do not scaffold a
new Unity application.
Do NOT: Create any source files, CMake targets, or placeholder
implementations. This task is directories and docs only.
Tests: none (structural task).
Exit: repository skeleton matches HIVE_ARCHITECTURE.md §12; legacy files are preserved and no fake implementation files were added.

### TASK-0.2: CMake + test foundation
Agent: ARCHITECT
Reads: HIVE_ARCHITECTURE.md §6 (Simulation Engine), HIVE_RULES.md §14 (Testing Rules)
Depends on: TASK-0.1
Files:
```
hive/CMakeLists.txt
hive/core/CMakeLists.txt
hive/tests/CMakeLists.txt
```
Do: Root CMakeLists.txt that defines the project, C++20/23 standard,
pulls in GoogleTest (FetchContent is fine), and adds `core/` and
`tests/` as subdirectories. `core/CMakeLists.txt` should define an
empty static/interface library target (e.g. `hive_core`) that later
tasks add source files to. `tests/CMakeLists.txt` should define one
trivial passing test (`TEST(Foundation, Sanity) { EXPECT_TRUE(true); }`)
so the pipeline is provably wired end to end.
Do NOT: Add Crow, nlohmann/json, React, Three.js, an LLM provider, or
any networking/UI dependency at this foundation step. Do NOT write
any simulation code.
Tests: The one sanity test above.
Exit:
```
cmake -S . -B build -G Ninja
cmake --build build
ctest --test-dir build
```
all succeed on a clean clone.

### TASK-0.3: Coding standards + CI stub
Agent: ARCHITECT
Reads: HIVE_RULES.md (all)
Depends on: TASK-0.2
Files:
```
hive/CONTRIBUTING.md
hive/.github/workflows/ci.yml  (or equivalent CI config)
```
Do: Write down the coding standards actually already implied by
HIVE_RULES.md (thread join discipline, SI units, no detached
threads, mutex discipline, etc.) as a short contributor doc. Add a
minimal CI job that runs the Phase 0 build + ctest on push.
Do NOT: Add sanitizer flags yet (that's TASK-8.3). Keep CI fast and
minimal at this stage.
Tests: CI passes on the current trivial project.
Exit: A push to the repo triggers CI and it goes green.

**Phase 0 exit criterion (from HIVE_PHASES.md):** clone → build →
test → run works on a clean machine. "Run" at this stage just means
the test binary executes.

---

## TASK GROUP 1 — Deterministic C++ Simulation (single-threaded)

Corresponds to HIVE_PHASES.md Phase 1. Everything in this task group is
single-threaded and has no networking. Agent threading and real peer
transport are separate downstream task groups with their own QA gates.

### TASK-1.1: Vec3
Agent: SIM-CORE
Reads: HIVE_RULES.md §4 (Units)
Depends on: TASK-0.2
Files:
```
core/include/hive/Vec3.hpp
core/tests/test_vec3.cpp
```
Do: A simple `Vec3` (x, y, z, float or double — pick double for sim
precision) with add/subtract/scale/dot/cross/length/normalize.
Do NOT: Pull in Eigen or any external math library. This is a
baseline technology per HIVE_MEMORY.md §3 — Eigen is optional
scale-up tech, not to be added without justification.
Tests: normalize of zero vector doesn't crash/NaN-propagate
silently, dot/cross correctness against known values, length matches
sqrt(dot(v,v)).
Exit: `ctest` green, no other module depends on Vec3 yet.

### TASK-1.2: DroneState
Agent: SIM-CORE
Reads: HIVE_RULES.md §5 (Drone Rules), HIVE_ARCHITECTURE.md §4
Depends on: TASK-1.1
Files:
```
core/include/hive/DroneState.hpp
core/tests/test_dronestate.cpp
```
Do: Plain data struct with exactly the required fields from
HIVE_RULES.md §5: id, position, velocity, acceleration, orientation,
role, leaderId, battery, trail, state. Role as an enum
(LEADER/FOLLOWER at minimum). Trail as a bounded ring buffer or
capped vector (decide a default cap, e.g. 200 points, document it).
Do NOT: Add sensor readings, health, radio quality, fault state, or
energy consumption yet — those are explicitly "optional extended
state" per HIVE_RULES.md §5 and belong to the later sensor/fault phases of
HIVE_PHASES.md, not the baseline DroneState task.
Tests: default construction is sane (zeroed position/velocity,
battery at 100%, role defaults to FOLLOWER), trail cap is enforced.
Exit: `ctest` green.

### TASK-1.3: WorldBounds + Obstacle + Environment (minimal)
Agent: SIM-CORE
Reads: HIVE_ARCHITECTURE.md §8 (Environment), HIVE_RULES.md §7
Depends on: TASK-1.1
Files:
```
core/include/hive/Environment.hpp
core/src/Environment.cpp
core/tests/test_environment.cpp
```
Do: `WorldBounds` (1000×1000m default, per HIVE_RULES.md §7).
`Obstacle` as a simple circular obstacle (center, radius). 
`Environment` holding `std::vector<Obstacle>` and world bounds, with
a `containsPoint`/`clampToBounds` helper and an `obstacleRepulsion`
helper stub (real repulsion math comes in TASK-1.6).
Do NOT: Implement the coverage grid, weather, wind, or terrain
metadata yet — those belong to later environment/perception tasks. Do NOT add any
mutex/threading here yet; single-threaded for now, synchronization
is TASK-8.x.
Tests: point-in-bounds, point-out-of-bounds, obstacle containment
check.
Exit: `ctest` green.

### TASK-1.4: Motion integration
Agent: SIM-CORE
Reads: HIVE_RULES.md §4 (fixed timestep), §7 (avoidance baseline
constants)
Depends on: TASK-1.1, TASK-1.2
Files:
```
core/include/hive/Motion.hpp
core/src/Motion.cpp
core/tests/test_motion.cpp
```
Do: Given a desired acceleration vector, clamp to maxAcceleration
(12 m/s²), integrate velocity, clamp to maxVelocity (25 m/s),
integrate position, clamp/reflect at world bounds (decide and
document: clamp vs. bounce — clamp is simpler and matches "world
bounds" language in the docs). Fixed timestep parameter, not
wall-clock driven.
Do NOT: Reference DroneAgent, Coordinator, or Avoider — Motion must
be a pure function of (state, desiredAcceleration, dt) → new state,
with zero knowledge of coordination or avoidance logic. This
boundary matters for testability.
Tests: velocity never exceeds 25 m/s after repeated integration
under sustained max acceleration; acceleration is clamped correctly;
position never escapes world bounds; a drone with zero acceleration
and zero initial velocity stays at rest.
Exit: `ctest` green.

### TASK-1.5: Coordinator (leader election, no networking)
Agent: AI-SWARM
Reads: HIVE_RULES.md §6, HIVE_MEMORY.md §7
Depends on: TASK-1.2
Files:
```
core/include/hive/Coordinator.hpp
core/src/Coordinator.cpp
core/tests/test_coordinator.cpp
```
Do: Given a list of known peer IDs/states (passed in directly as a
test double — no MessageBus yet), implement lowest-eligible-ID
election, ~1s timeout tracking, and follower target = last-known
leader position + formation offset.
Do NOT: Touch networking, threads, or DroneAgent. Coordinator takes
peer info as a plain function argument / injected interface so it
can be unit tested without a real bus.
Tests: 3 drones (1,2,3) → leader is 1; kill 1 → leader becomes 2;
kill 2 → leader becomes 3; a follower tolerates one missed beacon
without immediately re-electing (per HIVE_RULES.md §6: "A follower
must tolerate temporary leader communication loss").
Exit: `ctest` green. This test sequence directly exercises the leader-election and timeout
invariants in HIVE_RULES.md §6.

### TASK-1.6: Avoider
Agent: AI-SWARM
Reads: HIVE_RULES.md §7
Depends on: TASK-1.1, TASK-1.3
Files:
```
core/include/hive/Avoider.hpp
core/src/Avoider.cpp
core/tests/test_avoider.cpp
```
Do: `seek(target)`, `separation(neighbors, radius=60m)`,
`obstacleRepulsion(environment)`, summed into one desired steering
vector. Simplest correct baseline — no flocking extensions, no
"advanced AI" or ML-based steering in the baseline scope defined by
HIVE_RULES.md §7.
Do NOT: Add predictive/velocity-obstacle avoidance, tunable weight
presets, or ML-based steering. That's out of scope for baseline.
Tests: seek produces a vector pointing toward target; separation
pushes two nearby drones apart and is ~zero beyond 60m; obstacle
repulsion pushes away from a known obstacle center; combined
steering under a known 3-input scenario matches a hand-computed
expected vector.
Exit: `ctest` green.

### TASK-1.7: DroneAgent tick pipeline (single-threaded, no I/O)
Agent: SIM-CORE
Reads: HIVE_ARCHITECTURE.md §4, HIVE_MEMORY.md §6
Depends on: TASK-1.2, TASK-1.4, TASK-1.5, TASK-1.6
Files:
```
core/include/hive/DroneAgent.hpp
core/src/DroneAgent.cpp
core/tests/test_droneagent.cpp
```
Do: Wire the pipeline: receive (stubbed no-op for now) → coordinate
(Coordinator) → avoid (Avoider) → integrate (Motion) → broadcast
(stubbed no-op for now). One `tick(dt)` method, callable directly
from a test without threads or a SimEngine.
Do NOT: Spawn threads. Do NOT open sockets. `tick()` must be a pure,
directly-callable, synchronously-testable method.
Tests: a single agent ticked repeatedly with a fixed target
converges toward that target without exceeding velocity/acceleration
limits; a 2-drone scenario (one leader, one follower) shows the
follower tracking the leader's offset over several ticks.
Exit: `ctest` green. QA reviews the task and its invariant tests
before Phase 1 is considered closed.

### TASK-1.8: SimEngine (single-threaded loop)
Agent: SIM-CORE
Reads: HIVE_ARCHITECTURE.md §6 (Simulation Engine)
Depends on: TASK-1.7
Files:
```
core/include/hive/SimEngine.hpp
core/src/SimEngine.cpp
core/tests/test_simengine.cpp
core/tools/sim_console_harness.cpp   (a throwaway console runner, not a product feature)
```
Do: Own `std::vector<std::unique_ptr<DroneAgent>>` + shared
`Environment`, run all agents' `tick(dt)` sequentially in a fixed
timestep loop, no threads yet. The console harness just logs
positions for N ticks so you can visually sanity-check behavior by
eye before any rendering exists.
Do NOT: Add threading, UDP, WebSocket, or metrics collection yet —
each is a later, separate task.
Tests: 100 drones tick continuously for e.g. 10,000 ticks without
crash, NaN position, or exceeding velocity/acceleration bounds
(property-based/invariant test, not just "it ran").
Exit: This is Phase 1's exit criterion per HIVE_PHASES.md —
"100 drones can simulate continuously with stable behavior,"
verified single-threaded before any concurrency is introduced.

---

## TASK GROUP 2 — Peer Communication (deferred networking scaffolding only)

> Note: HIVE_PHASES.md lists peer communication after the deterministic
> simulation baseline. This execution plan completes the thread-safety
> and sanitizer gate before activating the real UDP transport, because
> MessageBus and shared-state discipline should exist before the socket
> transport is wired into the running agents. Product phase numbers and
> TASK-* workstream IDs are not a one-to-one numbering system.

### TASK-2.1: MessageBus interface (in-process stub only)
Agent: NETWORK
Reads: HIVE_ARCHITECTURE.md §7, §13; HIVE_RULES.md §2, §8
Depends on: TASK-1.7
Files:
```
core/include/hive/MessageBus.hpp
core/src/InProcessMessageBus.cpp   (a same-process stub transport, for testing)
core/tests/test_messagebus.cpp
```
Do: Define `MessageBus` as an abstract interface with `send(Message)`
/ `receive()`. Implement a trivial in-process stub (e.g. a shared
queue) so DroneAgent can depend on `MessageBus` instead of a raw
socket, and so Coordinator/tests can inject a fake bus. Real UDP implementation is a separate downstream task after the
threaded core and sanitizer gates pass.
Do NOT: Implement actual sockets here. Do NOT let DroneAgent depend
on anything more concrete than the `MessageBus` interface — this is
the boundary called out in HIVE_RULES.md §2.
Tests: two agents on the same in-process bus can exchange a message
and both observe it.
Exit: `ctest` green. DroneAgent's tick() can now optionally route
through a MessageBus instead of the direct peer-list stub from
TASK-1.5, without DroneAgent knowing whether the bus is in-process
or UDP.

---

## TASK GROUPS 3–7 (compressed) — Metrics through Motion polish, pre-threading

> Full task breakdown deferred until Phase 1-2 pass QA. At a minimum,
> before the concurrency task group begins, Metrics (HIVE_PHASES.md Phase 3)
> should exist in skeletal single-threaded form (counters only, no
> atomics yet — atomics are added in TASK-8.4) so threading doesn't
> have to be retrofitted onto a metrics system designed without
> concurrency in mind. Detail this phase's tasks when TASK-1.8 is
> complete and passing.

---

## TASK GROUP 8 — Concurrency

Corresponds to HIVE_PHASES.md's threading work (folded into its
Phase 1/2 boundary; called out as its own architectural layer in
HIVE_ARCHITECTURE.md §7 and HIVE_RULES.md §3). This is one of the highest-risk phases —
treat every task here as needing explicit QA sign-off before the
next one starts.

### TASK-8.1: Threaded DroneAgent wrapper
Agent: SIM-CORE
Reads: HIVE_ARCHITECTURE.md §7, HIVE_RULES.md §3 (all)
Depends on: TASK-1.8, TASK-2.1
Files:
```
core/include/hive/ThreadedAgentRunner.hpp
core/src/ThreadedAgentRunner.cpp
core/tests/test_threaded_agent.cpp
```
Do: Wrap a single DroneAgent in its own OS thread running a fixed-
timestep tick loop. Explicit start/stop, and stop() must block until
the thread is joined. Never `detach()`.
Do NOT: Touch SimEngine's aggregate loop yet — get one agent
correctly threaded and joinable first.
Tests: start → run for N ticks → stop → verify thread is joined
(e.g. via a joinable() check or an atomic "stopped cleanly" flag) —
repeat 1000x in a loop to catch flaky shutdown races.
Exit: `ctest` green, no hangs on repeated start/stop.

### TASK-8.2: SimEngine multi-threaded (N agents)
Agent: SIM-CORE
Reads: HIVE_ARCHITECTURE.md §7, HIVE_RULES.md §3
Depends on: TASK-8.1
Files:
```
core/src/SimEngine.cpp  (extend, do not rewrite from scratch)
core/tests/test_simengine_threaded.cpp
```
Do: SimEngine now owns N `ThreadedAgentRunner`s + shared `Environment`
+ shared `Metrics` (skeleton). Add a mutex (or documented atomic
strategy) around `Environment` access. Shutdown must join every
thread in order, no exceptions.
Do NOT: Hold any mutex during network or rendering work (there is
none yet, but keep the discipline from HIVE_RULES.md §3.7 from day
one). Do NOT use nested locks without documenting lock order
(§3.8) — with one shared Environment mutex this shouldn't arise yet,
but flag it in code comments if it ever does.
Tests: 100 threaded agents run for 10,000 ticks with no crash, no
hang on shutdown, join count == spawn count.
Exit: matches this file's TASK-1.8 invariant tests, but now
multi-threaded.

### TASK-8.3: Sanitizer pass
Agent: QA
Reads: HIVE_RULES.md §3, §14
Depends on: TASK-8.2
Files:
```
hive/CMakeLists.txt  (add sanitizer build option, e.g. -DHIVE_SANITIZE=ON)
docs/sanitizer_report.md
```
Do: Build with ThreadSanitizer, AddressSanitizer, and
UndefinedBehaviorSanitizer (separate builds — TSan and ASan don't
combine well). Run the TASK GROUP 8 test suite under each. Document every
finding in `docs/sanitizer_report.md` with file/line and resolution
status.
Do NOT: Silently suppress a sanitizer finding without a documented
reason. Do NOT proceed to UDP/network integration with any open
data race or use-after-free.
Tests: N/A (this task's output IS the test).
Exit: Zero unresolved sanitizer findings on the TASK GROUP 8 test suite.
This is a hard gate: correctness and determinism outrank everything downstream, and UDP/network integration must wait until this sanitizer gate is clean.

### TASK-8.4: Metrics atomics pass
Agent: SIM-CORE
Reads: HIVE_RULES.md §3.5
Depends on: TASK-8.3
Files:
```
core/include/hive/Metrics.hpp
core/src/Metrics.cpp
core/tests/test_metrics_concurrent.cpp
```
Do: Convert the skeletal Metrics counters (from Phase 3 stub) to
atomics where appropriate, now that the system is genuinely
multi-threaded.
Do NOT: Add new metric types here — this task is purely about
thread-safety of what already exists.
Tests: concurrent increment from N threads produces the exact
expected total (classic atomic-correctness test).
Exit: `ctest` green, sanitizer-clean re-run.

**Phase 8 exit criterion:** N drones run concurrently, thread-safe,
sanitizer-clean, shutdown always clean. This is the foundation everything else (real networking, browser client, LLM control, and faults) sits on top of.

---

## DOWNSTREAM WORKSTREAMS — assign one TASK-ID at a time

The core/concurrency tasks above are preserved as historical task scope. The workstreams below describe the target browser + LLM architecture. They must be assigned one task at a time after checking the current repository and each task's dependencies. Existing code is not proof that the full integration path works.

### TASK-QA-01: Core regression harness
Agent: QA
Reads: HIVE_PHASES.md Phases 1–4, HIVE_RULES.md §§13–15
Depends on: TASK-1.8 and relevant concurrency/network tasks
Files:
```
hive/tests/
hive/scenarios/
hive/docs/test-results/
```
Do: Add repeatable scenario tests for leader failure, collision stress, formation, boundary handling, malformed/stale messages, and clean shutdown. Use deterministic seeds and record test configuration.
Do NOT: Add frontend behavior to the simulation tests or claim UDP tests pass if agents are not wired to the UDP bus.
Tests: scenario tests run in CI where practical; long stress tests are separately labelled.
Exit: regression commands and expected invariants are documented and repeatable.

### TASK-BRIDGE-01: Audit and define the protocol contract
Agent: BRIDGE
Reads: HIVE_ARCHITECTURE.md §5, §9, §13; HIVE_RULES.md §11–12; HIVE_PRD.md FR-10
Depends on: inspect current bridge and SimEngine command surfaces first
Files:
```
hive/bridge/serialization/ and protocol code (where appropriate)
hive/core/include/hive/  (only existing public command/snapshot interfaces that require changes)
hive/tests/  (contract tests)
hive/docs/  (canonical protocol examples/schema)
```
Do: Inspect actual Crow routes, snapshot serializer, command queue, and any existing client contract. Define versioned snapshot, control-command, command-result, and error schemas in the canonical bridge/docs boundary; the frontend task will mirror or generate TypeScript types from it. Reconcile the implementation's actual route with the architecture target `ws://localhost:9002/ws`; do not change only one side. Add request IDs, validation, and explicit accepted/rejected responses. Keep snapshot and command message types structurally distinct.
Do NOT: Rewrite the simulation engine, add the LLM provider, or assume undocumented fields exist in the snapshot.
Tests: C++ serialization/parser tests plus contract tests for valid, malformed, unknown-version, and out-of-range messages.
Exit: One versioned protocol is documented and verified at the C++ boundary; the client endpoint/path and server route match.

### TASK-WEB-01: Browser project scaffold and design handoff
Agent: FRONTEND
Reads: HIVE_ARCHITECTURE.md §4, §10, §12, §14; HIVE_DESIGN.md §3, §18, §21; HIVE_RULES.md §9, §16
Depends on: approved Stitch screen direction; TASK-BRIDGE-01 protocol direction
Files:
```
hive/web/package.json
hive/web/package-lock.json (or the chosen package manager lockfile)
hive/web/index.html
hive/web/vite.config.ts
hive/web/tsconfig.json
hive/web/src/
hive/web/README.md
```
Do: Integrate the exportable React + TypeScript + Three.js prototype generated from the approved Stitch design/AI Studio work. Ensure it builds locally from `hive/web/`, include an explicit mock-data adapter, and establish design tokens and basic component/layout boundaries.
Do NOT: Connect real commands before TASK-BRIDGE-01 is settled. Do NOT check in secrets, rely on an externally hosted prototype, rebuild the app in Unity, or accept an AI-generated package list without review.
Tests: package install/build and frontend test command succeed from a clean dependency install; mock mode is clearly labelled.
Exit: Browser app opens locally, renders a functional 3D mock scene, and the exact build/run commands are documented.

### TASK-WEB-02: Live snapshot transport and 3D rendering
Agent: FRONTEND + BRIDGE
Reads: HIVE_ARCHITECTURE.md §4, §9–10; HIVE_DESIGN.md §5–9; HIVE_RULES.md §9, §11, §14–15
Depends on: TASK-BRIDGE-01, TASK-WEB-01
Files:
```
hive/web/src/transport/
hive/web/src/store/
hive/web/src/types/
hive/web/src/scene/
hive/web/src/features/telemetry/
hive/web/src/features/swarm/
hive/tests/ (bridge integration tests)
```
Do: Replace mock-only snapshot input with the real WebSocket client. Parse/validate snapshots, update the normalized state store, render authoritative drone positions and roles in Three.js, and show telemetry freshness/connection status. Implement reconnect/resync and bounded visual interpolation without writing transforms back to C++.
Do NOT: Put simulation logic in frontend files, add one DOM node per drone, silently retain stale data as live, or add LLM requests in this task.
Tests: unit tests for snapshot parsing/store update; integration smoke test against a running bridge; disconnect/reconnect test; visual smoke test with multiple drones.
Exit: Browser displays real C++ state and visibly indicates stale/disconnected state; mock mode can still be used independently.

### TASK-BRIDGE-02: Validated manual control commands
Agent: BRIDGE + SIM-CORE
Reads: HIVE_ARCHITECTURE.md §5–6, §9, §13; HIVE_RULES.md §11; HIVE_PRD.md FR-06 and FR-10
Depends on: TASK-BRIDGE-01, relevant C++ command APIs
Files:
```
hive/bridge/
hive/core/include/hive/  (only the explicit public command interface)
hive/core/src/            (only required command application code)
hive/tests/
hive/web/src/transport/
hive/web/src/features/missions/
```
Do: Connect supported commands such as start, pause, resume, stop, scenario selection, and bounded drone spawning to a validated C++ command interface. Add command acknowledgements/errors and log applied/rejected commands. Only expose actions the engine actually supports.
Do NOT: Let the web client write DroneState directly, bypass the bridge, or report command success before an authoritative result.
Tests: valid command applied, invalid/out-of-range command rejected, unknown command rejected, duplicate/request-ID handling defined, and browser result-state tests.
Exit: At least the supported basic manual controls operate a real simulation through the validated command path.

### TASK-LLM-01: Server-side LLM adapter and finite tool registry
Agent: AI-BACKEND
Reads: HIVE_ARCHITECTURE.md §5, §9, §13; HIVE_RULES.md §11–12; HIVE_PRD.md FR-07
Depends on: TASK-BRIDGE-02; provider/configuration choice approved
Files:
```
hive/bridge/llm/
hive/bridge/                  (server-side route/integration)
hive/tests/                   (fake-provider/schema/policy tests)
hive/docs/                    (configuration and threat notes)
```
Do: Implement a provider-neutral server-side adapter and one configured provider. Define allow-listed tools with strict argument schemas and bounded values. Start with read-only simulation status/metrics, then supported scenario/start/pause/resume/stop/spawn actions. Route every state-changing tool through the same validated command registry as manual controls. Add timeouts, error mapping, request IDs, audit outcomes, and confirmation requirements for configured high-impact operations. Read provider keys only from server-side environment/configuration.
Do NOT: Put API keys in `VITE_*` variables or frontend code; allow arbitrary function/shell/code execution; let the LLM write directly to simulation memory; invent metrics; or require real provider calls in normal unit tests.
Tests: fake-provider tests for valid tool call, malformed JSON/schema, unknown tool, invalid bounds, risky command requiring confirmation, provider timeout/outage, and grounded read-only summaries.
Exit: Server receives natural-language intent, returns a structured proposed action, validates it, and only executes permitted commands after policy/confirmation; provider secrets remain server-side.

### TASK-WEB-03: LLM mission-control interface
Agent: FRONTEND
Reads: HIVE_DESIGN.md §14, §18; HIVE_RULES.md §12; HIVE_PRD.md FR-07
Depends on: TASK-WEB-02, TASK-LLM-01
Files:
```
hive/web/src/features/llm-control/
hive/web/src/transport/
hive/web/src/components/
```
Do: Implement prompt input, request/progress/error states, structured proposed-action preview, confirmation UX, accepted/rejected result states, and grounded explanation display. Clearly distinguish model suggestions from authoritative engine telemetry. Manual controls must remain usable if the LLM service fails.
Do NOT: execute tool calls in the browser, store secrets, imply that a proposed action has already executed, or show fake model results in live mode.
Tests: component/state tests for pending, needs-confirmation, accepted, rejected, timeout, and provider-offline flows.
Exit: Operator can submit a natural-language request and inspect its real validation/execution outcome in the browser.

### TASK-WEB-04: Metrics, faults, events, and replay panels
Agent: FRONTEND + SIM-CORE
Reads: HIVE_DESIGN.md §12–16; HIVE_PHASES.md Phases 3–4 and 10–11; HIVE_RULES.md §§13–15
Depends on: corresponding C++ feature and bridge field being available
Files:
```
hive/web/src/features/telemetry/
hive/web/src/features/faults/
hive/web/src/features/replay/
hive/web/src/features/swarm/
hive/tests/
```
Do: Wire UI panels only to metrics, event, fault, and replay endpoints/fields that actually exist. Mark unavailable data clearly. Add guarded fault controls and replay source/type labels. Ensure replay controls send requests to the engine/replay service rather than locally pretending to mutate simulation state.
Do NOT: invent metrics, expose unsupported controls, or mix live snapshots with replay data without a visible mode distinction.
Tests: panel/store tests, command validation tests, and one end-to-end fault/replay smoke test when backend capabilities are ready.
Exit: Each displayed metric/control is backed by an implemented endpoint or explicitly disabled with a reason.

### TASK-ASSET-01: Optional Blender-to-browser asset pipeline
Agent: 3D-ASSET
Reads: HIVE_ARCHITECTURE.md §11; HIVE_DESIGN.md §6, §10; HIVE_RULES.md §10
Depends on: TASK-WEB-02 stable procedural scene
Files:
```
hive/blender/models/
hive/blender/environments/
hive/blender/scripts/
hive/web/public/assets/
```
Do: Add a small optimized hero drone or environment asset exported as GLB/glTF. Verify scale, orientation, file size, materials, licensing, and fallback behavior.
Do NOT: block the runnable simulator on Blender installation, require high-poly assets, or remove procedural placeholders.
Tests: asset load smoke test, scale/orientation check, and fallback when asset is missing.
Exit: Optional asset loads correctly and browser still runs with assets disabled.

### TASK-PERF-01: Integrated performance and scale pass
Agent: PERFORMANCE + QA
Reads: HIVE_ARCHITECTURE.md §10; HIVE_DESIGN.md §19; HIVE_RULES.md §15; HIVE_PHASES.md Phase 12
Depends on: real snapshot rendering and stable baseline simulation
Files:
```
hive/tools/
hive/tests/
hive/docs/performance/
hive/web/src/scene/ (only measured bottlenecks)
```
Do: Benchmark C++ simulation and browser renderer separately at 25/50/100/250/500/1000 drones where practical. Record machine, scenario, build configuration, tick time, frontend FPS, memory, draw calls, snapshot rate/payload, and known limits. Optimize only measured bottlenecks.
Do NOT: claim that a target scale is supported without data or begin unmeasured premature rewrites.
Tests: repeatable benchmark instructions and baseline output; regression threshold only where stable across the CI machine.
Exit: Performance limits and the highest tested stable operating point are documented.

### TASK-QA-02: End-to-end readiness gate
Agent: QA / RELEASE
Reads: all seven HIVE docs
Depends on: required C++ features, TASK-BRIDGE-02, TASK-WEB-02, and TASK-LLM-01
Files:
```
hive/README.md
hive/docs/
hive/tools/
hive/.github/workflows/ (if CI coverage is expanded)
```
Do: Document clean setup, C++ build/run, frontend install/build/run, environment variables, mock mode, live mode, a full manual-control smoke test, an LLM-control smoke test, and known limitations. Run relevant C++/frontend/contract/fake-provider tests and at least one live integration scenario.
Do NOT: mark a feature complete because a static mock screen looks correct or because only unit tests pass.
Tests: documented commands run successfully on a clean setup; actual results and blocked tests are reported.
Exit: Another developer can start the project and reproduce the documented 3D + engine + LLM demonstration without Stitch or AI Studio open.

### Optional later workstreams

- Advanced scenarios and dynamic weather beyond the MVP
- More Blender assets and high-fidelity environments
- Research-grade consensus/task allocation
- Multi-provider LLM routing and advanced agent planning

Only expand these after the integrated browser + engine + LLM path passes the readiness gate.
