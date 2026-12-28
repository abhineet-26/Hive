import {
  DroneState,
  DroneBehaviorState,
  FormationTopology,
  ObstacleObject,
  SimEvent,
  SwarmMetrics,
  Vec3D,
  InjectedFault
} from '../types/simulation';
import {
  BridgeConnectionStatus,
  BridgeDataMode,
  BridgeDroneState,
  BridgeNetworkFault,
  BridgeSensorConfig,
  BridgeSnapshot,
  BridgeWeatherState
} from '../types/protocol';
import { generateScenarioObstacles, SCENARIO_CATALOG } from './scenarios';

function mapCppBehaviorState(
  state: BridgeDroneState['state'],
  isAlive: boolean,
  hasFault: boolean
): DroneBehaviorState {
  if (!isAlive || hasFault) return 'FAULTED';
  switch (state) {
    case 'AVOIDING':   return 'AVOIDING';
    case 'FOLLOWING':  return 'FORMATION_HOLD';
    case 'PATROLLING': return 'TRACKING';
    case 'SEARCHING':  return 'SEEKING';
    case 'IDLE':
    default:           return 'HOVERING';
  }
}

export class HiveSimulationEngine {
  public dataMode: BridgeDataMode = 'MOCK';
  public connectionStatus: BridgeConnectionStatus = 'disconnected';
  public replayStatus: { recording: boolean; frameCount: number; latestTick: number } = {
    recording: true,
    frameCount: 0,
    latestTick: 0
  };
  public networkFault: BridgeNetworkFault = {
    latencyMs: 0,
    packetLossPercent: 0,
    duplicateRatePercent: 0,
    blackout: false
  };
  public weatherState: BridgeWeatherState = {
    condition: 'clear',
    wind: [0, 0, 0],
    visibilityMeters: 1000,
    dragMultiplier: 1.0,
    batteryMultiplier: 1.0,
    isNight: false
  };
  public sensorConfig: BridgeSensorConfig = {
    gpsNoise: 1.5,
    imuNoise: 0.2,
    compassNoise: 0.05,
    barometerNoise: 0.5,
    lidarRange: 100,
    cameraRange: 200
  };
  public recoveryTimeMs: number = 0;
  private liveMetrics: SwarmMetrics | null = null;
  private lastRecordedLiveTick = -1;
  public drones: DroneState[] = [];
  public obstacles: ObstacleObject[] = [];
  public events: SimEvent[] = [];
  public activeFaults: InjectedFault[] = [];
  public currentLeaderId: number = 1;
  public tickCount: number = 868;
  public simTimeSeconds: number = 868.4;
  public isRunning: boolean = true;
  public timeDilation: number = 1.0;
  public activeScenarioId: string = 'GRID-07';
  public topology: FormationTopology = 'Hexagonal Lattice';
  public targetDroneCount: number = 64;
  public cameraTelemetry: {
    pos: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
  } = {
    pos: { x: 220, y: 260, z: 320 },
    target: { x: 0, y: 45, z: 0 },
  };

  // Coverage grid: 40x40 = 1600 cells
  public coverageGrid: Uint8Array = new Uint8Array(1600);
  public resolvedCellsCount: number = 1254;

  // History buffer for Replay (sampled every 10 ticks)
  public replayFrames: Array<{
    tick: number;
    simTime: number;
    drones: Array<{ id: number; pos: Vec3D; vel: Vec3D; battery: number; role: string; state: string }>;
    metrics: SwarmMetrics;
    leaderId: number;
  }> = [];

  // Listeners
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.initScenario('GRID-07');
    this.initDrones(64);
    this.seedInitialEvents();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public notify() {
    this.listeners.forEach((fn) => fn());
  }

  public setFormationTopology(topology: FormationTopology) {
    this.topology = topology;
    this.drones.forEach((d) => {
      d.targetOffset = this.computeFormationOffset(d.id, topology);
    });
    this.addEvent('INFO', 'SIM-CORE', 'HOST-DAEMON', `Formation topology changed to ${topology}`);
    this.notify();
  }

  public initScenario(scenarioId: string) {
    this.activeScenarioId = scenarioId;
    this.obstacles = generateScenarioObstacles(scenarioId);
    
    // Smoothly adapt drone altitudes to match new terrain profile
    for (const d of this.drones) {
      if (scenarioId === 'GRID-07') {
        // Low canyon corridor altitude: 20m - 28m between skyscrapers
        d.position.y = 20.0 + ((d.id * 3) % 8);
      } else if (scenarioId === 'VAL-B9') {
        // Alpine mountain clearing altitude: 55m - 75m
        d.position.y = Math.max(55.0, d.position.y);
      } else {
        d.position.y = 24.0 + ((d.id * 2) % 6);
      }
      d.altitude = d.position.y;
      d.velocity.y = 0;
    }

    this.addEvent('INFO', 'SIM-CORE', 'HOST-DAEMON', `Mission corridor loaded: ${scenarioId} with ${this.obstacles.length} collision hulls.`);
    this.notify();
  }

