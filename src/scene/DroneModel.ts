import * as THREE from 'three';

// Shared geometries and materials for maximum performance across 64+ drones
let sharedGeometries: {
  chassis?: THREE.BufferGeometry;
  canopy?: THREE.BufferGeometry;
  gimbal?: THREE.BufferGeometry;
  lens?: THREE.BufferGeometry;
  arm?: THREE.BufferGeometry;
  motor?: THREE.BufferGeometry;
  propeller?: THREE.BufferGeometry;
  strobe?: THREE.BufferGeometry;
  leaderRing?: THREE.BufferGeometry;
  selectBracket?: THREE.BufferGeometry;
  proximitySphere?: THREE.BufferGeometry;
  proximityRing?: THREE.BufferGeometry;
  downwash?: THREE.BufferGeometry;
  beaconRing?: THREE.BufferGeometry;
} = {};

let sharedMaterials: {
  chassis?: THREE.MeshStandardMaterial;
  chassisFault?: THREE.MeshStandardMaterial;
  canopy?: THREE.MeshStandardMaterial;
  arms?: THREE.MeshStandardMaterial;
  motors?: THREE.MeshStandardMaterial;
  props?: THREE.MeshStandardMaterial;
  strobePort?: THREE.MeshStandardMaterial;
  strobeStbd?: THREE.MeshStandardMaterial;
  strobeTail?: THREE.MeshStandardMaterial;
  strobeFault?: THREE.MeshStandardMaterial;
  leaderHalo?: THREE.MeshBasicMaterial;
  selectBracket?: THREE.MeshBasicMaterial;
  beaconRing?: THREE.MeshBasicMaterial;
  lens?: THREE.MeshStandardMaterial;
} = {};

function initSharedAssets() {
  if (sharedGeometries.chassis) return;

  // 1. Chassis: Aerodynamic beveled hex pod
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

  sharedGeometries.chassis = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.05
  });
  sharedGeometries.chassis.rotateX(-Math.PI / 2);
  sharedGeometries.chassis.center();

  // 2. Canopy top dome
  sharedGeometries.canopy = new THREE.CylinderGeometry(0.24, 0.32, 0.12, 8);

  // 3. Forward gimbal camera
  sharedGeometries.gimbal = new THREE.SphereGeometry(0.12, 8, 8);
  sharedGeometries.lens = new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8);
  sharedGeometries.lens.rotateX(Math.PI / 2);

  // 4. Rotor arms: diagonal tubes
  sharedGeometries.arm = new THREE.CylinderGeometry(0.035, 0.035, 1.25, 6);
  sharedGeometries.arm.rotateZ(Math.PI / 2);

  // 5. Motor nacelles
  sharedGeometries.motor = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 8);

  // 6. Spinning propeller blades
  sharedGeometries.propeller = new THREE.BoxGeometry(0.68, 0.015, 0.06);

  // 7. Navigation strobes
  sharedGeometries.strobe = new THREE.SphereGeometry(0.04, 6, 6);

  // 8. Leader halo ring
  sharedGeometries.leaderRing = new THREE.RingGeometry(1.2, 1.35, 24);
  sharedGeometries.leaderRing.rotateX(-Math.PI / 2);

  // 9. Selection bracket
  sharedGeometries.selectBracket = new THREE.RingGeometry(1.6, 1.75, 4);
  sharedGeometries.selectBracket.rotateX(-Math.PI / 2);
  sharedGeometries.selectBracket.rotateY(Math.PI / 4);

  // 10. Proximity / collision buffer sphere (radius 2.4m = 4.8m safety envelope)
  sharedGeometries.proximitySphere = new THREE.SphereGeometry(2.4, 16, 12);

  // 11. Proximity hazard perimeter ring
  sharedGeometries.proximityRing = new THREE.RingGeometry(2.3, 2.5, 32);
  sharedGeometries.proximityRing.rotateX(-Math.PI / 2);

  // 12. Shared downwash disc & subtle status beacon ring (no per-drone BufferGeometry leaks)
  sharedGeometries.downwash = new THREE.RingGeometry(0.1, 2.1, 20);
  sharedGeometries.downwash.rotateX(-Math.PI / 2);

  sharedGeometries.beaconRing = new THREE.RingGeometry(0.46, 0.56, 20);
  sharedGeometries.beaconRing.rotateX(-Math.PI / 2);

  // High-contrast PBR Materials so drones stay unmistakable against skyscrapers & park grass
  sharedMaterials.chassis = new THREE.MeshStandardMaterial({
    color: 0x38506b,
    metalness: 0.55,
    roughness: 0.34,
  });

  sharedMaterials.chassisFault = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    metalness: 0.45,
    roughness: 0.45,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.5,
  });

  sharedMaterials.canopy = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.45,
    roughness: 0.22,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.55,
  });

  sharedMaterials.arms = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.5,
    roughness: 0.4,
  });

  sharedMaterials.motors = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.72,
    roughness: 0.25,
  });

  sharedMaterials.props = new THREE.MeshStandardMaterial({
    color: 0xbde6ff,
    transparent: true,
    opacity: 0.72,
    metalness: 0.1,
    roughness: 0.65,
  });

  sharedMaterials.strobePort = new THREE.MeshStandardMaterial({
    color: 0xff453a,
    emissive: 0xff2d20,
    emissiveIntensity: 2.2,
  });

  sharedMaterials.strobeStbd = new THREE.MeshStandardMaterial({
    color: 0x32d74b,
    emissive: 0x20d040,
    emissiveIntensity: 2.2,
  });

  sharedMaterials.strobeTail = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.8,
  });

  sharedMaterials.strobeFault = new THREE.MeshStandardMaterial({
    color: 0xf06b72,
    emissive: 0xf06b72,
    emissiveIntensity: 3.5,
  });

  sharedMaterials.leaderHalo = new THREE.MeshBasicMaterial({
    color: 0x51dea3,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  sharedMaterials.selectBracket = new THREE.MeshBasicMaterial({
    color: 0x8ad2ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  sharedMaterials.beaconRing = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });

  sharedMaterials.lens = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.4,
    roughness: 0.1,
  });
}

