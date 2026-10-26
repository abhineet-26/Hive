---
name: Aerospace Mission Twin
colors:
  surface: '#0e141c'
  surface-dim: '#0e141c'
  surface-bright: '#343a43'
  surface-container-lowest: '#090f16'
  surface-container-low: '#161c24'
  surface-container: '#1a2028'
  surface-container-high: '#242a33'
  surface-container-highest: '#2f353e'
  on-surface: '#dde3ee'
  on-surface-variant: '#bec8d1'
  inverse-surface: '#dde3ee'
  inverse-on-surface: '#2b313a'
  outline: '#88929a'
  outline-variant: '#3e484f'
  surface-tint: '#81cfff'
  primary: '#8ad2ff'
  on-primary: '#00344b'
  primary-container: '#45b9f4'
  on-primary-container: '#004764'
  inverse-primary: '#00658c'
  secondary: '#51dea3'
  on-secondary: '#003824'
  secondary-container: '#00b17a'
  on-secondary-container: '#003b26'
  tertiary: '#d2c1ff'
  on-tertiary: '#381a7b'
  tertiary-container: '#b9a0ff'
  on-tertiary-container: '#4a2f8d'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#c6e7ff'
  primary-fixed-dim: '#81cfff'
  on-primary-fixed: '#001e2d'
  on-primary-fixed-variant: '#004c6b'
  secondary-fixed: '#71fbbe'
  secondary-fixed-dim: '#51dea3'
  on-secondary-fixed: '#002113'
  on-secondary-fixed-variant: '#005236'
  tertiary-fixed: '#e8ddff'
  tertiary-fixed-dim: '#cfbdff'
  on-tertiary-fixed: '#21005d'
  on-tertiary-fixed-variant: '#4f3493'
  background: '#0e141c'
  on-background: '#dde3ee'
  surface-variant: '#2f353e'
  background-secondary: '#101925'
  surface-panel: '#151F2D'
  surface-elevated: '#1B2838'
  border-subtle: '#2A384A'
  text-primary: '#EAF1F8'
  text-secondary: '#9BAABD'
  status-warning: '#F5B84B'
  status-fault: '#F06B72'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.02em
  body-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  telemetry-numeric-lg:
    fontFamily: JetBrains Mono
    fontSize: 18px
    fontWeight: '500'
    lineHeight: 22px
    letterSpacing: -0.02em
  telemetry-numeric-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0.0em
  telemetry-numeric-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 14px
    letterSpacing: 0.01em
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 10px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.08em
  code-inline:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 14px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 0.75rem
  gutter-desktop: 1rem
  margin: 0.75rem
  margin-desktop: 1.25rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system establishes a high-fidelity digital twin command deck for autonomous multi-agent drone swarms. Rooted in real-world aerospace telemetry, scientific visualization, and robotics mission control, the aesthetic rejects recreational gaming flourishes, arcade HUDs, and vaporous sci-fi tropes in favor of strict technical precision, dense information clarity, and absolute cognitive efficiency.

The visual style blends **High-Precision Technical Minimalism** with **Instrument-Grade Glass & Structural Paneling**:
- **Utilitarian Discipline:** Crisp 1px structural framing, matte dark surfaces, and strict visual ergonomics maximize operator endurance during extended tactical and simulation cycles.
- **Dual Cognitive Tones:** Authoritative deterministic engine states (system metrics, telemetry snapshots, physics faults) are strictly partitioned from stochastic or advisory generative mechanisms (LLM agent proposals, natural language mission parsing).
- **Spatial Dominance:** The 3D simulation canvas maintains visual hegemony; peripheral telemetry panels, floating HUD chips, and action docks exist as restrained instrument tiers framing rather than obscuring the operational field.

## Colors

The palette is engineered specifically for low-light command center environments, establishing distinct functional tiers while protecting operator dark-adaptation and preventing visual fatigue.

### Core Swatches & Roles
- **Primary (`#45B9F4` — Aerospace Cyan):** Applied to active focal selections, viewport coordinate crosshairs, interactive primary controls, system connection heartbeats, and vector projections.
- **Secondary (`#36C990` — Emerald Green):** Denotes authoritative nominal simulation states, healthy agent nodes, validated telemetry snapshots, and fully synchronized nodes.
- **Tertiary (`#AB91F5` — Neural Violet):** Exclusively identifies LLM-generated guidance, speculative plan proposals, and AI-inferred suggestions. This tone must never be applied to ground-truth physics or authoritative simulation states.
- **Neutral (`#0B1119` — Deep Aerospace Slate):** The lowest layer canvas backing the Three.js viewport and canvas bounds.

### Semantic & Surface Infrastructure
- **Surface Stack:** Canvas base `#0B1119` transitions to structural backing `#101925`, standard panel tiles `#151F2D`, and elevated floating HUD layers `#1B2838`.
- **Structural Dividers (`#2A384A`):** Low-contrast 1px dividers establishing strict modular grid boundaries without harsh spatial clipping.
- **Status Hierarchy:** Critical faults (`#F06B72`), transient warnings and pending validations (`#F5B84B`), and nominal confirmations (`#36C990`). Color must always be reinforced by text tokens or status glyphs.

## Typography

The type system prioritizes structural ergonomics and tabular legibility across dense data matrices.

