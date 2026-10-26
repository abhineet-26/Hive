import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { simulationEngine } from '../simulation/engine';
import { createProceduralDrone, Drone3DComposite } from './DroneModel';
import { createEnvironmentSystem, Environment3DSystem, getTerrainElevation } from './EnvironmentScene';
import { CameraMode, SimulationControlState } from '../types/simulation';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface ThreeCanvasProps {
  controls: SimulationControlState;
  onSelectDrone: (id: number) => void;
  className?: string;
  onCameraModeChange?: (mode: CameraMode) => void;
}

export const ThreeCanvas: React.FC<ThreeCanvasProps> = ({
  controls,
  onSelectDrone,
  className = '',
  onCameraModeChange
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef(controls);
  controlsRef.current = controls;

  // Scene references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const drones3DMap = useRef<Map<number, Drone3DComposite>>(new Map());
  const envSystemRef = useRef<Environment3DSystem | null>(null);

  // Quick view state for camera HUD
  const [activeQuickView, setActiveQuickView] = useState<CameraMode>(controls.cameraMode || 'ORBIT_FREE');
  const [nearMissCount, setNearMissCount] = useState<number>(0);
  const [cameraTelemetry, setCameraTelemetry] = useState({ azimuth: 45, elevation: 32, distance: 380 });

  // Camera damping state (spherical coordinates relative to target)
  const cameraTargetRef = useRef(new THREE.Vector3(0, 50, 0));
  const targetLookAtRef = useRef(new THREE.Vector3(0, 50, 0));
  const cameraRadiusRef = useRef(380);
  const targetRadiusRef = useRef(380);
  const cameraAzimuthRef = useRef(0.7);
  const targetAzimuthRef = useRef(0.7);
  const cameraPolarRef = useRef(1.1);
  const targetPolarRef = useRef(1.1);

  const activeModeRef = useRef<CameraMode>(controls.cameraMode || 'ORBIT_FREE');
  const isMouseDownRef = useRef(false);
  const mouseButtonRef = useRef(0);
  const mousePrevPos = useRef({ x: 0, y: 0 });
  const keysPressed = useRef<{ [key: string]: boolean }>({});

  // Transition to specific camera viewpoint smoothly
  const handleSelectQuickView = useCallback((mode: CameraMode) => {
    setActiveQuickView(mode);
    activeModeRef.current = mode;
    if (onCameraModeChange) {
      onCameraModeChange(mode);
    }

    const leader = simulationEngine.drones.find((d) => d.id === simulationEngine.currentLeaderId && !d.isFaulted)
      || simulationEngine.drones[0];

    const selectedId = controlsRef.current.selectedDroneId;
    const selected = selectedId ? simulationEngine.drones.find((d) => d.id === selectedId) : null;
    const targetDrone = selected || leader;

    // Calculate centroid of active drones
    const activeDrones = simulationEngine.drones.filter((d) => !d.isFaulted);
    const meanPos = activeDrones.reduce(
      (acc, d) => ({ x: acc.x + d.position.x, y: acc.y + d.position.y, z: acc.z + d.position.z }),
      { x: 0, y: 0, z: 0 }
    );
    const count = Math.max(1, activeDrones.length);
    const centroid = new THREE.Vector3(meanPos.x / count, meanPos.y / count, meanPos.z / count);

    switch (mode) {
      case 'TOP_DOWN':
        // Straight top-down view centered on the swarm centroid
        targetPolarRef.current = 0.05; // ~3 degrees from zenith
        targetRadiusRef.current = 460;
        targetLookAtRef.current.set(centroid.x, Math.max(20, centroid.y), centroid.z);
        break;

      case 'FOLLOW_LEADER':
        // Close tactical track on leader drone
        if (leader) {
          targetLookAtRef.current.set(leader.position.x, leader.position.y, leader.position.z);
          targetRadiusRef.current = 95;
          targetPolarRef.current = 1.15;
          targetAzimuthRef.current = leader.heading + Math.PI;
        }
        break;

      case 'SIDE_PROFILE':
        // Horizontal horizon profile for inspecting vertical separation & flight levels
        targetPolarRef.current = 1.54; // 88° elevation (nearly horizontal)
        targetAzimuthRef.current = 0.0;
        targetRadiusRef.current = 340;
        targetLookAtRef.current.set(centroid.x, centroid.y || 65, centroid.z);
        break;

      case 'ISOMETRIC':
        // Classic 45° bird's eye tactical isometric perspective
        targetPolarRef.current = 0.95; // ~55°
        targetAzimuthRef.current = Math.PI / 4; // 45°
        targetRadiusRef.current = 380;
        targetLookAtRef.current.set(centroid.x, centroid.y || 50, centroid.z);
        break;

      case 'FREE_VIEW':
        // Full free exploration camera view
        targetPolarRef.current = 1.15;
        targetRadiusRef.current = 220;
        targetLookAtRef.current.set(centroid.x, Math.max(30, centroid.y), centroid.z);
        break;

      case 'CHASE_CAM':
        // Chase camera positioned directly behind drone forward vector
        if (targetDrone) {
          targetLookAtRef.current.set(targetDrone.position.x, targetDrone.position.y, targetDrone.position.z);
          targetRadiusRef.current = 45;
          targetPolarRef.current = 1.32;
          targetAzimuthRef.current = targetDrone.heading + Math.PI;
        }
        break;

      case 'FOLLOW_SELECTED':
        if (selected) {
          targetLookAtRef.current.set(selected.position.x, selected.position.y, selected.position.z);
          targetRadiusRef.current = 75;
          targetPolarRef.current = 1.20;
        }
        break;

      case 'ORBIT_FREE':
      default:
        // Keep current coordinates, free orbital navigation
        break;
    }
  }, [onCameraModeChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Detect software WebGL guard per Three.js skill
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 1. Scene & Atmosphere
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x0e141c);
    scene.fog = new THREE.FogExp2(0x0e141c, 0.0018);

    // 2. Camera
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(45, width / height, 1, 3500);
    cameraRef.current = camera;
    camera.position.set(220, 260, 320);

    // 3. Renderer with ACESFilmicToneMapping
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // Studio Environment Reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 4. Studio PBR Lighting Rig
    const ambientLight = new THREE.HemisphereLight(0x8ad2ff, 0x151f2d, 0.85);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfffaed, 2.2);
    sunLight.position.set(350, 500, 250);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 50;
    sunLight.shadow.camera.far = 1200;
    const d = 450;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x45b9f4, 0.7);
    fillLight.position.set(-200, 180, -200);
    scene.add(fillLight);

    // 5. Build Environment System
    const envSystem = createEnvironmentSystem(simulationEngine.activeScenarioId, simulationEngine.obstacles);
    envSystemRef.current = envSystem;
    scene.add(envSystem.group);

    // 6. Build Drones Group
    const dronesGroup = new THREE.Group();
    dronesGroup.name = 'drones_group';
    scene.add(dronesGroup);

    // Drop line for selected drone
    const dropLineGeo = new THREE.BufferGeometry();
    dropLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0]), 3));
    const dropLineMat = new THREE.LineDashedMaterial({
      color: 0x45b9f4,
      dashSize: 3,
      gapSize: 2,
      transparent: true,
      opacity: 0.8,
    });
    const dropLineMesh = new THREE.Line(dropLineGeo, dropLineMat);
    dropLineMesh.visible = false;
    scene.add(dropLineMesh);

    // Dynamic Proximity Conflict Lines between encroaching drones
    const maxConflictLines = 64;
    const conflictPositions = new Float32Array(maxConflictLines * 6);
    const conflictGeo = new THREE.BufferGeometry();
    conflictGeo.setAttribute('position', new THREE.BufferAttribute(conflictPositions, 3));
    const conflictMat = new THREE.LineBasicMaterial({
      color: 0xf06b72,
      transparent: true,
      opacity: 0.95,
      linewidth: 2,
    });
    const conflictLinesMesh = new THREE.LineSegments(conflictGeo, conflictMat);
    scene.add(conflictLinesMesh);

    // Populate Drones
    const populateDrones = () => {
      drones3DMap.current.forEach((d) => dronesGroup.remove(d.group));
      drones3DMap.current.clear();

      simulationEngine.drones.forEach((d) => {
        const drone3D = createProceduralDrone(d.id);
        drones3DMap.current.set(d.id, drone3D);
        dronesGroup.add(drone3D.group);
      });
    };
    populateDrones();

    // 7. Raycasting for Drone Selection
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onPointerDown = (e: MouseEvent) => {
      isMouseDownRef.current = true;
      mouseButtonRef.current = e.button;
      mousePrevPos.current = { x: e.clientX, y: e.clientY };

      if (e.button === 0) {
        const rect = container.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(dronesGroup.children, true);
        if (intersects.length > 0) {
          let curr: THREE.Object3D | null = intersects[0].object;
          while (curr && curr !== dronesGroup) {
            if (curr.userData && curr.userData.droneId) {
              onSelectDrone(curr.userData.droneId);
              break;
            }
            curr = curr.parent;
          }
        }
      }
    };

    const onPointerMove = (e: MouseEvent) => {
      if (!isMouseDownRef.current) return;
      const dx = e.clientX - mousePrevPos.current.x;
      const dy = e.clientY - mousePrevPos.current.y;
      mousePrevPos.current = { x: e.clientX, y: e.clientY };

      if (mouseButtonRef.current === 0) {
        // Orbit rotate targets smoothly
        targetAzimuthRef.current -= dx * 0.005;
        targetPolarRef.current = Math.max(0.04, Math.min(Math.PI / 2 - 0.02, targetPolarRef.current - dy * 0.005));
        setActiveQuickView('ORBIT_FREE');
        activeModeRef.current = 'ORBIT_FREE';
      } else if (mouseButtonRef.current === 2) {
        // Pan target position
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

        targetLookAtRef.current.addScaledVector(right, -dx * 0.35);
        targetLookAtRef.current.addScaledVector(forward, dy * 0.35);
        setActiveQuickView('ORBIT_FREE');
        activeModeRef.current = 'ORBIT_FREE';
      }
    };

    const onPointerUp = () => {
      isMouseDownRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetRadiusRef.current = Math.max(25, Math.min(1200, targetRadiusRef.current + e.deltaY * 0.5));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    // 7b. Keyboard Navigation Listeners for Free View Exploration
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      keysPressed.current[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };

    container.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // 8. Resize Handler
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // 9. Main Animation / Simulation Render Loop
    let animId: number;
    let lastTime = performance.now();
    let telemetryThrottleTimer = 0;

    const loop = (time: number) => {
      animId = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (time - lastTime) / 1000);
      lastTime = time;

      // Advance simulation physics tick
      simulationEngine.step(dt);

      // Check if drones were added
      if (simulationEngine.drones.length !== drones3DMap.current.size) {
        populateDrones();
      }

      // Check if scenario changed
      if (simulationEngine.activeScenarioId !== envSystemRef.current?.group.userData.scenarioId) {
        envSystem.rebuildEnvironment(simulationEngine.activeScenarioId, simulationEngine.obstacles);
        envSystem.group.userData.scenarioId = simulationEngine.activeScenarioId;
      }

      const currentControls = controlsRef.current;
      const selectedId = currentControls.selectedDroneId;
      const leaderId = simulationEngine.currentLeaderId;
      const avoidBuffer = currentControls.avoidBuffer || 4.8;
      const avoidRadius = avoidBuffer / 2; // e.g. 2.4m radius for 4.8m safety envelope

      // 9b. Keyboard WASD 6-DOF Flight in Free View or Orbit Free Mode
      const isNavMode = activeModeRef.current === 'FREE_VIEW' || activeModeRef.current === 'ORBIT_FREE';
      if (isNavMode && cameraRef.current) {
        let fwdAmount = 0;
        let rightAmount = 0;
        let upAmount = 0;
        const flightSpeed = (keysPressed.current['shift'] ? 260 : 120) * dt;

        if (keysPressed.current['w'] || keysPressed.current['arrowup']) fwdAmount += flightSpeed;
        if (keysPressed.current['s'] || keysPressed.current['arrowdown']) fwdAmount -= flightSpeed;
        if (keysPressed.current['a'] || keysPressed.current['arrowleft']) rightAmount -= flightSpeed;
        if (keysPressed.current['d'] || keysPressed.current['arrowright']) rightAmount += flightSpeed;
        if (keysPressed.current['e'] || keysPressed.current[' ']) upAmount += flightSpeed;
        if (keysPressed.current['q']) upAmount -= flightSpeed;

        if (fwdAmount !== 0 || rightAmount !== 0 || upAmount !== 0) {
          if (activeModeRef.current !== 'FREE_VIEW') {
            activeModeRef.current = 'FREE_VIEW';
            setActiveQuickView('FREE_VIEW');
          }
          const forward = new THREE.Vector3();
          camera.getWorldDirection(forward);
          forward.y = 0;
          forward.normalize();
          const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

          targetLookAtRef.current.addScaledVector(forward, fwdAmount);
          targetLookAtRef.current.addScaledVector(right, rightAmount);
          targetLookAtRef.current.y = Math.max(5, targetLookAtRef.current.y + upAmount);
        }
      }

      // 10. Proximity and Collision Buffer Detection
      let alertCount = 0;
      let conflictLineIdx = 0;
      const posAttr = conflictGeo.attributes.position as THREE.BufferAttribute;
      const dangerDistSq = avoidBuffer * avoidBuffer * 1.35;

      // Find pairwise drone proximity and generate intersection conflict rays
      for (let i = 0; i < simulationEngine.drones.length; i++) {
        const d1 = simulationEngine.drones[i];
        for (let j = i + 1; j < simulationEngine.drones.length; j++) {
          const d2 = simulationEngine.drones[j];
          const dx = d1.position.x - d2.position.x;
          const dy = d1.position.y - d2.position.y;
          const dz = d1.position.z - d2.position.z;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < dangerDistSq && conflictLineIdx < maxConflictLines) {
            conflictPositions[conflictLineIdx * 6 + 0] = d1.position.x;
            conflictPositions[conflictLineIdx * 6 + 1] = d1.position.y;
            conflictPositions[conflictLineIdx * 6 + 2] = d1.position.z;
            conflictPositions[conflictLineIdx * 6 + 3] = d2.position.x;
            conflictPositions[conflictLineIdx * 6 + 4] = d2.position.y;
            conflictPositions[conflictLineIdx * 6 + 5] = d2.position.z;
            conflictLineIdx++;
          }
        }
      }

      conflictGeo.setDrawRange(0, conflictLineIdx * 2);
      posAttr.needsUpdate = true;
      conflictLinesMesh.visible = conflictLineIdx > 0;

      // 11. Update Drone 3D Models with Conditionally Displayed Semi-Transparent Proximity Spheres
      // Condition: ONLY displayed when drones are within active avoidBuffer distance of other drones
      simulationEngine.drones.forEach((d) => {
        const d3D = drones3DMap.current.get(d.id);
        if (d3D) {
          // Minimum distance to any other drone
          let minDistance = 999;
          for (const other of simulationEngine.drones) {
            if (other.id === d.id) continue;
            const dx = d.position.x - other.position.x;
            const dy = d.position.y - other.position.y;
            const dz = d.position.z - other.position.z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist < minDistance) minDistance = dist;
          }

          // Check distance to obstacle collision hulls
          for (const obs of simulationEngine.obstacles) {
            const dx = d.position.x - obs.position.x;
            const dz = d.position.z - obs.position.z;
            const horizDist = Math.sqrt(dx * dx + dz * dz);
            const obsRadius = (obs.radius || obs.size.x / 2);
            const distToHull = horizDist - obsRadius;
            if (d.position.y < obs.position.y + obs.size.y / 2 + 8 && distToHull < minDistance) {
              minDistance = Math.max(0.2, distToHull);
            }
          }

          // Conditionally display semi-transparent proximity sphere ONLY within active avoidBuffer
          let proximityLevel = 0;
          if (minDistance <= avoidBuffer * 1.08) {
            // Normalized intensity: 0.05 at avoidBuffer edge up to 1.0 at critical breach
            proximityLevel = Math.max(0.05, Math.min(1.0, 1.0 - (minDistance - 1.2) / (avoidBuffer * 1.08 - 1.2)));
            alertCount++;
          }

          const groundY = getTerrainElevation(d.position.x, d.position.z, simulationEngine.activeScenarioId);

          d3D.update(
            d.position,
            d.heading,
            d.pitch,
            d.roll,
            d.id === leaderId && !d.isFaulted,
            d.id === selectedId,
            d.isFaulted,
            dt,
            proximityLevel,
            avoidRadius,
            groundY
          );
        }
      });

      // 12. Elevation Drop Line for Selected Drone
      if (selectedId && currentControls.showDropLines) {
        const selDrone = simulationEngine.drones.find((d) => d.id === selectedId);
        if (selDrone) {
          dropLineMesh.visible = true;
          const posDropAttr = dropLineGeo.attributes.position as THREE.BufferAttribute;
          posDropAttr.setXYZ(0, selDrone.position.x, selDrone.position.y, selDrone.position.z);
          posDropAttr.setXYZ(1, selDrone.position.x, 0, selDrone.position.z);
          posDropAttr.needsUpdate = true;
          dropLineMesh.computeLineDistances();
        } else {
          dropLineMesh.visible = false;
        }
      } else {
        dropLineMesh.visible = false;
      }

      // 13. Update Communication Links & Flight Trails
      envSystem.updateLinks(simulationEngine.drones, currentControls.showLinks);
      envSystem.updateTrails(simulationEngine.drones, currentControls.showTrails);

      // 14. Dynamic Quick-View Camera Tracking
      const curMode = activeModeRef.current;
      const leaderDrone = simulationEngine.drones.find((d) => d.id === leaderId && !d.isFaulted);
      const selectedDroneObj = selectedId ? simulationEngine.drones.find((d) => d.id === selectedId) : null;
      const targetDrone = selectedDroneObj || leaderDrone;

      if (curMode === 'FOLLOW_LEADER' && leaderDrone) {
        targetLookAtRef.current.set(leaderDrone.position.x, leaderDrone.position.y, leaderDrone.position.z);
      } else if (curMode === 'CHASE_CAM' && targetDrone) {
        targetLookAtRef.current.set(targetDrone.position.x, targetDrone.position.y, targetDrone.position.z);
        targetAzimuthRef.current = targetDrone.heading + Math.PI;
      } else if (curMode === 'FOLLOW_SELECTED' && selectedDroneObj) {
        targetLookAtRef.current.set(selectedDroneObj.position.x, selectedDroneObj.position.y, selectedDroneObj.position.z);
      }

      // 15. Silky-Smooth Camera Damping
      // Damping factor: 1 - Math.exp(-6.5 * dt)
      const damp = 1 - Math.exp(-6.5 * dt);

      cameraRadiusRef.current = THREE.MathUtils.lerp(cameraRadiusRef.current, targetRadiusRef.current, damp);
      cameraPolarRef.current = THREE.MathUtils.lerp(cameraPolarRef.current, targetPolarRef.current, damp);

      // Shortest-path angular azimuth wrap-around interpolation
      let diffAz = targetAzimuthRef.current - cameraAzimuthRef.current;
      while (diffAz < -Math.PI) diffAz += Math.PI * 2;
      while (diffAz > Math.PI) diffAz -= Math.PI * 2;
      cameraAzimuthRef.current += diffAz * damp;

      // Damped LookAt position
      cameraTargetRef.current.lerp(targetLookAtRef.current, damp);

      // Compute camera eye position from spherical coordinates
      const r = cameraRadiusRef.current;
      const phi = cameraPolarRef.current;
      const theta = cameraAzimuthRef.current;

      const eyeX = cameraTargetRef.current.x + r * Math.sin(phi) * Math.sin(theta);
      const eyeY = cameraTargetRef.current.y + r * Math.cos(phi);
      const eyeZ = cameraTargetRef.current.z + r * Math.sin(phi) * Math.cos(theta);

      camera.position.set(eyeX, eyeY, eyeZ);
      camera.lookAt(cameraTargetRef.current);

      renderer.render(scene, camera);

      // Throttle telemetry HUD updates (10 Hz)
      telemetryThrottleTimer += dt;
      if (telemetryThrottleTimer > 0.1) {
        telemetryThrottleTimer = 0;
        setNearMissCount(alertCount);
        setCameraTelemetry({
          azimuth: Math.round(((cameraAzimuthRef.current * 180) / Math.PI) % 360),
          elevation: Math.round(90 - (cameraPolarRef.current * 180) / Math.PI),
          distance: Math.round(cameraRadiusRef.current),
        });
      }
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectDrone]);

  return (
    <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
      {/* Three.js Canvas Container */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Floating Tactical Coordinate Crosshair HUD */}
      <div className="absolute bottom-3 left-3 pointer-events-none flex items-center gap-2 px-2.5 py-1 rounded bg-[#151F2D]/90 border border-[#2A384A] font-mono text-[11px] text-[#9BAABD] shadow-md z-10">
        <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
        <span>RENDERING ENGINE: <strong className="text-[#8ad2ff]">THREE.JS (WEBGL 2.0 · 60 FPS)</strong></span>
        <span className="text-[#2A384A]">|</span>
        <span>FOV: <strong className="text-[#EAF1F8]">45°</strong></span>
        <span className="text-[#2A384A]">|</span>
        <span>ELEVATION REF: <strong className="text-[#51dea3]">AGL WGS84</strong></span>
        <span className="text-[#2A384A]">|</span>
        <span className="text-[#9BAABD]">
          CAM: {cameraTelemetry.distance}m · AZ {cameraTelemetry.azimuth}° · EL {cameraTelemetry.elevation}°
        </span>
      </div>

      {/* Quick-View Camera Control Overlay & Proximity Feedback HUD */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2 pointer-events-auto">
        {/* Quick View Preset Buttons Toolbar */}
        <div className="bg-[#101925]/92 border border-[#2A384A] rounded-lg p-1.5 shadow-2xl flex items-center gap-1 font-mono text-xs">
          <div className="px-2 py-1 text-[10px] text-[#9BAABD] uppercase font-bold flex items-center gap-1 border-r border-[#2A384A] mr-0.5">
            <span className="material-symbols-outlined text-[14px] text-[#8ad2ff]">videocam</span>
            <span className="hidden sm:inline">PRESET</span>
          </div>

          <button
            onClick={() => handleSelectQuickView('FREE_VIEW')}
            title="Free View 6-DOF Flight Camera (WASD / QE + Mouse Orbit/Pan)"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'FREE_VIEW'
                ? 'bg-[#51dea3] text-[#0B131E] shadow-md shadow-[#51dea3]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">flight</span>
            <span>Free View</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('TOP_DOWN')}
            title="Top-Down Orthogonal View"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'TOP_DOWN'
                ? 'bg-[#8ad2ff] text-[#0B131E] shadow-md shadow-[#8ad2ff]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">layers</span>
            <span>Top Down</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('FOLLOW_LEADER')}
            title="Smoothly track elected leader drone"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'FOLLOW_LEADER'
                ? 'bg-[#51dea3] text-[#0B131E] shadow-md shadow-[#51dea3]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">stars</span>
            <span>Follow Leader</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('SIDE_PROFILE')}
            title="Side Profile / Vertical Altitude Horizon"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'SIDE_PROFILE'
                ? 'bg-[#F5B84B] text-[#0B131E] shadow-md shadow-[#F5B84B]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">height</span>
            <span>Side Profile</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('ISOMETRIC')}
            title="Isometric 45° Bird's Eye Tactical View"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'ISOMETRIC'
                ? 'bg-[#d2c1ff] text-[#0B131E] shadow-md shadow-[#d2c1ff]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">view_in_ar</span>
            <span>Isometric</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('CHASE_CAM')}
            title="Chase Camera Following Velocity Vector"
            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
              activeQuickView === 'CHASE_CAM'
                ? 'bg-[#8ad2ff] text-[#0B131E] shadow-md shadow-[#8ad2ff]/20'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white hover:bg-[#1C2C3F] border border-[#2A384A]/60'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">sports_esports</span>
            <span>Chase Cam</span>
          </button>

          <button
            onClick={() => handleSelectQuickView('ORBIT_FREE')}
            title="Free Orbit Navigation (Drag to Orbit, Right-Click to Pan)"
            className={`p-1.5 rounded transition-all cursor-pointer ${
              activeQuickView === 'ORBIT_FREE'
                ? 'bg-[#2A384A] text-white'
                : 'bg-[#152335] text-[#9BAABD] hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">360</span>
          </button>
        </div>

        {/* Free View Navigation Interactive Helper Banner */}
        {activeQuickView === 'FREE_VIEW' && (
          <div className="pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#101925]/95 border border-[#51dea3]/70 shadow-2xl font-mono text-[11px] text-[#EAF1F8] animate-in fade-in duration-200">
            <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
            <span className="text-[#51dea3] font-bold">FREE VIEW FLIGHT:</span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#1B2838] border border-[#2A384A] rounded text-[10px] text-[#8ad2ff] font-bold">WASD</kbd>
              <span className="text-[#9BAABD]">Fly</span>
            </span>
            <span className="text-[#2A384A]">·</span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#1B2838] border border-[#2A384A] rounded text-[10px] text-[#8ad2ff] font-bold">Q/E</kbd>
              <span className="text-[#9BAABD]">Alt</span>
            </span>
            <span className="text-[#2A384A]">·</span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#1B2838] border border-[#2A384A] rounded text-[10px] text-[#8ad2ff] font-bold">Shift</kbd>
              <span className="text-[#9BAABD]">Boost</span>
            </span>
            <span className="text-[#2A384A]">·</span>
            <span className="text-[#9BAABD]">Drag Look / Pan</span>
          </div>
        )}

        {/* Proximity Safety Radar & Buffer Chip */}
        <div className="bg-[#101925]/92 border border-[#2A384A] rounded-md px-3 py-1.5 text-[10px] font-mono flex items-center gap-2.5 shadow-lg">
          <span
            className={`w-2 h-2 rounded-full ${
              nearMissCount > 0 ? 'bg-[#F06B72]' : 'bg-[#51dea3]'
            }`}
          ></span>
          <span className="text-[#9BAABD] font-bold">PROXIMITY RADAR:</span>
          <span className="text-white font-bold">{controls.avoidBuffer || 4.8}m COLLISION BUFFER</span>
          <span className="text-[#2A384A]">|</span>
          <span className={nearMissCount > 0 ? 'text-[#F06B72] font-bold' : 'text-[#51dea3]'}>
            {nearMissCount > 0 ? `${nearMissCount} BUFFER CONFLICTS ACTIVE` : 'CLEAR AIRSPACE'}
          </span>
        </div>
      </div>
    </div>
  );
};
