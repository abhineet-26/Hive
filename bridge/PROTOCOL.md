# HIVE Bridge Protocol Contract (v1)

Canonical endpoint:
- WebSocket: `ws://localhost:9002/ws`
- HTTP Health: `GET http://localhost:9002/health`

Protocol version: `1` (`hive::PROTOCOL_VERSION`).

Every WebSocket message is a JSON object containing `"version": 1` and a distinct `"type"`.

## 1. Server → Client: `snapshot`

Published periodically by `hive_server` (~20 Hz target) with authoritative C++ simulation state.

```json
{
  "version": 1,
  "type": "snapshot",
  "simulationTick": 1200,
  "simulationTimeSeconds": 60.0,
  "status": "running",
  "scenarioId": "GRID-07",
  "formation": "HEXAGONAL_LATTICE",
  "speedMultiplier": 1.0,
  "networkFault": {
    "latencyMs": 0.0,
    "packetLossPercent": 0.0,
    "duplicateRatePercent": 0.0,
    "blackout": false
  },
  "replay": { "recording": true, "frameCount": 120, "latestTick": 1200 },
  "weather": {
    "condition": "clear",
    "wind": [0.0, 0.0, 0.0],
    "visibilityMeters": 1000.0,
    "dragMultiplier": 1.0,
    "batteryMultiplier": 1.0,
    "isNight": false
  },
  "sensorConfig": {
    "gpsNoise": 1.5,
    "imuNoise": 0.2,
    "compassNoise": 0.05,
    "barometerNoise": 0.5,
    "lidarRange": 100.0,
    "cameraRange": 200.0
  },
  "drones": [
    {
      "id": 1,
      "role": "LEADER",
      "leaderId": 1,
      "position": [10.0, 12.0, 25.0],
      "velocity": [1.5, 0.2, 0.0],
      "acceleration": [0.0, 0.0, 0.0],
      "orientation": [0.0, 0.0, 0.1],
      "battery": 98.4,
      "state": "FOLLOWING",
      "isAlive": true,
      "faults": {
        "motorFailed": false,
        "gpsFailed": false,
        "sensorsFailed": false,
        "batteryDegradeRate": 1.0
      },
      "trail": [[9.0, 11.8, 25.0], [10.0, 12.0, 25.0]]
    }
  ],
  "metrics": {
    "activeDrones": 16,
    "collisions": 0,
    "messages": 0,
    "packetLoss": 0,
    "leaderChanges": 1,
    "averageBattery": 98.4,
    "coveragePercentage": 0.16,
    "resolvedCells": 3,
    "totalCells": 1600,
    "averageTickDurationMs": 0.12,
    "averageRecoveryTimeMs": 0.0,
    "tickCount": 1200
  },
  "events": [
    {
      "id": "EVT-1",
      "tick": 1200,
      "timestamp": "2026-12-28T13:30:00Z",
      "severity": "INFO",
      "subsystem": "SIM-CORE",
      "nodeId": "HOST-DAEMON",
      "message": "Bridge started"
    }
  ],
  "faults": [
    {
      "id": "FLT-1",
      "category": "Leader",
      "target": "Drone #1",
      "parameter": "killed",
      "status": "ACTIVE",
      "droneId": 1
    }
  ]
}
```

### Coordinate Convention
- C++ `Vec3` uses **Z-up** meters (`x`, `y` horizontal plane, `z` altitude).
- Three.js uses **Y-up** meters. The browser transport (`src/transport/hiveBridgeClient.ts` / `engine.ts`) performs the single conversion `(x, y, z) -> (x, z, y)`.

## 2. Client → Server: `control_command`

```json
{
  "version": 1,
  "type": "control_command",
  "requestId": "req-1234",
  "command": "spawn_drones",
  "payload": { "count": 8 }
}
```

### Allow-listed Commands & Payload Bounds

