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

  // PBR Materials with varied roughness and metalness
  sharedMaterials.chassis = new THREE.MeshStandardMaterial({
    color: 0x1B2838,
    metalness: 0.85,
    roughness: 0.28,
  });

  sharedMaterials.chassisFault = new THREE.MeshStandardMaterial({
    color: 0x5a181b,
    metalness: 0.6,
    roughness: 0.5,
  });

  sharedMaterials.canopy = new THREE.MeshStandardMaterial({
    color: 0x45b9f4,
    metalness: 0.9,
    roughness: 0.15,
  });

  sharedMaterials.arms = new THREE.MeshStandardMaterial({
    color: 0x101925,
    metalness: 0.7,
    roughness: 0.45,
  });

  sharedMaterials.motors = new THREE.MeshStandardMaterial({
    color: 0x2A384A,
    metalness: 0.95,
    roughness: 0.2,
  });

  sharedMaterials.props = new THREE.MeshStandardMaterial({
    color: 0x8ad2ff,
    transparent: true,
    opacity: 0.65,
    metalness: 0.1,
    roughness: 0.8,
  });

  sharedMaterials.strobePort = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2020,
    emissiveIntensity: 2.0,
  });

  sharedMaterials.strobeStbd = new THREE.MeshStandardMaterial({
    color: 0x30d158,
    emissive: 0x20d040,
    emissiveIntensity: 2.0,
  });

  sharedMaterials.strobeTail = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.5,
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
    opacity: 0.85,
  });

  sharedMaterials.selectBracket = new THREE.MeshBasicMaterial({
    color: 0x8ad2ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });

  sharedMaterials.lens = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x0088aa,
    emissiveIntensity: 1.0,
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

  // Scaled Visual Model Root (2.8x larger so quadcopters are crisp and highly visible across urban canyons)
  const visualRoot = new THREE.Group();
  visualRoot.scale.set(2.8, 2.8, 2.8);
  group.add(visualRoot);

  // 1. Central Carbon Chassis
  const chassisMesh = new THREE.Mesh(sharedGeometries.chassis, sharedMaterials.chassis);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  visualRoot.add(chassisMesh);

  // 2. Top Navigation / Sensor Dome
  const canopy = new THREE.Mesh(sharedGeometries.canopy, sharedMaterials.canopy);
  canopy.position.y = 0.16;
  visualRoot.add(canopy);

  // 3. Forward Gimbal Camera
  const gimbal = new THREE.Mesh(sharedGeometries.gimbal, sharedMaterials.motors);
  gimbal.position.set(0, -0.06, 0.42);
  const lens = new THREE.Mesh(sharedGeometries.lens, sharedMaterials.lens);
  lens.position.set(0, -0.06, 0.52);
  visualRoot.add(gimbal);
  visualRoot.add(lens);

  // 4. Diagonal Carbon Fiber Arms (X-quad configuration)
  const arm1 = new THREE.Mesh(sharedGeometries.arm, sharedMaterials.arms);
  arm1.rotation.y = Math.PI / 4;
  arm1.castShadow = true;
  visualRoot.add(arm1);

  const arm2 = new THREE.Mesh(sharedGeometries.arm, sharedMaterials.arms);
  arm2.rotation.y = -Math.PI / 4;
  arm2.castShadow = true;
  visualRoot.add(arm2);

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
    motor.castShadow = true;
    visualRoot.add(motor);

    const prop = new THREE.Mesh(sharedGeometries.propeller, sharedMaterials.props);
    prop.position.set(m.x, 0.17, m.z);
    visualRoot.add(prop);
    propellers.push(prop);
  });

  // 6. Navigation Strobes
  const strobePort = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobePort);
  strobePort.position.set(-armOffset * 0.707, 0.12, armOffset * 0.707);
  visualRoot.add(strobePort);

  const strobeStbd = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobeStbd);
  strobeStbd.position.set(armOffset * 0.707, 0.12, armOffset * 0.707);
  visualRoot.add(strobeStbd);

  const strobeTail = new THREE.Mesh(sharedGeometries.strobe, sharedMaterials.strobeTail);
  strobeTail.position.set(0, 0.12, -armOffset * 0.707);
  visualRoot.add(strobeTail);

  // 7. Leader Halo Ring
  const leaderHalo = new THREE.Mesh(sharedGeometries.leaderRing, sharedMaterials.leaderHalo);
  leaderHalo.position.y = 0.25;
  leaderHalo.visible = false;
  visualRoot.add(leaderHalo);

  // 8. Selection Target Bracket
  const selectBracket = new THREE.Mesh(sharedGeometries.selectBracket, sharedMaterials.selectBracket);
  selectBracket.position.y = 0.05;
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

  // 11. Ground Downwash Shadow / Airflow Projection Disc
  const downwashMat = new THREE.MeshBasicMaterial({
    color: 0x050a12,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const downwashGeo = new THREE.RingGeometry(0.1, 1.8, 24);
  downwashGeo.rotateX(-Math.PI / 2);
  const downwashDisc = new THREE.Mesh(downwashGeo, downwashMat);
  downwashDisc.position.y = -0.5;
  group.add(downwashDisc);

  let propAngle = 0;
  let strobeTimer = 0;

  return {
    group,
    propellers,
    leaderHalo,
    selectBracket,
    strobeTail,
    chassisMesh,
    proximitySphere,
    proximityRing,
    update(pos, heading, pitch, roll, isLeader, isSelected, isFaulted, dt, proximityLevel = 0, avoidRadius = 2.4, groundY = 0, showSpheres = true) {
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
        // Position disc at ground elevation in local coordinates
        downwashDisc.position.set(0, -aglAltitude + 0.05, 0);
        // Keep downwash horizontal relative to ground regardless of drone tilt
        downwashDisc.rotation.x = -pitch;
        downwashDisc.rotation.z = -roll;
        // Shadow expands and softens with altitude
        const shadowScale = 1.0 + Math.min(2.5, aglAltitude * 0.04);
        downwashDisc.scale.set(shadowScale, shadowScale, shadowScale);
        downwashMat.opacity = Math.max(0.08, 0.45 * (1.0 - aglAltitude / 60));
      } else {
        downwashDisc.visible = false;
      }

      // Animate propellers (spin fast unless faulted)
      const propSpeed = isFaulted ? 4.0 : 38.0;
      propAngle += propSpeed * dt;
      propellers.forEach((p, idx) => {
        p.rotation.y = propAngle * motorPositions[idx].dir;
      });

      // Leader beacon visibility and subtle pulse
      leaderHalo.visible = isLeader;
      if (isLeader) {
        leaderHalo.rotation.z += 1.5 * dt;
        const scale = 1.0 + Math.sin(Date.now() * 0.006) * 0.12;
        leaderHalo.scale.set(scale, scale, scale);
      }

      // Selection bracket animation
      selectBracket.visible = isSelected;
      if (isSelected) {
        selectBracket.rotation.z -= 2.0 * dt;
      }

      // Red Semi-Transparent Proximity Sphere Visualization
      // Triggered when a drone enters the avoidBuffer distance of another drone, and can be toggled via UI
      if (showSpheres && proximityLevel > 0.01) {
        proximitySphere.visible = true;
        proximityWire.visible = true;
        proximityRing.visible = true;

        // Vivid red semi-transparent shell
        const redColor = 0xef4444; // Warning ruby red
        const emissiveRed = 0xb91c1c; // Deep red glow
        const wireColor = 0xfca5a5; // Soft red lattice overlay

        proximityMat.color.setHex(redColor);
        proximityMat.emissive.setHex(emissiveRed);
        proximityWireMat.color.setHex(wireColor);
        proximityRingMat.color.setHex(redColor);

        // Semi-transparent surface opacity: 0.30 - 0.65
        proximityMat.opacity = Math.min(0.65, 0.28 + proximityLevel * 0.35);
        proximityWireMat.opacity = Math.min(0.75, 0.35 + proximityLevel * 0.40);
        proximityRingMat.opacity = Math.min(0.90, 0.45 + proximityLevel * 0.45);

        // Pulse scale based on proximity intensity and target buffer radius
        const baseRadius = Math.max(3.0, avoidRadius); // Cleanly envelops the 2.8x scaled drone
        const scaleRatio = baseRadius / 2.4;
        const pulseRate = 0.016;
        const pulse = (1.0 + Math.sin(Date.now() * pulseRate) * (0.03 + proximityLevel * 0.05)) * scaleRatio;

        proximitySphere.scale.set(pulse, pulse, pulse);
        proximityWire.scale.set(pulse, pulse, pulse);
        proximityRing.scale.set(scaleRatio, scaleRatio, scaleRatio);

        // Spin the hazard perimeter ring
        proximityRing.rotation.z += (2.0 + proximityLevel * 2.0) * dt;
      } else {
        proximitySphere.visible = false;
        proximityWire.visible = false;
        proximityRing.visible = false;
      }

      // Strobe flash
      strobeTimer += dt;
      if (strobeTimer > 0.6) strobeTimer = 0;
      strobeTail.visible = isFaulted ? (strobeTimer < 0.3) : (strobeTimer < 0.1);

      // Fault material switch
      chassisMesh.material = isFaulted ? sharedMaterials.chassisFault! : sharedMaterials.chassis!;
    }
  };
}
