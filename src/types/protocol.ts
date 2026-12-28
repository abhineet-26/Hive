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
  | 'replay_save';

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

export function isValidBridgeSnapshot(value: unknown): value is BridgeSnapshot {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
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