  public initDrones(count: number) {
    this.targetDroneCount = count;
    this.drones = [];
    const radius = 180;

    for (let i = 1; i <= count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = 30 + ((i * 17) % (radius - 30));
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      // Low tactical canyon altitude: 18m to 28m (flying between buildings)
      const py = 18.0 + ((i * 3) % 10);

      const isLeader = i === 1;
      const offset = this.computeFormationOffset(i, this.topology);

      this.drones.push({
        id: i,
        role: isLeader ? 'LEADER' : 'FOLLOWER',
        state: isLeader ? 'TRACKING' : 'FORMATION_HOLD',
        position: { x: px, y: py, z: pz },
        velocity: { x: 0, y: 0, z: 0 },
        acceleration: { x: 0, y: 0, z: 0 },
        heading: angle + Math.PI / 2,
        pitch: 0,
        roll: 0,
        altitude: py,
        battery: Math.max(45, 96 - ((i * 7) % 35)),
        temperature: 36.5 + ((i * 3) % 6),
        leaderId: 1,
        neighborsCount: 7,
        neighborIds: [],
        signalRssi: -38 - ((i * 2) % 24),
        packetLoss: 0.04,
        lastBeaconTime: Date.now(),
        trail: [{ x: px, y: py, z: pz }],
        isFaulted: false,
        targetOffset: offset,
        speed: 13.8
      });
    }

    this.currentLeaderId = 1;
    this.updateNeighborGraph();
  }

  private computeFormationOffset(droneId: number, topology: FormationTopology): Vec3D {
    if (droneId === 1) return { x: 0, y: 0, z: 0 };
    const spacing = 15.0;

    if (topology === 'Hexagonal Lattice') {
      const ring = Math.floor(Math.sqrt((droneId - 1) / 3));
      const posInRing = droneId - 1 - 3 * ring * ring;
      const angle = ((posInRing / Math.max(1, 6 * ring)) * Math.PI * 2) || (droneId * 0.5);
      return {
        x: Math.cos(angle) * ring * spacing,
        y: ((droneId % 3) - 1) * 1.5,
        z: Math.sin(angle) * ring * spacing
      };
    } else if (topology === 'Linear Perimeter') {
      const idx = droneId - 1;
      return {
        x: ((idx % 8) - 3.5) * spacing,
        y: 0,
        z: (Math.floor(idx / 8) - 3.5) * spacing
      };
    } else if (topology === 'Concentric Vortex') {
      const r = (droneId % 4 + 1) * 22;
      const theta = (droneId * 0.4);
      return {
        x: Math.cos(theta) * r,
        y: Math.sin(theta) * 3,
        z: Math.sin(theta) * r
      };
    } else {
      // Column Tactical
      const col = droneId % 4;
      const row = Math.floor(droneId / 4);
      return {
        x: (col - 1.5) * 18,
        y: 0,
        z: (row - 8) * 18
      };
    }
  }

  public setTopology(newTopology: FormationTopology) {
    this.topology = newTopology;
    this.drones.forEach((d) => {
      d.targetOffset = this.computeFormationOffset(d.id, newTopology);
    });
    this.addEvent('INFO', 'SIM-CORE', 'LEADER-01', `Swarm formation topology updated to ${newTopology} (spacing 15.0m).`);
    this.notify();
  }

  private computeObstacleAvoidance(pos: Vec3D, vel: Vec3D): { ax: number; ay: number; az: number; isAvoiding: boolean } {
    let ax = 0;
    let ay = 0;
    let az = 0;
    let isAvoiding = false;

    for (const obs of this.obstacles) {
      const buffer = obs.repulsionBuffer || 12.0;

      if (obs.type === 'cylinder' || obs.radius) {
        const rad = (obs.radius || obs.size.x / 2);
        const totalRad = rad + buffer;
        const dx = pos.x - obs.position.x;
        const dz = pos.z - obs.position.z;
        const distSq = dx * dx + dz * dz;
        const topY = obs.position.y + obs.size.y / 2;

        if (distSq < totalRad * totalRad && pos.y < topY + 4.0) {
          const dist = Math.sqrt(distSq) || 0.1;
          const penetration = totalRad - dist;
          const repForce = Math.min(80.0, Math.pow(penetration / buffer, 1.6) * 60.0);
          const nx = dx / dist;
          const nz = dz / dist;

          ax += nx * repForce;
          az += nz * repForce;

          // Tangential sliding corridor force
          const tangentX = -nz;
          const tangentZ = nx;
          const dot = vel.x * tangentX + vel.z * tangentZ;
          const sign = dot >= 0 ? 1 : -1;
          ax += tangentX * sign * repForce * 0.4;
          az += tangentZ * sign * repForce * 0.4;

          isAvoiding = true;
        }
      } else {
        // Box obstacle (Skyscraper or urban building hull)
        const halfW = obs.size.x / 2;
        const halfD = obs.size.z / 2;
        const topY = obs.position.y + obs.size.y / 2;

        const minX = obs.position.x - halfW;
        const maxX = obs.position.x + halfW;
        const minZ = obs.position.z - halfD;
        const maxZ = obs.position.z + halfD;

        const clampX = Math.max(minX, Math.min(pos.x, maxX));
        const clampZ = Math.max(minZ, Math.min(pos.z, maxZ));

        const dx = pos.x - clampX;
        const dz = pos.z - clampZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < buffer * buffer && pos.y < topY + 3.0) {
          const dist = Math.sqrt(distSq);
          const penetration = buffer - dist;
          const repForce = Math.min(90.0, Math.pow(penetration / buffer, 1.8) * 70.0);

          let nx = dist > 0.05 ? dx / dist : 0;
          let nz = dist > 0.05 ? dz / dist : 0;

          if (dist <= 0.05) {
            // Inside bounding footprint: push towards closest facade edge
            const dLeft = Math.abs(pos.x - minX);
            const dRight = Math.abs(pos.x - maxX);
            const dBack = Math.abs(pos.z - minZ);
            const dFront = Math.abs(pos.z - maxZ);
            const minEdge = Math.min(dLeft, dRight, dBack, dFront);
            if (minEdge === dLeft) { nx = -1; nz = 0; }
            else if (minEdge === dRight) { nx = 1; nz = 0; }
            else if (minEdge === dBack) { nx = 0; nz = -1; }
            else { nx = 0; nz = 1; }
          }

          ax += nx * repForce;
          az += nz * repForce;

          // Tangential sliding force to glide along building street corridors
          const tangentX = -nz;
          const tangentZ = nx;
          const dot = vel.x * tangentX + vel.z * tangentZ;
          const sign = dot >= 0 ? 1 : -1;
          ax += tangentX * sign * repForce * 0.35;
          az += tangentZ * sign * repForce * 0.35;

          isAvoiding = true;
        }
      }
    }