export interface Drone3DComposite {
  group: THREE.Group;
  propellers: THREE.Mesh[];
  leaderHalo: THREE.Mesh;
  selectBracket: THREE.Mesh;
  strobeTail: THREE.Mesh;
  chassisMesh: THREE.Mesh;
  proximitySphere: THREE.Mesh;
  proximityRing: THREE.Mesh;
  currentAssetSource: 'procedural' | 'glb';
  currentAssetId: string | undefined;
  swapVisualModel(glbClone: THREE.Group | null, assetId?: string): void;
  dispose(): void;
  update(
    pos: { x: number; y: number; z: number },
    heading: number,
    pitch: number,
    roll: number,
    isLeader: boolean,
    isSelected: boolean,
    isFaulted: boolean,
    dt: number,
    proximityLevel?: number,
    avoidRadius?: number,
    groundY?: number,
    showSpheres?: boolean
  ): void;
}

export function createProceduralDrone(id: number): Drone3DComposite {
  initSharedAssets();

  const group = new THREE.Group();
  group.name = `drone_${id}`;
  group.userData = { droneId: id };

  // Scaled Visual Model Root (3.8x for unmistakable tactical silhouette in urban canyons)
  const visualRoot = new THREE.Group();
  visualRoot.scale.set(3.8, 3.8, 3.8);
  group.add(visualRoot);

  // Separate procedural model root so GLB models can swap in cleanly without losing overlays
  const proceduralRoot = new THREE.Group();
  proceduralRoot.name = `drone_${id}_procedural`;
  visualRoot.add(proceduralRoot);

  // Dedicated slot for artist-swappable GLB model (in world-meter group space)
  const glbSlot = new THREE.Group();
  glbSlot.name = `drone_${id}_glb_slot`;
  glbSlot.visible = false;
  group.add(glbSlot);

  // 1. Central Carbon Chassis
  const chassisMesh = new THREE.Mesh(sharedGeometries.chassis, sharedMaterials.chassis);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = false;
  proceduralRoot.add(chassisMesh);

  // 2. Top Navigation / Sensor Dome
  const canopy = new THREE.Mesh(sharedGeometries.canopy, sharedMaterials.canopy);
  canopy.position.y = 0.16;
  proceduralRoot.add(canopy);

  // 3. Forward Gimbal Camera
  const gimbal = new THREE.Mesh(sharedGeometries.gimbal, sharedMaterials.motors);
  gimbal.position.set(0, -0.06, 0.42);
  const lens = new THREE.Mesh(sharedGeometries.lens, sharedMaterials.lens);
  lens.position.set(0, -0.06, 0.52);
  proceduralRoot.add(gimbal);
  proceduralRoot.add(lens);

  // 4. Diagonal Carbon Fiber Arms (X-quad configuration)
  const arm1 = new THREE.Mesh(sharedGeometries.arm, sharedMaterials.arms);
  arm1.rotation.y = Math.PI / 4;
  arm1.castShadow = true;
  proceduralRoot.add(arm1);

  const arm2 = new THREE.Mesh(sharedGeometries.arm, sharedMaterials.arms);
  arm2.rotation.y = -Math.PI / 4;
  arm2.castShadow = true;
  proceduralRoot.add(arm2);

  // 5. Motor nacelles & Spinning Propellers
  const armOffset = 0.62;
  const motorPositions = [
    { x: armOffset * 0.707, z: armOffset * 0.707, dir: 1 },  // front right
    { x: -armOffset * 0.707, z: armOffset * 0.707, dir: -1 }, // front left
    { x: armOffset * 0.707, z: -armOffset * 0.707, dir: -1 }, // rear right
    { x: -armOffset * 0.707, z: -armOffset * 0.707, dir: 1 }  // rear left
  ];

  const propellers: THREE.Mesh[] = [];

  motorPositions.forEach((m) => {
    const motor = new THREE.Mesh(sharedGeometries.motor, sharedMaterials.motors);
    motor.position.set(m.x, 0.08, m.z);
    motor.castShadow = false;
    proceduralRoot.add(motor);

    const prop = new THREE.Mesh(sharedGeometries.propeller, sharedMaterials.props);
    prop.position.set(m.x, 0.17, m.z);
    proceduralRoot.add(prop);
    propellers.push(prop);
  });

  // 6. Navigation Strobes (shared across overlays)
  const strobePort = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobePort);
  strobePort.position.set(-armOffset * 0.707, 0.12, armOffset * 0.707);
  proceduralRoot.add(strobePort);

  const strobeStbd = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobeStbd);
  strobeStbd.position.set(armOffset * 0.707, 0.12, armOffset * 0.707);
  proceduralRoot.add(strobeStbd);

  const strobeTail = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobeTail);
  strobeTail.position.set(0, 0.12, -armOffset * 0.707);
  visualRoot.add(strobeTail);

  // Subtle always-on glow beacon ring so drones stay easy to spot at distance (zero point-light cost)
  const beaconRing = new THREE.Mesh(sharedGeometries.beaconRing, sharedMaterials.beaconRing);
  beaconRing.position.y = 0.24;
  visualRoot.add(beaconRing);

  // 7. Leader Halo Ring
  const leaderHalo = new THREE.Mesh(sharedGeometries.leaderRing, sharedMaterials.leaderHalo);
  leaderHalo.position.y = 0.26;
  leaderHalo.visible = false;
  visualRoot.add(leaderHalo);

  // 8. Selection Target Bracket
  const selectBracket = new THREE.Mesh(sharedGeometries.selectBracket, sharedMaterials.selectBracket);
  selectBracket.position.y = 0.06;
  selectBracket.visible = false;
  visualRoot.add(selectBracket);

  // 9. Semi-transparent Proximity Sphere (Solid translucent surface)
  const proximityMat = new THREE.MeshStandardMaterial({
    color: 0xf5b84b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    roughness: 0.25,
    metalness: 0.1,
    emissive: 0xf5b84b,
    emissiveIntensity: 0.35,
    side: THREE.FrontSide,
  });
  const proximitySphere = new THREE.Mesh(sharedGeometries.proximitySphere, proximityMat);
  proximitySphere.visible = false;
  group.add(proximitySphere);

  // 9b. Proximity Wireframe Lattice Overlay for radar depth perception
  const proximityWireMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const proximityWire = new THREE.Mesh(sharedGeometries.proximitySphere, proximityWireMat);
  proximityWire.visible = false;
  group.add(proximityWire);

  // 10. Proximity Hazard Perimeter Ring
  const proximityRingMat = new THREE.MeshBasicMaterial({
    color: 0xf5b84b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const proximityRing = new THREE.Mesh(sharedGeometries.proximityRing, proximityRingMat);
  proximityRing.position.y = 0.02;
  proximityRing.visible = false;
  group.add(proximityRing);

  // 11. Ground Downwash Shadow / Airflow Projection Disc (reuses shared geometry)
  const downwashMat = new THREE.MeshBasicMaterial({
    color: 0x050a12,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const downwashDisc = new THREE.Mesh(sharedGeometries.downwash, downwashMat);
  downwashDisc.position.y = -0.5;
  group.add(downwashDisc);

  let propAngle = 0;
  let strobeTimer = 0;
  let glbRotors: Array<{ node: THREE.Object3D; dir: number }> = [];
  let currentAssetSource: 'procedural' | 'glb' = 'procedural';
  let currentAssetId: string | undefined;

  const swapVisualModel = (glbClone: THREE.Group | null, assetId?: string) => {
    while (glbSlot.children.length > 0) {
      glbSlot.remove(glbSlot.children[0]);
    }
    glbRotors = [];

    if (glbClone) {
      const matchedRoots = new Set<THREE.Object3D>();
      glbClone.traverse((child) => {
        if (child.name && /^(rotor|prop)/i.test(child.name)) {
          // Only spin top-level rotor nodes — never also push GLTFLoader split child meshes (Rotor_FL_1..4)
          let ancestor: THREE.Object3D | null = child.parent;
          let insideMatchedRotor = false;
          while (ancestor && ancestor !== glbClone) {
            if (matchedRoots.has(ancestor)) {
              insideMatchedRotor = true;
              break;
            }
            ancestor = ancestor.parent;
          }
          if (!insideMatchedRotor) {
            matchedRoots.add(child);
            const idx = glbRotors.length;
            const dir = /_(FR|RL|1|3|5)\b/i.test(child.name) ? -1 : /_(FL|RR|0|2|4)\b/i.test(child.name) ? 1 : (idx % 2 === 0 ? 1 : -1);
            glbRotors.push({ node: child, dir });
          }
        }
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = false;
          mesh.userData.droneId = id;
        }
      });
      glbSlot.add(glbClone);
      glbSlot.visible = true;
      proceduralRoot.visible = false;
      currentAssetSource = 'glb';
      currentAssetId = assetId;
    } else {
      glbSlot.visible = false;
      proceduralRoot.visible = true;
      currentAssetSource = 'procedural';
      currentAssetId = undefined;
    }
  };

  const dispose = () => {
    while (glbSlot.children.length > 0) {
      glbSlot.remove(glbSlot.children[0]);
    }
    glbRotors = [];
    proximityMat.dispose();
    proximityWireMat.dispose();
    proximityRingMat.dispose();
    downwashMat.dispose();
  };

  const composite: Drone3DComposite = {
    group,
    propellers,
    leaderHalo,
    selectBracket,
    strobeTail,
    chassisMesh,
    proximitySphere,
    proximityRing,
    get currentAssetSource() {
      return currentAssetSource;
    },
    get currentAssetId() {
      return currentAssetId;
    },
    swapVisualModel,
    dispose,
    update(pos, heading, pitch, roll, isLeader, isSelected, isFaulted, dt, proximityLevel = 0, avoidRadius = 2.4, groundY = 0, showSpheres = true) {
      const nowMs = performance.now();

      // Position update
      group.position.set(pos.x, pos.y, pos.z);

      // Orientation
      group.rotation.y = heading;
      group.rotation.x = pitch;
      group.rotation.z = roll;

      // Update downwash shadow disc projection relative to drone
      const aglAltitude = Math.max(0.2, pos.y - groundY);
      if (aglAltitude < 60) {
        downwashDisc.visible = true;
        downwashDisc.position.set(0, -aglAltitude + 0.08, 0);
        downwashDisc.rotation.x = -pitch;
        downwashDisc.rotation.z = -roll;
        const shadowScale = 1.0 + Math.min(2.5, aglAltitude * 0.04);
        downwashDisc.scale.set(shadowScale, shadowScale, shadowScale);
        downwashMat.opacity = Math.max(0.08, 0.42 * (1.0 - aglAltitude / 60));
      } else {
        downwashDisc.visible = false;
      }

      // Animate propellers / GLB rotors (spin fast unless faulted)
      const propSpeed = isFaulted ? 4.0 : 38.0;
      propAngle += propSpeed * dt;
      if (currentAssetSource === 'glb' && glbRotors.length > 0) {
        for (let i = 0; i < glbRotors.length; i++) {
          glbRotors[i].node.rotation.y = propAngle * glbRotors[i].dir;
        }
      } else {
        for (let i = 0; i < propellers.length; i++) {
          propellers[i].rotation.y = propAngle * motorPositions[i].dir;
        }
      }

      // Leader beacon visibility and subtle pulse (horizontal XZ ring spins around Y axis)
      leaderHalo.visible = isLeader;
      if (isLeader) {
        leaderHalo.rotation.y += 1.5 * dt;
        const scale = 1.0 + Math.sin(nowMs * 0.006) * 0.12;
        leaderHalo.scale.set(scale, scale, scale);
      }

      // Selection bracket animation (horizontal XZ ring spins around Y axis)
      selectBracket.visible = isSelected;
      if (isSelected) {
        selectBracket.rotation.y -= 2.0 * dt;
      }

      // Red Semi-Transparent Proximity Sphere Visualization
      if (showSpheres && proximityLevel > 0.01) {
        proximitySphere.visible = true;
        proximityWire.visible = true;
        proximityRing.visible = true;

        const redColor = 0xef4444;
        const emissiveRed = 0xb91c1c;
        const wireColor = 0xfca5a5;

        proximityMat.color.setHex(redColor);
        proximityMat.emissive.setHex(emissiveRed);
        proximityWireMat.color.setHex(wireColor);
        proximityRingMat.color.setHex(redColor);

        proximityMat.opacity = Math.min(0.65, 0.28 + proximityLevel * 0.35);
        proximityWireMat.opacity = Math.min(0.75, 0.35 + proximityLevel * 0.40);
        proximityRingMat.opacity = Math.min(0.90, 0.45 + proximityLevel * 0.45);

        const baseRadius = Math.max(3.6, avoidRadius);
        const scaleRatio = baseRadius / 2.4;
        const pulse = (1.0 + Math.sin(nowMs * 0.016) * (0.03 + proximityLevel * 0.05)) * scaleRatio;

        proximitySphere.scale.set(pulse, pulse, pulse);
        proximityWire.scale.set(pulse, pulse, pulse);
        proximityRing.scale.set(scaleRatio, scaleRatio, scaleRatio);

        proximityRing.rotation.y += (2.0 + proximityLevel * 2.0) * dt;
      } else {
        proximitySphere.visible = false;
        proximityWire.visible = false;
        proximityRing.visible = false;
      }

      // Strobe flash & fault state
      strobeTimer += dt;
      if (strobeTimer > 0.6) strobeTimer = 0;
      strobeTail.visible = isFaulted ? (strobeTimer < 0.3) : (strobeTimer < 0.1);
      strobeTail.material = isFaulted ? sharedMaterials.strobeFault! : sharedMaterials.strobeTail!;

      if (currentAssetSource === 'procedural') {
        chassisMesh.material = isFaulted ? sharedMaterials.chassisFault! : sharedMaterials.chassis!;
      }
      beaconRing.visible = !isLeader;
    }
  };

  return composite;
}
