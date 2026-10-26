# HIVE — Visual & Interaction Design System

> **Revision — 2026-10-23:** The target simulator uses a browser client built with React, TypeScript, and Three.js. Google Stitch is the design tool; Google AI Studio may be used to generate a frontend prototype. Antigravity integrates the resulting source into the repository. The UI is one operator workspace with a dominant 3D world and surrounding telemetry/control panels.

## 1. Design Goal

HIVE should feel like a premium aerospace research simulator and mission-control digital twin, not a conventional game dashboard.

Visual references in spirit:

```text
mission control
+ aerospace telemetry
+ modern simulation tooling
+ scientific visualization
+ professional digital-twin software
```

The target should be achievable with a clean browser-based 3D scene and a restrained UI. Photorealistic rendering is not an MVP requirement.

## 2. Product Visual Hierarchy

Primary:

```text
3D simulation world
```

Secondary:

```text
mission status · swarm health · selected-drone detail
telemetry · coverage · events · command console
```

Tertiary:

```text
debug overlays · network details · performance counters
```

Avoid letting charts or decorative cards overwhelm the world view.

## 3. Stitch Design Brief and Main Screen

Use Google Stitch to define and iterate on a consistent interface before generating the React prototype. The primary screen should follow a layout similar to:

```text
┌─────────────────────────────────────────────────────────────────────┐
│ HIVE   SIM STATUS   ACTIVE DRONES   COVERAGE   LINK / LLM STATUS     │
├────────────────┬────────────────────────────────┬───────────────────┤
│ Mission /      │                                │ Swarm overview    │
│ Scenario       │                                │ and selected      │
│ Controls       │          3D WORLD               │ drone detail      │
│                │    drone swarm + terrain       │                   │
│ Fault controls │                                │ Metrics / Events  │
├────────────────┴────────────────────────────────┴───────────────────┤
│ Natural-language mission input · proposed actions · timeline/replay │
└─────────────────────────────────────────────────────────────────────┘
```

This is a responsive composition, not a rigid pixel-perfect layout. Desktop prioritizes a wide 3D viewport; smaller viewports collapse side panels into tabs/drawers and preserve core status and command access.

Required visible areas:

- **Top status bar:** simulation state, active drone count, coverage if available, connection state, and LLM provider status.
- **Left panel:** scenario selection, mission configuration, start/pause/resume/stop, safe spawn controls, and guarded fault controls.
- **Center viewport:** 3D terrain/world, drones, leader/fault markers, obstacles, target/mission regions, and optional overlays.
- **Right panel:** swarm statistics, selected drone detail, events/logs, and network/health information where implemented.
- **Bottom command/replay area:** natural-language input, confirmation preview, command result, and optional timeline controls.

Keep the command input visible and easy to use, but don't let it cover the most important portion of the 3D scene.

## 4. Visual Identity

Use a restrained dark mission-control theme as the initial visual direction, with clear contrast and limited accent colors. Use design tokens for colors, spacing, radius, typography, depth, chart colors, status colors, and focus state. Avoid scattering hardcoded colors across components.

Suggested semantic color roles (specific hex values should be finalized in Stitch):

- neutral/dark slate surfaces for the application frame
- light text with accessible contrast
- one primary cyan/blue accent for selection and neutral highlights
- green for healthy/confirmed/running states
- amber for caution and pending confirmation
- red for fault, rejection, or destructive actions
- purple or a separate restrained accent for LLM-originated suggestions, clearly distinguishable from authoritative engine status

Do not use color alone to communicate state; pair status color with label/icon/text.

## 5. Drone Visual Language

### Leader

Use a distinct but restrained marker: crown/ring/outline or clearly labeled leader status. The indicator must reflect engine state, not be inferred from visual proximity.

### Follower

Use the default drone model and a clear role badge in selected-drone detail. Optional formation links are an overlay.

### Faulted drone

Use an icon/marker, caution ring, and selected detail showing the actual fault state when available. Avoid making all drones glow brightly.