    return { ax, ay, az, isAvoiding };
  }

  // Authoritative RK4 Step Loop (disabled while LIVE C++ bridge snapshots are active)
  public step(dtSeconds: number = 0.05) {
    if (this.dataMode === 'LIVE') return;
    if (!this.isRunning) return;

    const dt = dtSeconds * this.timeDilation;
    this.tickCount++;
    this.simTimeSeconds += dt;

    // Leader waypoint navigation (low altitude between buildings in urban corridor)
    const leader = this.drones.find((d) => d.id === this.currentLeaderId && !d.isFaulted);
    let leaderPos: Vec3D = { x: 0, y: 24, z: 0 };

    if (leader) {
      const isUrban = this.activeScenarioId === 'GRID-07';
      const t = this.simTimeSeconds * (isUrban ? 0.065 : 0.08);

      // Low altitude flight between buildings: 20m - 28m altitude
      const targetX = isUrban ? (Math.sin(t) * 140 + Math.sin(t * 3) * 35) : (Math.sin(t) * 180 + Math.cos(t * 0.5) * 60);
      const targetZ = isUrban ? (Math.cos(t) * 140 + Math.cos(t * 2) * 35) : (Math.cos(t) * 180 + Math.sin(t * 0.5) * 40);
      const targetY = isUrban ? (22.0 + Math.sin(t * 1.5) * 4.0) : (this.activeScenarioId === 'VAL-B9' ? 58.0 + Math.sin(t * 2) * 8.0 : 25.0 + Math.sin(t * 2) * 3.0);

      // Leader steering
      const dx = targetX - leader.position.x;
      const dz = targetZ - leader.position.z;
      const dy = targetY - leader.position.y;
      const dist = Math.sqrt(dx * dx + dz * dz + dy * dy);

      if (dist > 0.1) {
        leader.velocity.x += (dx / dist) * 18.0 * dt;
        leader.velocity.z += (dz / dist) * 18.0 * dt;
        leader.velocity.y += (dy / dist) * 12.0 * dt;
      }

      // Leader Building Obstacle Avoidance
      const obsForces = this.computeObstacleAvoidance(leader.position, leader.velocity);
      leader.velocity.x += obsForces.ax * dt;
      leader.velocity.y += obsForces.ay * dt;
      leader.velocity.z += obsForces.az * dt;

      this.clampKinematics(leader, dt);
      leaderPos = { ...leader.position };
      leader.state = obsForces.isAvoiding ? 'AVOIDING' : 'TRACKING';
      leader.role = 'LEADER';
    } else {
      // Leader is missing or faulted! Trigger election if not done
      this.handleLeaderLoss();
    }

    // Step Followers
    for (const drone of this.drones) {
      if (drone.id === this.currentLeaderId && !drone.isFaulted) continue;

      if (drone.isFaulted) {
        // Degraded or falling drone physics
        drone.state = 'FAULTED';
        drone.velocity.y -= 9.8 * dt * 0.3; // slow descent or drift
        drone.velocity.x *= 0.95;
        drone.velocity.z *= 0.95;
        drone.position.x += drone.velocity.x * dt;
        drone.position.y = Math.max(2.0, drone.position.y + drone.velocity.y * dt);
        drone.position.z += drone.velocity.z * dt;
        drone.altitude = drone.position.y;
        continue;
      }

      // Compute desired target based on leader position + formation offset
      const minY = this.activeScenarioId === 'VAL-B9' ? 42.0 : 14.0;
      const maxY = this.activeScenarioId === 'VAL-B9' ? 180.0 : (this.activeScenarioId === 'GRID-07' ? 42.0 : 250.0);
      const targetPos: Vec3D = {
        x: leaderPos.x + drone.targetOffset.x,
        y: Math.max(minY, Math.min(maxY, leaderPos.y + drone.targetOffset.y)),
        z: leaderPos.z + drone.targetOffset.z
      };

      // 1. Target Attraction (spring force towards formation offset)
      const toTargetX = targetPos.x - drone.position.x;
      const toTargetY = targetPos.y - drone.position.y;
      const toTargetZ = targetPos.z - drone.position.z;
      const targetDist = Math.sqrt(toTargetX * toTargetX + toTargetY * toTargetY + toTargetZ * toTargetZ);

      let ax = toTargetX * 1.8;
      let ay = toTargetY * 1.8;
      let az = toTargetZ * 1.8;

      // 2. Neighbor Separation (repel if < 15m)
      for (const other of this.drones) {
        if (other.id === drone.id) continue;
        const sepX = drone.position.x - other.position.x;
        const sepY = drone.position.y - other.position.y;
        const sepZ = drone.position.z - other.position.z;
        const sepDistSq = sepX * sepX + sepY * sepY + sepZ * sepZ;

        if (sepDistSq > 0.01 && sepDistSq < 15 * 15) {
          const sepDist = Math.sqrt(sepDistSq);
          const force = (15 - sepDist) / 15 * 24.0;
          ax += (sepX / sepDist) * force;
          ay += (sepY / sepDist) * force * 0.5;
          az += (sepZ / sepDist) * force;
        }
      }

      // 3. Robust Obstacle Avoidance against all buildings & structures
      const obsForces = this.computeObstacleAvoidance(drone.position, drone.velocity);
      ax += obsForces.ax;
      ay += obsForces.ay;
      az += obsForces.az;
      if (obsForces.isAvoiding) {
        drone.state = 'AVOIDING';
      }

      // 4. Integrate kinematics
      drone.acceleration = { x: ax, y: ay, z: az };
      drone.velocity.x += ax * dt;
      drone.velocity.y += ay * dt;
      drone.velocity.z += az * dt;

      // Velocity damping
      drone.velocity.x *= 0.94;
      drone.velocity.y *= 0.94;
      drone.velocity.z *= 0.94;

      this.clampKinematics(drone, dt);

      // State label
      if (targetDist < 2.0 && drone.state !== 'AVOIDING') {
        drone.state = 'FORMATION_HOLD';
      } else if (drone.state !== 'AVOIDING') {
        drone.state = 'TRACKING';
      }

      // Energy discharge
      drone.battery = Math.max(10, drone.battery - (0.0004 * dt * (drone.speed / 14)));
    }

    // Update trails (sample every 3 ticks)
    if (this.tickCount % 3 === 0) {
      for (const d of this.drones) {
        d.trail.push({ ...d.position });
        if (d.trail.length > 50) {
          d.trail.shift();
        }
      }
    }

    // Update Coverage Grid
    this.updateCoverage();

    // Update Neighbors Graph
    if (this.tickCount % 5 === 0) {
      this.updateNeighborGraph();
    }

    // Sample into replay buffer every 20 ticks
    if (this.tickCount % 20 === 0) {
      this.recordReplaySnapshot();
    }

    this.notify();
  }

  private clampKinematics(drone: DroneState, dt: number) {
    const maxV = 25.0; // m/s
    const speed = Math.sqrt(drone.velocity.x * drone.velocity.x + drone.velocity.y * drone.velocity.y + drone.velocity.z * drone.velocity.z);
    drone.speed = speed;

    if (speed > maxV) {
      drone.velocity.x = (drone.velocity.x / speed) * maxV;
      drone.velocity.y = (drone.velocity.y / speed) * maxV;
      drone.velocity.z = (drone.velocity.z / speed) * maxV;
      drone.speed = maxV;
    }

    // Integrate position (bound to canyon airspace in urban environments, or mountain ceiling)
    const minY = this.activeScenarioId === 'VAL-B9' ? 36.0 : 8.0;
    const maxY = this.activeScenarioId === 'GRID-07' ? 42.0 : 250.0;
    drone.position.x += drone.velocity.x * dt;
    drone.position.y = Math.max(minY, Math.min(maxY, drone.position.y + drone.velocity.y * dt));
    drone.position.z += drone.velocity.z * dt;
    drone.altitude = drone.position.y;

    // Heading calculation from velocity vector
    if (Math.abs(drone.velocity.x) > 0.1 || Math.abs(drone.velocity.z) > 0.1) {
      drone.heading = Math.atan2(drone.velocity.x, drone.velocity.z);
    }
    drone.pitch = (drone.velocity.y / maxV) * 0.4;
    drone.roll = -(drone.velocity.x / maxV) * 0.3;
  }

  private handleLeaderLoss() {
    // Lowest eligible node ID election rule
    const eligible = this.drones.filter((d) => !d.isFaulted).sort((a, b) => a.id - b.id);
    if (eligible.length > 0) {
      const newLeader = eligible[0];
      if (this.currentLeaderId !== newLeader.id) {
        this.currentLeaderId = newLeader.id;
        newLeader.role = 'LEADER';
        newLeader.state = 'TRACKING';
        this.drones.forEach((d) => {
          d.leaderId = newLeader.id;
          d.targetOffset = this.computeFormationOffset(d.id, this.topology);
        });

        this.addEvent(
          'WARN',
          'RAFT-P2P',
          `DRONE-#${String(newLeader.id).padStart(2, '0')}`,
          `Leader failover resolved: Drone #${newLeader.id} elected new Coordinator in 1.14s (Raft Term #${this.tickCount}).`
        );
      }
    }
  }

  private updateCoverage() {
    // Map drone X,Z into 40x40 cells (range -500 to +500)
    for (const d of this.drones) {
      if (d.isFaulted) continue;
      const gx = Math.floor(((d.position.x + 500) / 1000) * 40);
      const gz = Math.floor(((d.position.z + 500) / 1000) * 40);
      if (gx >= 0 && gx < 40 && gz >= 0 && gz < 40) {
        const idx = gz * 40 + gx;
        if (this.coverageGrid[idx] === 0) {
          this.coverageGrid[idx] = 1;
          this.resolvedCellsCount++;
        }
      }
    }
  }

  private updateNeighborGraph() {
    const commRadiusSq = 60 * 60; // 60 meters
    for (let i = 0; i < this.drones.length; i++) {
      const d1 = this.drones[i];
      const neighbors: number[] = [];
      for (let j = 0; j < this.drones.length; j++) {
        if (i === j) continue;
        const d2 = this.drones[j];
        const dx = d1.position.x - d2.position.x;
        const dy = d1.position.y - d2.position.y;
        const dz = d1.position.z - d2.position.z;
        if (dx * dx + dy * dy + dz * dz < commRadiusSq) {
          neighbors.push(d2.id);
        }
      }
      d1.neighborIds = neighbors;
      d1.neighborsCount = neighbors.length;
    }
  }

  // Fault Injection methods
  public injectLeaderFailure() {
    const leader = this.drones.find((d) => d.id === 1);
    if (leader) {
      leader.isFaulted = true;
      leader.faultType = 'CATASTROPHIC_POWER_CUT';
      leader.state = 'FAULTED';
      leader.role = 'FOLLOWER';

      const faultId = `FLT-${Math.floor(Math.random() * 900 + 100)}`;
      this.activeFaults.push({
        id: faultId,
        category: 'Leader',
        target: 'Drone #01 (Primary Leader)',
        parameter: 'Sudden Power Stall / Heartbeat Dropout',
        timeActiveSeconds: 0,
        swarmImpact: 'Δpos +1.8m, Raft failover armed',
        status: 'ACTIVE',
        droneId: 1
      });

      this.addEvent(
        'CRIT',
        'SIM-CORE',
        '#01-LEADER',
        'Catastrophic Leader Dropout simulated: Drone #01 power severed. Heartbeat lost to 63 child nodes.'
      );

      this.handleLeaderLoss();
      this.notify();
    }
  }

  public injectNetworkLatency(latencyMs: number = 120, packetDrop: number = 4.8) {
    const faultId = `FLT-${Math.floor(Math.random() * 900 + 100)}`;
    this.activeFaults.push({
      id: faultId,
      category: 'Network',
      target: 'All Nodes (64)',
      parameter: `+${latencyMs}ms Latency / ${packetDrop}% Loss`,
      timeActiveSeconds: 0,
      swarmImpact: 'Δpos +1.8m, Recov 2.1s',
      status: 'ACTIVE'
    });

    this.drones.forEach((d) => {
      d.packetLoss = packetDrop / 100;
    });

    this.addEvent(
      'WARN',
      'MESH-UDP',
      'FLEET-ALL',
      `Injected +${latencyMs}ms roundtrip multicast jitter with ${packetDrop}% UDP packet loss across Sector Alpha.`
    );
    this.notify();
  }

  public injectSensorDegradation(droneId: number = 17, gpsNoise: number = 1.2) {
    const target = this.drones.find((d) => d.id === droneId);
    if (target) {
      target.isFaulted = true;
      target.faultType = `GPS_NOISE_SIGMA_${gpsNoise}M`;
      const faultId = `FLT-${Math.floor(Math.random() * 900 + 100)}`;
      this.activeFaults.push({
        id: faultId,
        category: 'Sensor',
        target: `Drone #${droneId}`,
        parameter: `GPS Position Noise σ=${gpsNoise}m`,
        timeActiveSeconds: 0,
        swarmImpact: 'Estimated drift ±0.42m',
        status: 'ACTIVE',
        droneId
      });

      this.addEvent(
        'WARN',
        'GPWS-FAILSAFE',
        `#${String(droneId).padStart(2, '0')}-FLWR`,
        `Sensor degradation injected: GPS RTK fix degraded to σ=${gpsNoise}m on Drone #${droneId}.`
      );
      this.notify();
    }
  }

  public clearAllFaults() {
    this.activeFaults = [];
    this.drones.forEach((d) => {
      d.isFaulted = false;
      d.faultType = undefined;
      d.packetLoss = 0.04;
      if (d.id === 1) {
        d.role = 'LEADER';
        d.state = 'TRACKING';
        this.currentLeaderId = 1;
      }
    });

    this.addEvent('INFO', 'SIM-CORE', 'HOST-DAEMON', 'All active injected faults cleared. Telemetry bus restored to nominal state.');
    this.notify();
  }

  public removeFault(faultId: string) {
    const idx = this.activeFaults.findIndex((f) => f.id === faultId);
    if (idx !== -1) {
      const f = this.activeFaults[idx];
      if (f.droneId) {
        const drone = this.drones.find((d) => d.id === f.droneId);
        if (drone) {
          drone.isFaulted = false;
          drone.faultType = undefined;
        }
      }
      this.activeFaults.splice(idx, 1);
      this.addEvent('INFO', 'SIM-CORE', 'HOST-DAEMON', `Fault ${faultId} terminated by operator override.`);
      this.notify();
    }
  }

  // Spawn additional reserve drones
  public spawnDrones(count: number = 16) {
    const currentMaxId = Math.max(...this.drones.map((d) => d.id), 0);
    const added: DroneState[] = [];
    const leaderPos = this.drones.find((d) => d.id === this.currentLeaderId)?.position || { x: 0, y: 72, z: 0 };

    for (let i = 1; i <= count; i++) {
      const newId = currentMaxId + i;
      const offset = this.computeFormationOffset(newId, this.topology);
      const px = leaderPos.x + offset.x + (Math.random() - 0.5) * 20;
      const py = leaderPos.y + offset.y + 10;
      const pz = leaderPos.z + offset.z + (Math.random() - 0.5) * 20;

      const d: DroneState = {
        id: newId,
        role: 'FOLLOWER',
        state: 'SEEKING',
        position: { x: px, y: py, z: pz },
        velocity: { x: 0, y: -2, z: 0 },
        acceleration: { x: 0, y: 0, z: 0 },
        heading: 0,
        pitch: 0,
        roll: 0,
        altitude: py,
        battery: 98,
        temperature: 37.0,
        leaderId: this.currentLeaderId,
        neighborsCount: 6,
        neighborIds: [],
        signalRssi: -42,
        packetLoss: 0.04,
        lastBeaconTime: Date.now(),
        trail: [{ x: px, y: py, z: pz }],
        isFaulted: false,
        targetOffset: offset,
        speed: 12.0
      };
      added.push(d);
    }

    this.drones.push(...added);
    this.targetDroneCount = this.drones.length;
    this.addEvent('INFO', 'SIM-CORE', 'HOST-DAEMON', `Instantiated ${count} reserve quadcopters. Airborne envelope expanded to ${this.drones.length} nodes.`);
    this.notify();
  }

  public setConnectionStatus(status: BridgeConnectionStatus) {
    this.connectionStatus = status;
    if (status === 'disconnected') {
      // Fall back honestly to MOCK mode if disconnected from C++ bridge
      this.dataMode = 'MOCK';
      this.liveMetrics = null;
      this.recoveryTimeMs = 0;
    }
    this.notify();
  }

  /**
   * Applies an authoritative C++ bridge protocol v1 snapshot verbatim.
   * Performs the single coordinate conversion: C++ Z-up (x, y, z) -> Three.js Y-up (x, z, y).
   * Never sends interpolated browser transforms back to C++.
   */
  public applyAuthoritativeSnapshot(snapshot: BridgeSnapshot) {
    this.dataMode = 'LIVE';
    this.tickCount = snapshot.simulationTick;
    this.simTimeSeconds = snapshot.simulationTimeSeconds;
    this.isRunning = snapshot.status === 'running';
    if (typeof snapshot.speedMultiplier === 'number') {
      this.timeDilation = snapshot.speedMultiplier;
    }
    if (snapshot.networkFault) {
      this.networkFault = {
        latencyMs: snapshot.networkFault.latencyMs,
        packetLossPercent: snapshot.networkFault.packetLossPercent,
        duplicateRatePercent: snapshot.networkFault.duplicateRatePercent ?? 0,
        blackout: snapshot.networkFault.blackout ?? false
      };
    }
    if (snapshot.weather) {
      this.weatherState = {
        ...snapshot.weather,
        wind: [snapshot.weather.wind[0], snapshot.weather.wind[1], snapshot.weather.wind[2]]
      };
    }
    if (snapshot.sensorConfig) {
      this.sensorConfig = { ...snapshot.sensorConfig };
    }
    if (snapshot.replay) {
      this.replayStatus = { ...snapshot.replay };
    }
    if (snapshot.formation) {
      const formMap: Record<string, FormationTopology> = {
        HEXAGONAL_LATTICE: 'Hexagonal Lattice',
        LINEAR_PERIMETER: 'Linear Perimeter',
        CONCENTRIC_VORTEX: 'Concentric Vortex',
        COLUMN_TACTICAL: 'Column Tactical'
      };
      if (formMap[snapshot.formation]) {
        this.topology = formMap[snapshot.formation];
      }
    }

    if (snapshot.scenarioId && snapshot.scenarioId !== this.activeScenarioId && SCENARIO_CATALOG[snapshot.scenarioId]) {
      this.activeScenarioId = snapshot.scenarioId;
      this.obstacles = generateScenarioObstacles(snapshot.scenarioId);
    }

    const MAX_TRAIL_POINTS = 50;
    const MAX_EVENTS = 200;
    const MAX_FAULTS = 200;
    const now = Date.now();
    const existingDrones = this.drones;
    const nextCount = snapshot.drones.length;

    // Fast path: reuse existing DroneState objects and array when IDs align
    existingDrones.length = nextCount;
    let avgVelSum = 0;
    let avgAltSum = 0;
    let activeCount = 0;
    let leaderId: number | null = null;

    for (let i = 0; i < nextCount; i++) {
      const d = snapshot.drones[i];
      // C++ Z-up -> Three.js Y-up
      const px = d.position[0];
      const py = d.position[2];
      const pz = d.position[1];
      const vx = d.velocity[0];
      const vy = d.velocity[2];
      const vz = d.velocity[1];
      const ax = d.acceleration[0];
      const ay = d.acceleration[2];
      const az = d.acceleration[1];
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const heading = speed > 0.05 ? Math.atan2(vx, vz) : d.orientation[2];
      const hasFault = !d.isAlive || d.faults.motorFailed || d.faults.gpsFailed || d.faults.sensorsFailed;
      let faultType: string | undefined;
      if (hasFault || d.faults.batteryDegradeRate > 1.0) {
        const faultReasons: string[] = [];
        if (!d.isAlive) faultReasons.push('OFFLINE');
        if (d.faults.motorFailed) faultReasons.push('MOTOR_FAIL');
        if (d.faults.gpsFailed) faultReasons.push('GPS_FAIL');
        if (d.faults.sensorsFailed) faultReasons.push('SENSOR_FAIL');
        if (d.faults.batteryDegradeRate > 1.0) faultReasons.push(`BAT_DEG_${d.faults.batteryDegradeRate}x`);
        faultType = faultReasons.length > 0 ? faultReasons.join(', ') : undefined;
      }

      const rawTrail = d.trail;
      const rawTrailLen = rawTrail ? rawTrail.length : 0;
      const trailStart = Math.max(0, rawTrailLen - MAX_TRAIL_POINTS);
      const nextTrailLen = rawTrailLen > 0 ? rawTrailLen - trailStart : 1;

      const existing = existingDrones[i];
      if (existing && existing.id === d.id) {
        existing.role = d.role;
        existing.state = mapCppBehaviorState(d.state, d.isAlive, hasFault);
        existing.position.x = px;
        existing.position.y = py;
        existing.position.z = pz;
        existing.velocity.x = vx;
        existing.velocity.y = vy;
        existing.velocity.z = vz;
        existing.acceleration.x = ax;
        existing.acceleration.y = ay;
        existing.acceleration.z = az;
        existing.heading = heading;
        existing.pitch = d.orientation[1];
        existing.roll = d.orientation[0];
        existing.altitude = py;
        existing.battery = d.battery;
        existing.leaderId = d.leaderId;
        existing.lastBeaconTime = now;
        existing.isFaulted = hasFault;
        existing.faultType = faultType;
        existing.speed = speed;

        const trail = existing.trail;
        if (rawTrailLen > 0) {
          for (let ti = 0; ti < nextTrailLen; ti++) {
            const pt = rawTrail![trailStart + ti];
            if (trail[ti]) {
              trail[ti].x = pt[0];
              trail[ti].y = pt[2];
              trail[ti].z = pt[1];
            } else {
              trail[ti] = { x: pt[0], y: pt[2], z: pt[1] };
            }
          }
          trail.length = nextTrailLen;
        } else if (trail[0]) {
          trail[0].x = px;
          trail[0].y = py;
          trail[0].z = pz;
          trail.length = 1;
        } else {
          trail.push({ x: px, y: py, z: pz });
        }
      } else {
        const trail: Vec3D[] = [];
        if (rawTrailLen > 0) {
          for (let ti = trailStart; ti < rawTrailLen; ti++) {
            const pt = rawTrail![ti];
            trail.push({ x: pt[0], y: pt[2], z: pt[1] });
          }
        } else {
          trail.push({ x: px, y: py, z: pz });
        }

        existingDrones[i] = {
          id: d.id,
          role: d.role,
          state: mapCppBehaviorState(d.state, d.isAlive, hasFault),
          position: { x: px, y: py, z: pz },
          velocity: { x: vx, y: vy, z: vz },
          acceleration: { x: ax, y: ay, z: az },
          heading,
          pitch: d.orientation[1],
          roll: d.orientation[0],
          altitude: py,
          battery: d.battery,
          temperature: 36.0,
          leaderId: d.leaderId,
          neighborsCount: 0,
          neighborIds: [],
          signalRssi: -45,
          packetLoss: 0,
          lastBeaconTime: now,
          trail,
          isFaulted: hasFault,
          faultType,
          targetOffset: { x: 0, y: 0, z: 0 },
          speed
        };
      }

      avgVelSum += speed;
      avgAltSum += py;
      if (!hasFault) {
        activeCount++;
        if (leaderId === null && d.role === 'LEADER') {
          leaderId = d.id;
        }
      }
    }

    this.targetDroneCount = nextCount;
    if (leaderId !== null) {
      this.currentLeaderId = leaderId;
    }

    const eventsLen = Math.min(snapshot.events.length, MAX_EVENTS);
    this.events.length = eventsLen;
    for (let i = 0; i < eventsLen; i++) {
      const ev = snapshot.events[i];
      this.events[i] = {
        id: ev.id,
        tick: ev.tick,
        timestamp: ev.timestamp,
        severity: ev.severity,
        subsystem: ev.subsystem,
        nodeId: ev.nodeId,
        message: ev.message,
        latencyMs: 0
      };
    }

    const faultsLen = Math.min(snapshot.faults.length, MAX_FAULTS);
    this.activeFaults.length = faultsLen;
    for (let i = 0; i < faultsLen; i++) {
      const f = snapshot.faults[i];
      this.activeFaults[i] = {
        id: f.id,
        category: f.category,
        target: f.target,
        parameter: f.parameter,
        timeActiveSeconds: 0,
        swarmImpact: 'Reported by C++ SimEngine',
        status: f.status,
        droneId: f.droneId
      };
    }

    const avgVel = avgVelSum / Math.max(1, nextCount);
    const avgAlt = avgAltSum / Math.max(1, nextCount);
    const m = snapshot.metrics;
    this.recoveryTimeMs = m.averageRecoveryTimeMs;
    this.liveMetrics = {
      activeCount,
      totalCount: nextCount,
      collisionCount: m.collisions,
      nearMissesCount: 0,
      coverageRatio: Math.round(m.coveragePercentage * 10) / 10,
      resolvedCells: m.resolvedCells ?? Math.round((m.coveragePercentage / 100) * (m.totalCells ?? 1600)),
      totalCells: m.totalCells ?? 1600,
      avgBattery: Math.round(m.averageBattery * 10) / 10,
      avgVelocity: Math.round(avgVel * 10) / 10,
      avgAltitude: Math.round(avgAlt * 10) / 10,
      packetLossRate: snapshot.networkFault?.packetLossPercent ?? m.packetLoss,
      p2pJitterMs: snapshot.networkFault?.latencyMs ?? 0,
      swarmCommRateMsgSec: m.messages,
      tickDurationMs: Math.round(m.averageTickDurationMs * 100) / 100,
      leaderReelections: m.leaderChanges,
      currentLeaderId: this.currentLeaderId
    };

    if (this.tickCount - this.lastRecordedLiveTick >= 5 || this.lastRecordedLiveTick < 0) {
      this.lastRecordedLiveTick = this.tickCount;
      this.recordReplaySnapshot();
    }

    this.notify();
  }

  public getMetrics(): SwarmMetrics {
    if (this.dataMode === 'LIVE' && this.liveMetrics) {
      return this.liveMetrics;
    }
    const active = this.drones.filter((d) => !d.isFaulted);
    const avgBat = this.drones.reduce((sum, d) => sum + d.battery, 0) / Math.max(1, this.drones.length);
    const avgVel = this.drones.reduce((sum, d) => sum + d.speed, 0) / Math.max(1, this.drones.length);
    const avgAlt = this.drones.reduce((sum, d) => sum + d.altitude, 0) / Math.max(1, this.drones.length);
    const coverage = (this.resolvedCellsCount / 1600) * 100;

    let activeConflicts = 0;
    const avoidDistSq = 4.8 * 4.8;
    for (let i = 0; i < this.drones.length; i++) {
      const d1 = this.drones[i];
      if (d1.isFaulted) continue;
      for (let j = i + 1; j < this.drones.length; j++) {
        const d2 = this.drones[j];
        if (d2.isFaulted) continue;
        const dx = d1.position.x - d2.position.x;
        const dy = d1.position.y - d2.position.y;
        const dz = d1.position.z - d2.position.z;
        if (dx * dx + dy * dy + dz * dz < avoidDistSq) {
          activeConflicts++;
        }
      }
    }

    return {
      activeCount: active.length,
      totalCount: this.drones.length,
      collisionCount: 0,
      nearMissesCount: activeConflicts,
      coverageRatio: Math.min(100, Math.round(coverage * 10) / 10),
      resolvedCells: this.resolvedCellsCount,
      totalCells: 1600,
      avgBattery: Math.round(avgBat * 10) / 10,
      avgVelocity: Math.round(avgVel * 10) / 10,
      avgAltitude: Math.round(avgAlt * 10) / 10,
      packetLossRate: this.activeFaults.some((f) => f.category === 'Network') ? 4.8 : 0.04,
      p2pJitterMs: 0.14,
      swarmCommRateMsgSec: 1420,
      tickDurationMs: 1.42,
      leaderReelections: this.currentLeaderId > 1 ? 1 : 0,
      currentLeaderId: this.currentLeaderId
    };
  }

  public addEvent(
    severity: 'INFO' | 'WARN' | 'CRIT' | 'DEBUG' | 'TRACE',
    subsystem: 'SIM-CORE' | 'MESH-UDP' | 'RAFT-P2P' | 'LLM-GATE' | 'GPWS-FAILSAFE',
    nodeId: string,
    message: string
  ) {
    const ev: SimEvent = {
      id: `EVT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tick: this.tickCount,
      timestamp: new Date().toISOString(),
      severity,
      subsystem,
      nodeId,
      message,
      latencyMs: +(Math.random() * 0.1 + 0.04).toFixed(2)
    };
    this.events.unshift(ev);
    if (this.events.length > 200) {
      this.events.pop();
    }
  }

  private seedInitialEvents() {
    this.events = [
      {
        id: 'EVT-10452',
        tick: 868,
        timestamp: '14:26:10.842 UTC',
        severity: 'INFO',
        subsystem: 'SIM-CORE',
        nodeId: 'HOST-DAEMON',
        message: 'RK4 tick completed in 1.42ms. Active airborne: 64/64.',
        latencyMs: 0.02
      },
      {
        id: 'EVT-10451',
        tick: 862,
        timestamp: '14:26:08.110 UTC',
        severity: 'WARN',
        subsystem: 'GPWS-FAILSAFE',
        nodeId: '#17-FLWR',
        message: 'Proximity clearance: 12.4m (Safe buffer: > 4.8m).',
        latencyMs: 0.09
      },
      {
        id: 'EVT-10449',
        tick: 848,
        timestamp: '14:25:52.500 UTC',
        severity: 'INFO',
        subsystem: 'LLM-GATE',
        nodeId: 'HOST-DAEMON',
        message: 'Gemini-Flash directive #ACT-9042 validated and committed.',
        latencyMs: 1.22
      },
      {
        id: 'EVT-10448',
        tick: 840,
        timestamp: '14:25:40.140 UTC',
        severity: 'INFO',
        subsystem: 'SIM-CORE',
        nodeId: '#01-LEADER',
        message: 'Elected coordinator beacon confirmed across 64 peers.',
        latencyMs: 0.18
      },
      {
        id: 'EVT-10447',
        tick: 820,
        timestamp: '14:25:20.480 UTC',
        severity: 'INFO',
        subsystem: 'RAFT-P2P',
        nodeId: 'FLEET-ALL',
        message: '64/64 quorum granted to Node #01 as root gateway.',
        latencyMs: 0.05
      },
      {
        id: 'EVT-10444',
        tick: 800,
        timestamp: '14:24:50.200 UTC',
        severity: 'INFO',
        subsystem: 'MESH-UDP',
        nodeId: 'FLEET-ALL',
        message: 'UDP multicast mesh joined on [ff0e::42:hive]:9002.',
        latencyMs: 0.08
      }
    ];
  }

  private recordReplaySnapshot() {
    this.replayFrames.push({
      tick: this.tickCount,
      simTime: this.simTimeSeconds,
      drones: this.drones.map((d) => ({
        id: d.id,
        pos: { ...d.position },
        vel: { ...d.velocity },
        battery: d.battery,
        role: d.role,
        state: d.state
      })),
      metrics: this.getMetrics(),
      leaderId: this.currentLeaderId
    });

    if (this.replayFrames.length > 500) {
      this.replayFrames.shift();
    }
  }
}

// Singleton simulation instance
export const simulationEngine = new HiveSimulationEngine();
