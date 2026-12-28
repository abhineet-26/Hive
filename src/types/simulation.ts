/**
 * HIVE Simulation Engine & Telemetry Type Definitions
 * Based on HIVE_ARCHITECTURE.md, HIVE_RULES.md, and HIVE_PRD.md
 */

export type DroneRole = 'LEADER' | 'FOLLOWER' | 'CANDIDATE';
export type DroneBehaviorState = 'FORMATION_HOLD' | 'TRACKING' | 'SEEKING' | 'AVOIDING' | 'HOVERING' | 'RETURNING' | 'FAULTED';
export type ScenarioId = 'GRID-07' | 'IND-TF3' | 'VAL-B9' | 'MAR-16' | 'BENCH-01';
export type FormationTopology = 'Hexagonal Lattice' | 'Linear Perimeter' | 'Concentric Vortex' | 'Column Tactical';
export type CameraMode =
  | 'ORBIT_FREE'
  | 'FREE_VIEW'
  | 'FOLLOW_SELECTED'
  | 'FOLLOW_LEADER'
  | 'TOP_DOWN'
  | 'SIDE_PROFILE'
  | 'ISOMETRIC'
  | 'CHASE_CAM';

export type WeatherCondition = 'clear' | 'rainy' | 'foggy';

export interface Vec3D {
  x: number;
  y: number;
  z: number;
}

export interface DroneState {
  id: number;
  role: DroneRole;
  state: DroneBehaviorState;
  position: Vec3D;
  velocity: Vec3D;
  acceleration: Vec3D;
  heading: number; // radians
  pitch: number;
  roll: number;
  altitude: number; // AGL in meters
  battery: number; // 0 - 100%
  temperature: number; // Celsius
  leaderId: number;
  neighborsCount: number;
  neighborIds: number[];
  signalRssi: number; // dBm e.g. -38
  packetLoss: number; // %
  lastBeaconTime: number;
  trail: Vec3D[];
  isFaulted: boolean;
  faultType?: string;
  targetOffset: Vec3D;
  speed: number;
}

export interface ObstacleObject {
  id: string;
  name: string;
  type: 'box' | 'cylinder' | 'tower' | 'crane';
  position: Vec3D;
  size: Vec3D;
  radius?: number;
  repulsionBuffer: number;
  hazardColor: string;
  style?: 'glass_skyscraper' | 'stepped_deco' | 'helipad_commercial' | 'beveled_tower' | 'cylindrical_rotunda' | 'twin_tower_north' | 'twin_tower_south' | 'storage_tank' | 'wind_turbine' | 'granite_peak' | string;
  architecture?: string;
}

export interface ScenarioConfig {
  id: ScenarioId;
  name: string;
  code: string;
  description: string;
  bounds: Vec3D; // X, Y (height), Z
  obstaclesCount: number;
  difficulty: string;
  rfQuality: string;
  terrainType: 'urban' | 'industrial' | 'mountain' | 'marine' | 'tactical';
  windSpeed: number; // m/s
  windBearing: number; // degrees
  fogDensity: number;
  precipitation: 'DRY' | 'LIGHT' | 'DOWNPOUR';
  ambientLux: number;
}

export interface SwarmMetrics {
  activeCount: number;
  totalCount: number;
  collisionCount: number;
  nearMissesCount: number;
  coverageRatio: number; // 0 - 100%
  resolvedCells: number;
  totalCells: number;
  avgBattery: number;
  avgVelocity: number;
  avgAltitude: number;
  packetLossRate: number;
  p2pJitterMs: number;
  swarmCommRateMsgSec: number;
  tickDurationMs: number;
  leaderReelections: number;
  currentLeaderId: number;
}

export interface SimEvent {
  id: string;
  tick: number;
  timestamp: string;
  severity: 'INFO' | 'WARN' | 'CRIT' | 'DEBUG' | 'TRACE';
  subsystem: 'SIM-CORE' | 'MESH-UDP' | 'RAFT-P2P' | 'LLM-GATE' | 'GPWS-FAILSAFE';
  nodeId: string;
  message: string;
  latencyMs: number;
  droneId?: number;
}

export interface InjectedFault {
  id: string;
  category: 'Network' | 'Leader' | 'Sensor' | 'Actuator';
  target: string;
  parameter: string;
  timeActiveSeconds: number;
  swarmImpact: string;
  status: 'ACTIVE' | 'RESOLVED';
  droneId?: number;
}

export interface MissionProposal {
  tool: string;
  command?: string;
  parameters: Record<string, any>;
  confidence: number;
  summary: string;
  auditChecks: string[];
  requiresOperatorConfirmation: boolean;
  readOnly?: boolean;
  rawTimestamp?: string;
  requestId?: string;
  source?: string;
  status?: 'AWAITING_AUTHORIZATION' | 'EXECUTING' | 'COMMITTED' | 'REJECTED' | 'DISCARDED';
}

export interface SimulationControlState {
  isRunning: boolean;
  timeDilation: number; // 0.5x, 1.0x, 2.0x, 5.0x
  targetDroneCount: number;
  activeScenarioId: ScenarioId;
  topology: FormationTopology;
  commRadius: number; // default 60m
  maxVelocity: number; // default 25m/s
  avoidBuffer: number; // default 4.8m
  showTrails: boolean;
  showLinks: boolean;
  showDropLines: boolean;
  showCoverage: boolean;
  showObstacleBounds: boolean;
  showProximitySpheres: boolean;
  weather: WeatherCondition;
  cameraMode: CameraMode;
  selectedDroneId: number | null;
  viewportView: '3D WORLD' | 'SPLIT' | 'TACTICAL';
}