### Drone scale

Use consistent real-world relative proportions. At high swarm counts, replace detailed models with low-detail or instanced representations and show labels only for selected/nearby drones.

## 6. 3D World and Camera

Three.js renders the world from authoritative snapshots. The first release should use a lightweight procedural world with recognizable terrain, ground grid or map texture, buildings/obstacles, mission zones, and drone models. It should not require Blender assets to start.

Required camera behaviors for the staged implementation:

- Orbit around the scene and zoom
- Pan
- Reset/focus view
- Follow selected drone
- Follow leader where available
- Top-down/tactical view

Additional cinematic/free modes are optional and should not delay core telemetry/control integration. Camera movement is local presentation state and must not be sent as a simulation command.

## 7. Swarm Overlays

Optional overlays, each individually toggleable:

- communication links
- velocity vectors
- acceleration/target vectors
- formation offsets
- sensor field/cones
- collision and neighbor radius
- coverage grid/heatmap
- obstacle bounds
- fault markers

Use batched line/geometry buffers or other efficient rendering structures. Do not create a separate DOM node or a high-cost scene graph object for every vector/label per frame. Overlay data must come from C++ state or be explicitly identified as a presentation-only guide.

## 8. Trails

Trails communicate movement and recovery behavior. Support bounded history, configurable duration/opacity, and optional coloring by role/fault state. Use pooled/batched buffers and enforce a memory cap. Trail visualization must never change the agent's stored path.

## 9. Coverage Visualization

Use a spatial heatmap when the simulation exposes its coverage grid. The visual should distinguish uncovered, partially covered, and covered areas using a documented legend. Do not invent coverage values from visual proximity if the engine has not computed coverage.

## 10. Environments and Scenarios

The design system should support the following themes as scenario assets become available:

### Urban

Roads, building blocks, intersections, rooftop/ground zones, and representative street furniture.

### Industrial

Warehouses, towers, pipes, cranes, storage areas, and hazard zones.

### Search and rescue

Mountains, forests, rivers, damaged structures, debris, and rescue zones.

### Disaster

Collapsed structures, blocked roads, debris, and restrained smoke/fire effects where performance allows.

### Open/rural terrain

Clear visibility for testing formations, coverage, and large-scale motion.

The MVP should use simplified geometry. Higher fidelity can be added through optimized GLB/glTF assets exported from Blender. Scenario selection must change actual C++ configuration, not just the browser background.

## 11. Lighting, Weather, and Day/Night

Use lightweight directional lighting, ambient/environment lighting, restrained shadows, optional fog, and limited post-processing. Effects must be configurable and degrade gracefully on lower-end GPUs.

Weather has two distinct layers:

- **Simulation effect:** calculated by C++ (e.g., wind influences dynamics, fog may affect a sensor model, temperature may affect energy model).
- **Visual effect:** browser renderer displays the weather state provided by C++.

A control request that changes weather must be validated/applied by the engine; a local visual-only toggle must never pretend to alter simulation outcomes.

## 12. Console Sections

The same browser application should provide these modules as panels, tabs, or drawers:

```text
Overview
Swarm
Drone Detail
Scenario / Mission
Environment
Network
Fault Injection
LLM Mission Control
Replay
Metrics
Events / Logs
Performance / Debug
```

Panels should be data-driven and modular. Read-only panels consume the snapshot store; state-changing controls call the API/command layer and report success only after an acknowledgement.

## 13. Drone Detail Panel

Example fields, only when supported by engine telemetry:

```text
DRONE #17
Role             FOLLOWER
Leader           #4
State            AVOIDING
Battery          71%
Velocity         14.2 m/s
Altitude         84.2 m
Neighbors        7
Signal           93%
Last Beacon      42 ms
Fault            NONE
```

Missing or unimplemented values should be shown as `—` or `Unavailable`, not guessed.

## 14. LLM Mission-Control UX

The LLM panel should feel like a transparent control assistant, not an autonomous hidden operator.

Required interaction states:

