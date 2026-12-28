import * as THREE from 'three';

export type DroneRenderMode = 'HERO_GLB' | 'INSTANCED' | 'HYBRID';
export type DroneQualityTier = 'ECO' | 'BALANCED' | 'HIGH';

export interface InstancedDroneInput {
  id: number;
  position: { x: number; y: number; z: number };
  heading: number;
  pitch: number;
  roll: number;
  isFaulted: boolean;
}

export interface InstancedDroneLayerStats {
  drawCalls: number;
  instanceCount: number;
  capacity: number;
}

export interface InstancedDroneLayer {
  group: THREE.Group;
  update(
    drones: ReadonlyArray<InstancedDroneInput>,
    leaderId: number,
    selectedDroneId: number | null | undefined,
    dt: number,
    hiddenIds?: ReadonlySet<number>,
  ): void;
  pickDroneId(raycaster: THREE.Raycaster): number | null;
  getStats(): InstancedDroneLayerStats;
  dispose(): void;
}

export const HERO_GLB_DRONE_LIMIT = 32;
const TACTICAL_SCALE = 3.8;
const DRAW_CALL_COUNT = 6;

const COLOR_LEADER = new THREE.Color('#51dea3');
const COLOR_HEAVY = new THREE.Color('#f5b84b');
const COLOR_SCOUT = new THREE.Color('#45b9f4');
const COLOR_FAULTED = new THREE.Color('#f06b72');

const CODE_UNSET = 0;
const CODE_LEADER = 1;
const CODE_FAULTED = 2;
const CODE_HEAVY = 3;
const CODE_SCOUT = 4;

// Module-level scratch objects for zero per-frame allocations
const scratchPos = new THREE.Vector3();
const scratchScale = new THREE.Vector3();
const scratchEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const scratchQuat = new THREE.Quaternion();
const scratchDroneMat = new THREE.Matrix4();
const scratchChildMat = new THREE.Matrix4();
const scratchFinalMat = new THREE.Matrix4();
const scratchChildPos = new THREE.Vector3();
const scratchChildQuat = new THREE.Quaternion();
const scratchChildEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const scratchZeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const scratchHiddenOffset = new THREE.Vector3(0, 0, 0);
const scratchOneScale = new THREE.Vector3(1, 1, 1);

/**
 * Resolve the optimal drone rendering path based on swarm size, GLB availability,
 * and active WebGL quality tier.
 *
 * - ECO tier or GLB disabled/unavailable -> 'INSTANCED' (6 draw calls for all drones)
 * - GLB enabled & <= 32 drones -> 'HERO_GLB' (all full GLB hero composites)
 * - GLB enabled & > 32 drones -> 'HYBRID' (batched instanced swarm + GLB leader/selected)
 */
export function resolveDroneRenderMode(
  droneCount: number,
  useGlb: boolean,
  qualityTier: DroneQualityTier,
): DroneRenderMode {
  if (qualityTier === 'ECO' || !useGlb) {
    return 'INSTANCED';
  }
  if (droneCount <= HERO_GLB_DRONE_LIMIT) {
    return 'HERO_GLB';
  }
  return 'HYBRID';
}

function nextPowerOfTwo(target: number, current: number): number {
  let cap = Math.max(1, current);
  while (cap < target) {
    cap *= 2;
  }
  return cap;
}

/**
 * Merge static BufferGeometries (positions + normals only) into a single
 * non-indexed BufferGeometry without external addon imports so this module
 * runs identically in Vite and Node --experimental-strip-types.
 */
function mergeStaticGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVertices = 0;

  for (let i = 0; i < nonIndexed.length; i++) {
    const pos = nonIndexed[i].getAttribute('position');
    if (pos) totalVertices += pos.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  let offset = 0;

  for (let i = 0; i < nonIndexed.length; i++) {
    const geo = nonIndexed[i];
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    if (pos) {
      positions.set(pos.array as Float32Array, offset * 3);
      if (norm) {
        normals.set(norm.array as Float32Array, offset * 3);
      }
      offset += pos.count;
    }
    geo.dispose();
  }

  for (let i = 0; i < parts.length; i++) {
    parts[i].dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function createChassisGeometry(): THREE.BufferGeometry {
  // Flattened aerodynamic hex pod matching procedural DroneModel silhouette
  const shape = new THREE.Shape();
  const r = 0.55;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * r * (i === 0 || i === 3 ? 1.3 : 0.9);
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.04,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createCanopyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.24, 0.34, 0.14, 8);
  geo.translate(0, 0.16, 0);
  return geo;
}

function createArmsGeometry(): THREE.BufferGeometry {
  // X-quad diagonal arms + 4 motor nacelles merged into one draw call
  const armA = new THREE.CylinderGeometry(0.038, 0.038, 1.32, 6);
  armA.rotateZ(Math.PI / 2);
  armA.rotateY(Math.PI / 4);

  const armB = new THREE.CylinderGeometry(0.038, 0.038, 1.32, 6);
  armB.rotateZ(Math.PI / 2);
  armB.rotateY(-Math.PI / 4);

  const parts: THREE.BufferGeometry[] = [armA, armB];
  const armOffset = 0.62 * 0.707;
  const corners = [
    [armOffset, armOffset],
    [-armOffset, armOffset],
    [armOffset, -armOffset],
    [-armOffset, -armOffset],
  ];
  for (let i = 0; i < corners.length; i++) {
    const motor = new THREE.CylinderGeometry(0.095, 0.095, 0.14, 6);
    motor.translate(corners[i][0], 0.08, corners[i][1]);
    parts.push(motor);
  }
  return mergeStaticGeometries(parts);
}

function createRotorsGeometry(): THREE.BufferGeometry {
  // Centered spinning thin rotor disc/crossbar ring so local Y rotation spins cleanly in place
  const outerRing = new THREE.RingGeometry(0.56, 0.72, 16);
  outerRing.rotateX(-Math.PI / 2);

  const crossA = new THREE.BoxGeometry(1.36, 0.018, 0.075);
  const crossB = new THREE.BoxGeometry(0.075, 0.018, 1.36);

  return mergeStaticGeometries([outerRing, crossA, crossB]);
}

function createLeaderHaloGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(1.18, 1.36, 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createSelectBracketGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(1.58, 1.76, 4);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 4);
  return geo;
}

function configureInstancedMesh(mesh: THREE.InstancedMesh, name: string): void {
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.count = 0;
}

/**
 * Batched 6-draw-call instanced drone swarm renderer supporting 100–1,000+ drones.
 */
