/**
 * HIVE Bridge Protocol v1 — TypeScript contract mirror of bridge/include/hive/HiveProtocol.hpp
 */

export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_WS_URL = 'ws://localhost:9002/ws';
export const DEFAULT_HEALTH_URL = 'http://localhost:9002/health';

export type BridgeConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'stale';
export type BridgeSimStatus = 'running' | 'paused' | 'stopped';
export type BridgeDataMode = 'MOCK' | 'LIVE';

export type BridgeCommandName =
  | 'play'
  | 'pause'
  | 'resume'
  | 'stop'
  | 'reset'
  | 'get_status'
  | 'spawn_drones'
  | 'spawn_drone'
  | 'remove_drone'
  | 'kill_leader'
  | 'kill_drone'
  | 'fail_motor'
  | 'fail_gps'
  | 'fail_sensors'
  | 'degrade_battery'
  | 'select_scenario'
  | 'set_formation'
  | 'set_speed'
  | 'inject_network_fault'
  | 'clear_faults'
  | 'replay_start'
  | 'replay_stop'
  | 'replay_clear'
  | 'replay_save'
  | 'set_weather'
  | 'set_sensor_config';

export interface BridgeDroneFaults {
  motorFailed: boolean;
  gpsFailed: boolean;
  sensorsFailed: boolean;
  batteryDegradeRate: number;
}

export interface BridgeDroneState {
  id: number;
  role: 'LEADER' | 'FOLLOWER';
  leaderId: number;
  /** C++ Z-up coordinates [x, y, z] in meters */
  position: [number, number, number];
  velocity: [number, number, number];
  acceleration: [number, number, number];
  orientation: [number, number, number];
  battery: number;
  state: 'IDLE' | 'AVOIDING' | 'FOLLOWING' | 'PATROLLING' | 'SEARCHING';
  isAlive: boolean;
  faults: BridgeDroneFaults;
  trail?: Array<[number, number, number]>;
}

export interface BridgeMetrics {
  activeDrones: number;
  collisions: number;
  messages: number;
  packetLoss: number;
  leaderChanges: number;
  averageBattery: number;
  coveragePercentage: number;
  resolvedCells?: number;
  totalCells?: number;
  averageTickDurationMs: number;
  averageRecoveryTimeMs: number;
  tickCount: number;
}

export interface BridgeEvent {
  id: string;
  tick: number;
  timestamp: string;
  severity: 'INFO' | 'WARN' | 'CRIT' | 'DEBUG' | 'TRACE';
  subsystem: 'SIM-CORE' | 'MESH-UDP' | 'RAFT-P2P' | 'LLM-GATE' | 'GPWS-FAILSAFE';
  nodeId: string;
  message: string;
}

export interface BridgeFault {
  id: string;
  category: 'Network' | 'Leader' | 'Sensor' | 'Actuator';
  target: string;
  parameter: string;
  status: 'ACTIVE' | 'RESOLVED';
  droneId?: number;
}

export interface BridgeNetworkFault {
  latencyMs: number;
  packetLossPercent: number;
  duplicateRatePercent?: number;
  blackout?: boolean;
}

export interface BridgeReplayStatus {
  recording: boolean;
  frameCount: number;
  latestTick: number;
}

export interface BridgeWeatherState {
  condition: 'clear' | 'rainy' | 'foggy';
  wind: [number, number, number];
  visibilityMeters: number;
  dragMultiplier: number;
  batteryMultiplier: number;
  isNight: boolean;
}

export interface BridgeSensorConfig {
  gpsNoise: number;
  imuNoise: number;
  compassNoise: number;
  barometerNoise: number;
  lidarRange: number;
  cameraRange: number;
}

export interface BridgeSnapshot {
  version: typeof PROTOCOL_VERSION;
  type: 'snapshot';
  simulationTick: number;
  simulationTimeSeconds: number;
  status: BridgeSimStatus;
  scenarioId: string;
  formation?: string;
  speedMultiplier?: number;
  networkFault?: BridgeNetworkFault;
  replay?: BridgeReplayStatus;
  weather?: BridgeWeatherState;
  sensorConfig?: BridgeSensorConfig;
  drones: BridgeDroneState[];
  metrics: BridgeMetrics;
  events: BridgeEvent[];
  faults: BridgeFault[];
}

export interface BridgeControlCommand {
  version: typeof PROTOCOL_VERSION;
  type: 'control_command';
  requestId: string;
  command: BridgeCommandName;
  payload: Record<string, unknown>;
}

export interface BridgeProtocolError {
  code: string;
  message: string;
}

export interface BridgeCommandResult {
  version: typeof PROTOCOL_VERSION;
  type: 'command_result';
  requestId: string;
  command: string;
  status: 'accepted' | 'rejected';
  error: BridgeProtocolError | null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidWeatherState(value: unknown): value is BridgeWeatherState {
  if (!value || typeof value !== 'object') return false;
  const w = value as Record<string, unknown>;
  const validCondition = w.condition === 'clear' || w.condition === 'rainy' || w.condition === 'foggy';
  const validWind =
    Array.isArray(w.wind) &&
    w.wind.length === 3 &&
    isFiniteNumber(w.wind[0]) &&
    isFiniteNumber(w.wind[1]) &&
    isFiniteNumber(w.wind[2]);
  return (
    validCondition &&
    validWind &&
    isFiniteNumber(w.visibilityMeters) &&
    isFiniteNumber(w.dragMultiplier) &&
    isFiniteNumber(w.batteryMultiplier) &&
    typeof w.isNight === 'boolean'
  );
}

function isValidSensorConfig(value: unknown): value is BridgeSensorConfig {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    isFiniteNumber(s.gpsNoise) &&
    isFiniteNumber(s.imuNoise) &&
    isFiniteNumber(s.compassNoise) &&
    isFiniteNumber(s.barometerNoise) &&
    isFiniteNumber(s.lidarRange) &&
    isFiniteNumber(s.cameraRange)
  );
}

export function isValidBridgeSnapshot(value: unknown): value is BridgeSnapshot {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (v.weather !== undefined && !isValidWeatherState(v.weather)) return false;
  if (v.sensorConfig !== undefined && !isValidSensorConfig(v.sensorConfig)) return false;
  return (
    v.version === PROTOCOL_VERSION &&
    v.type === 'snapshot' &&
    typeof v.simulationTick === 'number' &&
    typeof v.simulationTimeSeconds === 'number' &&
    typeof v.status === 'string' &&
    Array.isArray(v.drones) &&
    !!v.metrics && typeof v.metrics === 'object' &&
    Array.isArray(v.events) &&
    Array.isArray(v.faults)
  );
}

export function isValidCommandResult(value: unknown): value is BridgeCommandResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === PROTOCOL_VERSION &&
    v.type === 'command_result' &&
    typeof v.requestId === 'string' &&
    typeof v.command === 'string' &&
    (v.status === 'accepted' || v.status === 'rejected')
  );
}