1. **Input:** user enters natural language, such as “spawn 30 drones in the urban search scenario.”
2. **Interpreting:** show a short progress status without freezing the rest of the UI.
3. **Proposed action:** display the normalized tool name, important parameters, and any side effects.
4. **Confirmation:** required for destructive/high-impact commands according to policy.
5. **Execution:** show the real command/request ID and waiting status.
6. **Result:** accepted, rejected, partial, or failed, with details grounded in bridge/engine response.
7. **Explanation:** optional plain-language summary of actual telemetry/events; distinguish observed measurements from inference.

The UI must allow manual operation when LLM service is down. Never render an LLM suggestion as though the engine has already accepted it. Keep LLM-generated text visually distinct from authoritative engine status.

## 15. Fault Injection UX

Fault controls must clearly communicate risk. Examples include packet loss (0–100%), latency (0–1000 ms), duplicate rate, GPS noise, compass/sensor failure, motor failure, battery degradation, kill drone, and kill leader, where those controls exist in the backend.

- Use bounded inputs and clear units.
- Destructive actions require confirmation.
- Display when a control is unsupported or unavailable.
- Show the resulting authoritative event and measured impact when the engine reports them.

## 16. Replay UX

Provide recording status, play/pause, seek/timeline, speed control, and event markers when replay support is integrated. Make the source explicit: live, recorded snapshot playback, or deterministic re-simulation. Never imply that snapshot playback has re-executed the original algorithm.

## 17. Typography and Components

Prefer highly legible UI typography, compact labels, consistent numeric alignment, predictable spacing, and reusable component patterns. Use a scale for headings/body/labels/numeric telemetry. Avoid excessively tiny text to fit arbitrary amounts of information.

Core reusable components should include status badge, metric tile, telemetry row, tab/panel, button, dropdown, numeric input, confirmation modal, event row, drone list item, chart frame, command proposal card, connection banner, and empty/loading/error states.

## 18. Interaction Principles

- Never hide connection health.
- Keep start/pause/stop visible and make the current state obvious.
- Separate selecting a command from successfully applying it.
- Use confirmation for high-impact actions.
- Preserve operator context when a request fails.
- Clearly differentiate unavailable data, zero values, stale values, and errors.
- Support keyboard navigation and visible focus states.
- Use responsive layouts without sacrificing a usable 3D viewport.
- Keep panel animations subtle and avoid excessive blur/glass effects that reduce readability or performance.

## 19. Performance and Responsive Quality Checklist

- Use instanced/batched geometry for many drones and markers.
- Avoid one React/DOM node per drone for scene rendering.
- Bound trails, labels, event lists, and snapshot history.
- Avoid re-rendering the full application at every 20 Hz snapshot.
- Dispose WebGL geometries/materials/textures deliberately.
- Offer overlay toggles and low-detail mode.
- Handle device pixel ratio conservatively on lower-end devices.
- Test resizing, reconnects, missing assets, empty swarms, and high drone counts.
- Measure frontend FPS and memory in addition to backend simulation throughput.

## 20. Design Anti-Patterns

Avoid:

- cartoon-like drone models or arcade HUDs
- excessive neon, glows, holographic effects, and glass panels
- making a static screenshot-style mock look like live telemetry
- displaying invented metrics or unsupported control options
- allowing an LLM response to bypass confirmation/validation
- dashboards that obscure most of the 3D world
- high-poly assets that make the first release unusable on ordinary hardware
- one heavy visual object/component per drone per frame
- UI polish that conceals missing backend integration

## 21. Tool Handoff

**Stitch output:** approved screen design, component inventory, interaction states, tokens, and responsive rules.  
**AI Studio output:** reviewable React/TypeScript/Three.js source with mock-data adapters, not a deployed-only prototype.  
**Antigravity handoff:** source files, known dependencies, setup/build instructions, static screenshots/reference, and this design system. Antigravity should preserve the approved visual hierarchy while replacing mock-only data and controls with the real bridge/API, and should not regenerate the entire design without cause.