export function createInstancedDroneLayer(initialCapacity = 128): InstancedDroneLayer {
  const group = new THREE.Group();
  group.name = 'instanced_drone_layer';

  // Shared geometries owned by this layer (preserved across capacity reallocations)
  const chassisGeo = createChassisGeometry();
  const canopyGeo = createCanopyGeometry();
  const armsGeo = createArmsGeometry();
  const rotorsGeo = createRotorsGeometry();
  const leaderHaloGeo = createLeaderHaloGeometry();
  const selectBracketGeo = createSelectBracketGeometry();

  // Shared materials owned by this layer (white base on chassis so setColorAt is exact)
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.45,
    roughness: 0.34,
  });

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xe6f6ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.42,
    metalness: 0.35,
    roughness: 0.22,
  });

  const armsMat = new THREE.MeshStandardMaterial({
    color: 0x7a8ca3,
    metalness: 0.55,
    roughness: 0.38,
  });

  const rotorsMat = new THREE.MeshBasicMaterial({
    color: 0xc2e8ff,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const leaderHaloMat = new THREE.MeshBasicMaterial({
    color: 0x51dea3,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const selectBracketMat = new THREE.MeshBasicMaterial({
    color: 0x8ad2ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  let capacity = Math.max(1, Math.floor(initialCapacity));
  let instanceCount = 0;
  let disposed = false;

  const instanceIdToDroneId: number[] = [];
  let colorCodes = new Uint8Array(capacity);
  let lastHiddenIds: ReadonlySet<number> | undefined;

  let chassisMesh!: THREE.InstancedMesh;
  let canopyMesh!: THREE.InstancedMesh;
  let armsMesh!: THREE.InstancedMesh;
  let rotorsMesh!: THREE.InstancedMesh;
  let leaderHaloMesh!: THREE.InstancedMesh;
  let selectBracketMesh!: THREE.InstancedMesh;

  const buildMeshes = (cap: number) => {
    chassisMesh = new THREE.InstancedMesh(chassisGeo, chassisMat, cap);
    canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, cap);
    armsMesh = new THREE.InstancedMesh(armsGeo, armsMat, cap);
    rotorsMesh = new THREE.InstancedMesh(rotorsGeo, rotorsMat, cap);
    leaderHaloMesh = new THREE.InstancedMesh(leaderHaloGeo, leaderHaloMat, cap);
    selectBracketMesh = new THREE.InstancedMesh(selectBracketGeo, selectBracketMat, cap);

    configureInstancedMesh(chassisMesh, 'instanced_drones_chassis');
    configureInstancedMesh(canopyMesh, 'instanced_drones_canopy');
    configureInstancedMesh(armsMesh, 'instanced_drones_arms');
    configureInstancedMesh(rotorsMesh, 'instanced_drones_rotors');
    configureInstancedMesh(leaderHaloMesh, 'instanced_drones_leader_halo');
    configureInstancedMesh(selectBracketMesh, 'instanced_drones_select_bracket');

    // Initialize instanceColor buffer upfront so color uploads are predictable
    const colorArray = new Float32Array(cap * 3);
    colorArray.fill(1);
    chassisMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);

    group.add(
      chassisMesh,
      canopyMesh,
      armsMesh,
      rotorsMesh,
      leaderHaloMesh,
      selectBracketMesh,
    );
  };

  const reallocate = (newCapacity: number) => {
    const oldMeshes = [
      chassisMesh,
      canopyMesh,
      armsMesh,
      rotorsMesh,
      leaderHaloMesh,
      selectBracketMesh,
    ];
    for (let i = 0; i < oldMeshes.length; i++) {
      group.remove(oldMeshes[i]);
      oldMeshes[i].dispose();
    }
    capacity = newCapacity;
    colorCodes = new Uint8Array(capacity);
    buildMeshes(capacity);
  };

  buildMeshes(capacity);

  let rotorPhaseAlive = 0;
  let rotorPhaseFault = 0;
  let leaderSpinAngle = 0;
  let selectSpinAngle = 0;
  let pulseClock = 0;

  const update = (
    drones: ReadonlyArray<InstancedDroneInput>,
    leaderId: number,
    selectedDroneId: number | null | undefined,
    dt: number,
    hiddenIds?: ReadonlySet<number>,
  ) => {
    if (disposed) return;

    const count = drones.length;
    lastHiddenIds = hiddenIds;

    if (count > capacity) {
      reallocate(nextPowerOfTwo(count, capacity));
    }

    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    rotorPhaseAlive += 38.0 * safeDt;
    rotorPhaseFault += 4.0 * safeDt;
    leaderSpinAngle += 1.5 * safeDt;
    selectSpinAngle -= 2.0 * safeDt;
    pulseClock += safeDt;

    instanceCount = count;
    instanceIdToDroneId.length = count;

    chassisMesh.count = count;
    canopyMesh.count = count;
    armsMesh.count = count;
    rotorsMesh.count = count;
    leaderHaloMesh.count = count;
    selectBracketMesh.count = count;

    if (count === 0) {
      return;
    }

    let colorChanged = false;
    const leaderPulse = 1.0 + Math.sin(pulseClock * 6.0) * 0.12;

    for (let i = 0; i < count; i++) {
      const d = drones[i];
      instanceIdToDroneId[i] = d.id;

      const isHidden = hiddenIds !== undefined && hiddenIds.has(d.id);
      if (isHidden) {
        // Scale zeroed completely so there is no double-render or z-fighting with GLB heroes
        scratchZeroMat.setPosition(scratchHiddenOffset);
        chassisMesh.setMatrixAt(i, scratchZeroMat);
        canopyMesh.setMatrixAt(i, scratchZeroMat);
        armsMesh.setMatrixAt(i, scratchZeroMat);
        rotorsMesh.setMatrixAt(i, scratchZeroMat);
        leaderHaloMesh.setMatrixAt(i, scratchZeroMat);
        selectBracketMesh.setMatrixAt(i, scratchZeroMat);
        continue;
      }

      const isLeader = d.id === leaderId && !d.isFaulted;
      const isSelected = selectedDroneId !== null && selectedDroneId !== undefined && d.id === selectedDroneId;

      scratchPos.set(d.position.x, d.position.y, d.position.z);
      scratchEuler.set(d.pitch || 0, d.heading || 0, d.roll || 0, 'XYZ');
      scratchQuat.setFromEuler(scratchEuler);
      scratchScale.set(TACTICAL_SCALE, TACTICAL_SCALE, TACTICAL_SCALE);
      scratchDroneMat.compose(scratchPos, scratchQuat, scratchScale);

      chassisMesh.setMatrixAt(i, scratchDroneMat);
      canopyMesh.setMatrixAt(i, scratchDroneMat);
      armsMesh.setMatrixAt(i, scratchDroneMat);

      // Rotors spin fast when alive, slow when faulted
      const rotorAngle = (d.isFaulted ? rotorPhaseFault : rotorPhaseAlive) + (d.id & 15) * 0.392699;
      scratchChildPos.set(0, 0.17, 0);
      scratchChildEuler.set(0, rotorAngle, 0, 'XYZ');
      scratchChildQuat.setFromEuler(scratchChildEuler);
      scratchChildMat.compose(scratchChildPos, scratchChildQuat, scratchOneScale);
      scratchFinalMat.multiplyMatrices(scratchDroneMat, scratchChildMat);
      rotorsMesh.setMatrixAt(i, scratchFinalMat);

      // Leader halo (flat XZ ring visible only for leader)
      if (isLeader) {
        scratchChildPos.set(0, 0.26, 0);
        scratchChildEuler.set(0, leaderSpinAngle, 0, 'XYZ');
        scratchChildQuat.setFromEuler(scratchChildEuler);
        scratchScale.set(leaderPulse, 1, leaderPulse);
        scratchChildMat.compose(scratchChildPos, scratchChildQuat, scratchScale);
        scratchFinalMat.multiplyMatrices(scratchDroneMat, scratchChildMat);
        leaderHaloMesh.setMatrixAt(i, scratchFinalMat);
      } else {
        leaderHaloMesh.setMatrixAt(i, scratchZeroMat);
      }

      // Selection bracket (flat XZ square visible only for selected drone)
      if (isSelected) {
        scratchChildPos.set(0, 0.06, 0);
        scratchChildEuler.set(0, selectSpinAngle, 0, 'XYZ');
        scratchChildQuat.setFromEuler(scratchChildEuler);
        scratchChildMat.compose(scratchChildPos, scratchChildQuat, scratchOneScale);
        scratchFinalMat.multiplyMatrices(scratchDroneMat, scratchChildMat);
        selectBracketMesh.setMatrixAt(i, scratchFinalMat);
      } else {
        selectBracketMesh.setMatrixAt(i, scratchZeroMat);
      }

      // Per-instance chassis color (only re-upload when role/fault changes)
      let nextCode = CODE_SCOUT;
      let nextColor = COLOR_SCOUT;
      if (d.isFaulted) {
        nextCode = CODE_FAULTED;
        nextColor = COLOR_FAULTED;
      } else if (isLeader) {
        nextCode = CODE_LEADER;
        nextColor = COLOR_LEADER;
      } else if (d.id % 5 === 0) {
        nextCode = CODE_HEAVY;
        nextColor = COLOR_HEAVY;
      }

      if (colorCodes[i] !== nextCode) {
        colorCodes[i] = nextCode;
        chassisMesh.setColorAt(i, nextColor);
        colorChanged = true;
      }
    }

    chassisMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    armsMesh.instanceMatrix.needsUpdate = true;
    rotorsMesh.instanceMatrix.needsUpdate = true;
    leaderHaloMesh.instanceMatrix.needsUpdate = true;
    selectBracketMesh.instanceMatrix.needsUpdate = true;

    if (colorChanged && chassisMesh.instanceColor) {
      chassisMesh.instanceColor.needsUpdate = true;
    }
  };

  const pickDroneId = (raycaster: THREE.Raycaster): number | null => {
    if (disposed || !group.visible || chassisMesh.count === 0) {
      return null;
    }
    const hits = raycaster.intersectObject(chassisMesh, false);
    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i].instanceId;
      if (idx === undefined || idx < 0 || idx >= instanceIdToDroneId.length) continue;
      const droneId = instanceIdToDroneId[idx];
      if (lastHiddenIds && lastHiddenIds.has(droneId)) continue;
      return droneId;
    }
    return null;
  };

  const getStats = (): InstancedDroneLayerStats => ({
    drawCalls: DRAW_CALL_COUNT,
    instanceCount,
    capacity,
  });

  const dispose = () => {
    if (disposed) return;
    disposed = true;

    const meshes = [
      chassisMesh,
      canopyMesh,
      armsMesh,
      rotorsMesh,
      leaderHaloMesh,
      selectBracketMesh,
    ];
    for (let i = 0; i < meshes.length; i++) {
      group.remove(meshes[i]);
      meshes[i].dispose();
    }

    chassisGeo.dispose();
    canopyGeo.dispose();
    armsGeo.dispose();
    rotorsGeo.dispose();
    leaderHaloGeo.dispose();
    selectBracketGeo.dispose();

    chassisMat.dispose();
    canopyMat.dispose();
    armsMat.dispose();
    rotorsMat.dispose();
    leaderHaloMat.dispose();
    selectBracketMat.dispose();

    instanceIdToDroneId.length = 0;
    instanceCount = 0;
    lastHiddenIds = undefined;
  };

  return {
    group,
    update,
    pickDroneId,
    getStats,
    dispose,
  };
}