- **Primary Interface (`Inter`):** Clean, proportional, neutral sans-serif used for hierarchical navigation, scenario prompts, modal instructions, natural language inputs, and human-readable narratives.
- **Instrument Monospace (`JetBrains Mono`):** Applied across all telemetry matrices, agent node identifiers (`DRONE #04`), vector coordinates, tick timestamps, packet drop counters, and code blocks.
- **Tabular Lining:** All monospace and numerical readouts mandate tabular numerals (`font-variant-numeric: tabular-nums`) to prevent layout jittering during high-frequency snapshot streams (20 Hz+).
- **Case Rules:** Section banners, telemetry keys, unit badges, and engine status indicators enforce uppercase styling with spaced tracking (`0.08em`) via `label-caps`.

## Layout & Spacing

The workstation implements an operator console layout arranged in functional zones surrounding the central 3D viewport.

### Grid & Composition
- **Top Bar (44px fixed):** Global simulator state, active swarm headcount, spatial coverage, bridge ping, and LLM connection pulse.
- **Left Command Panel (300px fixed or collapsible drawer):** Scenario presets, simulation execution controllers, physics constraints, and fault injection matrices.
- **Center Canvas (Fluid stretch):** Dedicated Three.js WebGL viewport rendering world terrain, coordinate meshes, swarm spatial links, and spatial vectors.
- **Right Telemetry Panel (340px fixed or collapsible drawer):** Granular drone inspection inspector, packet link quality, and rolling event logs.
- **Bottom Mission Dock (Fluid center, max-w 880px):** Natural-language command console, AI validation review, and simulation timeline replay bar.

### Density Rules
Spacing follows a strict 4px base increment. Data grids and metrics strips utilize tight paddings (`space-xs` and `space-sm`) to maximize visible information density per vertical screen inch.

## Elevation & Depth

Visual hierarchy relies on structural tonal stacking, razor-thin framing, and restrained dark ambient drops. Holographic bright glows, intense backdrops, and heavy skeuomorphic extrusions are disallowed.

### Surface Tiers
- **Tier 0 (Base Canvas):** `#0B1119` — Backing for the interactive Three.js viewport and root layout.
- **Tier 1 (Structural Shell):** `#101925` with 1px border `#2A384A` — Fixed docking frames and lateral drawers.
- **Tier 2 (Telemetry & Control Cards):** `#151F2D` with 1px border `#2A384A` — Static content groupings, metrics tiles, and status lists.
- **Tier 3 (Floating HUD Overlays & Floating Panels):** `#1B2838` at 88% opacity, backed by `backdrop-filter: blur(8px)`, framed by 1px `#45B9F4` (at 20% opacity) and an ambient shadow `0 8px 24px -4px rgba(0, 0, 0, 0.65)`.
- **Tier 4 (Guarded Modals & Confirmations):** `#1B2838` with crisp 1px `#2A384A`, centered atop `#0B1119` darkened by a 70% black backdrop curtain.

## Shapes

The shape system expresses machined instrumentation and aerospace avionics:
- **Default Corner Radius:** 4px (`roundedness: 1`). Implemented uniformly across buttons, inputs, metrics blocks, and nested list items.
- **HUD Chips & Pills:** 9999px corner rounding is strictly reserved for transient floating status chips within the 3D viewport and engine phase badges.
- **Borders:** All structural boundaries, separator lines, and container splits utilize clean, non-rounded 1px strokes.

## Components

### Buttons & Interactive Controls
- **Primary Action (Run / Commit):** Solid `#45B9F4` fill, `#0B1119` high-contrast bold typography, 4px border radius. Hover: `#67C7F7`. Focus: 2px offset cyan focus-ring.
- **Authoritative Start / Sync:** `#36C990` solid fill with dark slate text for initiating live simulation operations.
- **Destructive / Fault Injection:** Dark `#151F2D` fill with 1px border `#F06B72` and `#F06B72` text. Armed or active fault states engage a solid `#F06B72` fill with white text.
- **Ghost / Tool Bar Triggers:** Transparent fill, 1px border `#2A384A`, `#9BAABD` text. Hover: `#1B2838` surface, `#EAF1F8` text.

### Telemetry Tiles & Data Rows
- **Metrics Cells:** Background `#151F2D`, 1px border `#2A384A`, containing a compact `label-caps` key at top, accompanied by a tabular `telemetry-numeric-lg` value and optional unit suffix.
- **Status Badges:** Compact inline element with a 6px status dot (`#36C990`, `#F5B84B`, `#F06B72`, or `#AB91F5`), uppercase status text, and low-opacity matching background tint.

### LLM Mission Control & Proposal Cards
- **Divergent Visual Boundary:** LLM panels feature a dedicated 1px border colored in `#AB91F5` at 35% opacity with a subtle `#AB91F5` top accent rule.
- **Proposal Confirmation Cards:** Rendered before parameter execution. Clearly partitions interpreted intent, parameter payload diffs, and an explicit dual "Approve & Transmit" vs. "Discard" choice.

### Input Fields & Sliders
- **Text & Numeric Inputs:** Solid `#101925` fill, 1px border `#2A384A`, `#EAF1F8` monospace text, 4px radius. Focus: border shifts to `#45B9F4`.
- **Fault Sliders (e.g., Latency, Packet Loss):** 4px thick `#2A384A` track, active segment filled with `#F5B84B` or `#F06B72`, and a 12px square or circular thumb.

### Viewport HUD & Viewport Controls
- **Floating Camera / Layer Dock:** Detached bottom/top toolbar floating over the WebGL canvas, constructed with `#1B2838` at 90% opacity, 1px border `#2A384A`, and 8px backdrop blur.