| Command | Payload schema | Notes |
|---|---|---|
| `play` | `{}` | Resume/start simulation ticks |
| `pause` | `{}` | Pause simulation ticks |
| `resume` | `{}` | Alias for `play` |
| `stop` | `{}` | Request clean server shutdown |
| `reset` | `{ count?: int 1..250 }` | Reinitialize swarm (default keeps current count) |
| `get_status` | `{}` | Triggers immediate snapshot push |
| `spawn_drones` | `{ count: int 1..250 }` | Add N drones (accepts legacy `spawn_drone` with default `count: 1`) |
| `remove_drone` | `{ droneId?: uint32 }` | Remove specified drone or last drone |
| `select_scenario` | `{ scenarioId: "GRID-07" \| "IND-TF3" \| "VAL-B9" \| "MAR-16" \| "BENCH-01" }` | Rebuild C++ `Environment` bounds & obstacles |
| `set_formation` | `{ formation: "HEXAGONAL_LATTICE" \| "LINEAR_PERIMETER" \| "CONCENTRIC_VORTEX" \| "COLUMN_TACTICAL", spacing?: number 4..40 }` | Update agent formation waypoints |
| `set_speed` | `{ multiplier: number 0.25..5.0 }` | Scale simulation timestep multiplier |
| `set_weather` | `{ condition: "clear" \| "rainy" \| "foggy", windX?: number -30..30, windY?: number -30..30, windZ?: number -30..30, isNight?: boolean }` | Apply weather preset (preserving `isNight` if omitted) and optional wind overrides |
| `set_sensor_config` | `{ gpsNoise?: 0..50, imuNoise?: 0..10, compassNoise?: 0..1.5, barometerNoise?: 0..20, lidarRange?: 5..500, cameraRange?: 5..500 }` | Partially update active sensor noise and range settings (`INVALID_PAYLOAD` on invalid types or out-of-range values) |
| `kill_leader` | `{}` | Kill current leader agent |
| `kill_drone` | `{ droneId?: uint32 }` | Kill specified drone or last alive drone |
| `fail_motor` | `{ droneId?: uint32 }` | Trigger motor failure |
| `fail_gps` | `{ droneId?: uint32 }` | Trigger GPS failure |
| `fail_sensors` | `{ droneId?: uint32 }` | Trigger sensor failure |
| `degrade_battery` | `{ droneId?: uint32, multiplier: double 0.1..50.0 }` | Increase/adjust battery drain rate |
| `inject_network_fault` | `{ packetLossPercent?: 0..100, latencyMs?: 0..1000, duplicateRatePercent?: 0..100, blackout?: boolean }` | Configure swarm network fault profile |
| `clear_faults` | `{}` | Clear faults & restore agent flags |
| `replay_start` | `{}` | Enable C++ `ReplayRecorder` |
| `replay_stop` | `{}` | Pause C++ `ReplayRecorder` |
| `replay_clear` | `{}` | Clear buffered frames, events, and commands in `ReplayRecorder` |
| `replay_save` | `{ filename?: string }` | Save HIVE-REC v2 JSON to `/tmp/hive_replays/` (safe basename matching `[a-zA-Z0-9_.-]`, max 64 chars, no `..` or slashes) |

### HIVE-REC v2 Replay Format

`replay_save` writes a versioned HIVE-REC v2 JSON object containing:
- `version`: `2`
- `mode`: `"recorded_snapshot_playback"`
- `seed`: simulation RNG seed
- `dt`: simulation timestep in seconds
- `scenarioId`: active scenario identifier
- `events`: recorded event markers (`tick`, `timestamp`, `severity`, `message`)
- `commands`: recorded control commands (`tick`, `timestamp`, `requestId`, `command`, `payload`)
- `frames`: recorded snapshot frames (`tick`, `timestamp`, `drones`)

## 3. Server → Client: `command_result`

Every received frame (valid or invalid) yields an explicit response:

```json
{
  "version": 1,
  "type": "command_result",
  "requestId": "req-1234",
  "command": "spawn_drones",
  "status": "accepted",
  "error": null
}
```

On rejection:

```json
{
  "version": 1,
  "type": "command_result",
  "requestId": "req-1234",
  "command": "spawn_drones",
  "status": "rejected",
  "error": {
    "code": "OUT_OF_RANGE",
    "message": "payload.count must be between 1 and 250"
  }
}
```

Error codes:
- `INVALID_JSON`
- `UNSUPPORTED_VERSION`
- `INVALID_TYPE`
- `MISSING_REQUEST_ID`
- `UNKNOWN_COMMAND`
- `INVALID_PAYLOAD`
- `OUT_OF_RANGE`
- `EXECUTION_FAILED`
