import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { simulationEngine } from '../simulation/engine';
import { createProceduralDrone, Drone3DComposite } from './DroneModel';
import { createEnvironmentSystem, Environment3DSystem, getTerrainElevation, createWeatherSystem, WeatherSystem3D } from './EnvironmentScene';
import { CameraMode, SimulationControlState, WeatherCondition } from '../types/simulation';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type RenderQualityMode = 'AUTO' | 'ECO' | 'HIGH';
type EffectiveQualityTier = 'ECO' | 'BALANCED' | 'HIGH';

interface HardwareInfo {
  isSoftwareGl: boolean;
  gpuRenderer: string;
  isLowEndCpu: boolean;
  isLowEndMemory: boolean;
  forceLowFromQuery: boolean;
  isAutoLowEnd: boolean;
}

function detectHardwareInfo(): HardwareInfo {
  let isSoftwareGl = false;
  let gpuRenderer = 'Unknown';

  if (typeof document !== 'undefined') {
    let probeCanvas: HTMLCanvasElement | null = null;
    try {
      probeCanvas = document.createElement('canvas');
      const gl =
        probeCanvas.getContext('webgl2') ||
        (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
      if (!gl) {
        isSoftwareGl = true;
        gpuRenderer = 'No WebGL';
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        gpuRenderer = String(gl.getParameter(param) || 'WebGL');
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      isSoftwareGl = true;
      gpuRenderer = 'Unavailable';
    } finally {
      probeCanvas = null;
    }
  }

  const isLowEndCpu =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 4;

  const deviceMem =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
      : undefined;
  const isLowEndMemory = typeof deviceMem === 'number' && deviceMem <= 4;

  const forceLowFromQuery =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('quality') === 'low';

  const isAutoLowEnd = isSoftwareGl || isLowEndCpu || isLowEndMemory;

  return {
    isSoftwareGl,
    gpuRenderer,
    isLowEndCpu,
    isLowEndMemory,
    forceLowFromQuery,
    isAutoLowEnd,
  };
}

function resolveEffectiveTier(
  mode: RenderQualityMode,
  hw: HardwareInfo
): EffectiveQualityTier {
  if (mode === 'ECO') return 'ECO';
  if (mode === 'HIGH') return 'HIGH';
  return hw.isAutoLowEnd ? 'ECO' : 'BALANCED';
}

const QUALITY_OPTIONS: ReadonlyArray<{ mode: RenderQualityMode; label: string; ariaLabel: string }> = [
  { mode: 'ECO', label: 'ECO', ariaLabel: 'Switch WebGL render quality to ECO (low power, no shadows)' },
  { mode: 'AUTO', label: 'AUTO', ariaLabel: 'Switch WebGL render quality to AUTO (hardware adaptive)' },
  { mode: 'HIGH', label: 'HIGH', ariaLabel: 'Switch WebGL render quality to HIGH (full resolution and shadows)' },
];

interface ThreeCanvasProps {
  controls: SimulationControlState;
  onSelectDrone: (id: number) => void;
  className?: string;
  onCameraModeChange?: (mode: CameraMode) => void;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
}

export const ThreeCanvas: React.FC<ThreeCanvasProps> = ({
  controls,
  onSelectDrone,
  className = '',
  onCameraModeChange,
  onUpdateControls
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
  const weatherSystemRef = useRef<WeatherSystem3D | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const ambientLightRef = useRef<THREE.HemisphereLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const pmremGeneratorRef = useRef<THREE.PMREMGenerator | null>(null);
  const envRenderTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);

  // Adaptive render quality & WebGL resilience state
  const hardwareInfoRef = useRef<HardwareInfo | null>(null);
  const getHardwareInfo = () => {
    if (!hardwareInfoRef.current) {
      hardwareInfoRef.current = detectHardwareInfo();
    }
    return hardwareInfoRef.current;
  };

  const [qualityMode, setQualityMode] = useState<RenderQualityMode>(() =>
    getHardwareInfo().forceLowFromQuery ? 'ECO' : 'AUTO'
  );
  const [effectiveTier, setEffectiveTier] = useState<EffectiveQualityTier>(() =>
    resolveEffectiveTier(
      getHardwareInfo().forceLowFromQuery ? 'ECO' : 'AUTO',
      getHardwareInfo()
    )
  );
  const effectiveTierRef = useRef<EffectiveQualityTier>(effectiveTier);
  const applyQualityRef = useRef<((tier: EffectiveQualityTier) => void) | null>(null);
  const isContextLostRef = useRef(false);
  const [isContextLost, setIsContextLost] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // OrbitControls reference for Free View mode
  const orbitControlsRef = useRef<OrbitControls | null>(null);

  // Quick view state for camera HUD and collapsible controls
  const [activeQuickView, setActiveQuickView] = useState<CameraMode>(controls.cameraMode || 'FREE_VIEW');
  const [isCameraBarCollapsed, setIsCameraBarCollapsed] = useState(false);
  const [nearMissCount, setNearMissCount] = useState<number>(0);

  // Camera damping state (spherical coordinates relative to target)
  const cameraTargetRef = useRef(new THREE.Vector3(0, 50, 0));
  const targetLookAtRef = useRef(new THREE.Vector3(0, 50, 0));
  const cameraRadiusRef = useRef(380);
  const targetRadiusRef = useRef(380);
  const cameraAzimuthRef = useRef(0.7);
  const targetAzimuthRef = useRef(0.7);
  const cameraPolarRef = useRef(1.1);
  const targetPolarRef = useRef(1.1);

  const activeModeRef = useRef<CameraMode>(controls.cameraMode || 'FREE_VIEW');
  const pointerDownPos = useRef({ x: 0, y: 0 });
  const keysPressed = useRef<{ [key: string]: boolean }>({});

  // Sync external cameraMode updates from parent / OverviewView
  useEffect(() => {
    if (controls.cameraMode) {
      activeModeRef.current = controls.cameraMode;
      setActiveQuickView(controls.cameraMode);
    }
  }, [controls.cameraMode]);

  // Explicitly trigger 3D scene rebuild and geometry buffer reset when activeScenarioId changes
  useEffect(() => {
    const scId = controls.activeScenarioId;
    if (!scId) return;

    if (simulationEngine.activeScenarioId !== scId) {
      simulationEngine.initScenario(scId);
    }

    if (envSystemRef.current) {
      envSystemRef.current.rebuildEnvironment(scId, simulationEngine.obstacles);
      envSystemRef.current.group.userData.scenarioId = scId;
      // Clear flight trails from previous coordinates so they don't streak across the new corridor
      envSystemRef.current.updateTrails([], false);
    }

    // Keep camera elevation & lookAt target above ground profile
    const groundElev = scId === 'VAL-B9' ? 62 : 24;
    targetLookAtRef.current.y = Math.max(groundElev, targetLookAtRef.current.y);
    cameraTargetRef.current.y = Math.max(groundElev, cameraTargetRef.current.y);
    if (orbitControlsRef.current) {
      orbitControlsRef.current.target.y = Math.max(groundElev, orbitControlsRef.current.target.y);
      orbitControlsRef.current.update();
    }

    // Immediately trigger a render tick if WebGL context and scene are ready
    if (rendererRef.current && sceneRef.current && cameraRef.current && !isContextLostRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
  }, [controls.activeScenarioId]);

  // Apply live render quality changes without rebuilding the WebGL context or resetting the camera
  useEffect(() => {
    const tier = resolveEffectiveTier(qualityMode, getHardwareInfo());
    effectiveTierRef.current = tier;
    setEffectiveTier(tier);
    if (!isContextLostRef.current && applyQualityRef.current) {
      applyQualityRef.current(tier);
    }
  }, [qualityMode]);

  // Transition to specific camera viewpoint smoothly
  const handleSelectQuickView = useCallback((mode: CameraMode) => {
    setActiveQuickView(mode);
    activeModeRef.current = mode;
    if (onCameraModeChange) {
      onCameraModeChange(mode);
    }
    if (onUpdateControls) {
      onUpdateControls({ cameraMode: mode });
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
        // Full free exploration camera view with OrbitControls
        targetPolarRef.current = 1.15;
        targetRadiusRef.current = 240;
        targetLookAtRef.current.set(centroid.x, Math.max(30, centroid.y), centroid.z);
        if (orbitControlsRef.current) {
          orbitControlsRef.current.target.set(centroid.x, Math.max(30, centroid.y), centroid.z);
        }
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
        break;
    }
  }, [onCameraModeChange, onUpdateControls]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const hwInfo = getHardwareInfo();
    const initialTier = effectiveTierRef.current;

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

    // 3. Renderer with low-power preference in ECO and graceful fallback if creation throws
    let renderer: THREE.WebGLRenderer | null = null;
    const preferredPower: WebGLPowerPreference =
      initialTier === 'ECO' ? 'low-power' : 'high-performance';

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: initialTier !== 'ECO' && !hwInfo.isSoftwareGl,
        powerPreference: preferredPower,
        alpha: false,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
        });
      } catch (err) {
        const detail =
          err instanceof Error ? err.message : 'Unable to initialize a WebGL rendering context.';
        setWebglError(detail);
        sceneRef.current = null;
        cameraRef.current = null;
        return;
      }
    }

    setWebglError(null);
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(initialTier === 'ECO' ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = initialTier !== 'ECO';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 3b. OrbitControls Initialization for Free View Camera Mode
    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.screenSpacePanning = true;
    orbitControls.minDistance = 5;
    orbitControls.maxDistance = 1600;
    orbitControls.minPolarAngle = 0.05; // Prevent zenith singularity and NaN lookAt vectors
    orbitControls.maxPolarAngle = Math.PI / 2 - 0.01; // Avoid underground camera inversion
    orbitControls.rotateSpeed = 0.9;
    orbitControls.zoomSpeed = 1.2;
    orbitControls.panSpeed = 1.0;
    orbitControls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    orbitControls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    renderer.domElement.style.touchAction = 'none';
    orbitControlsRef.current = orbitControls;

    // When the user starts manipulating the view with OrbitControls, immediately switch to FREE_VIEW
    orbitControls.addEventListener('start', () => {
      if (activeModeRef.current !== 'FREE_VIEW') {
        activeModeRef.current = 'FREE_VIEW';
        setActiveQuickView('FREE_VIEW');
        if (onCameraModeChange) onCameraModeChange('FREE_VIEW');
        if (onUpdateControls) onUpdateControls({ cameraMode: 'FREE_VIEW' });
      }
    });

    // 4. Studio PBR Lighting Rig
    const ambientLight = new THREE.HemisphereLight(0x8ad2ff, 0x151f2d, initialTier === 'ECO' ? 1.2 : 0.85);
    ambientLightRef.current = ambientLight;
    scene.add(ambientLight);

    const initialShadowSize = initialTier === 'HIGH' ? 2048 : 1024;
    const sunLight = new THREE.DirectionalLight(0xfffaed, 2.3);
    sunLight.name = 'realtime_shadow_sun';
    sunLight.position.set(220, 360, 200);
    sunLight.castShadow = initialTier !== 'ECO';
    sunLight.shadow.mapSize.width = initialShadowSize;
    sunLight.shadow.mapSize.height = initialShadowSize;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 950;
    const d = 300;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    sunLightRef.current = sunLight;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0x45b9f4, initialTier === 'ECO' ? 0.9 : 0.7);
    fillLight.position.set(-200, 180, -200);
    fillLightRef.current = fillLight;
    scene.add(fillLight);

    // Helper to apply ECO / BALANCED / HIGH quality settings live without recreating WebGLRenderer
    const activeRenderer = renderer;
    const applyQualityTier = (tier: EffectiveQualityTier) => {
      if (!activeRenderer || isContextLostRef.current) return;

      const isEco = tier === 'ECO';
      const targetPixelRatio = isEco ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      activeRenderer.setPixelRatio(targetPixelRatio);
      if (w > 0 && h > 0) {
        activeRenderer.setSize(w, h);
      }

      activeRenderer.shadowMap.enabled = !isEco;
      sunLight.castShadow = !isEco;

      if (!isEco) {
        const targetShadowSize = tier === 'HIGH' ? 2048 : 1024;
        if (sunLight.shadow.mapSize.width !== targetShadowSize || sunLight.shadow.mapSize.height !== targetShadowSize) {
          sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
          sunLight.shadow.map?.dispose();
          sunLight.shadow.map = null;
        }
      }
      activeRenderer.shadowMap.needsUpdate = true;

      if (isEco) {
        // Skip heavy RoomEnvironment PMREM generation on software GL / ECO tier
        scene.environment = null;
        if (envRenderTargetRef.current) {
          envRenderTargetRef.current.dispose();
          envRenderTargetRef.current = null;
        }
        ambientLight.intensity = 1.2;
        fillLight.intensity = 0.9;
      } else {
        if (!envRenderTargetRef.current) {
          try {
            if (!pmremGeneratorRef.current) {
              pmremGeneratorRef.current = new THREE.PMREMGenerator(activeRenderer);
            }
            const roomEnv = new RoomEnvironment();
            const rt = pmremGeneratorRef.current.fromScene(roomEnv, 0.04);
            roomEnv.dispose();
            envRenderTargetRef.current = rt;
          } catch {
            // Gracefully fall back to direct lighting if PMREM fails on constrained GPUs
            scene.environment = null;
          }
        }
        if (envRenderTargetRef.current) {
          scene.environment = envRenderTargetRef.current.texture;
          ambientLight.intensity = 0.85;
          fillLight.intensity = 0.7;
        } else {
          ambientLight.intensity = 1.2;
          fillLight.intensity = 0.9;
        }
      }
    };

    applyQualityRef.current = applyQualityTier;
    applyQualityTier(initialTier);

    // 5. Build Environment System
    const envSystem = createEnvironmentSystem(simulationEngine.activeScenarioId, simulationEngine.obstacles);
    envSystemRef.current = envSystem;
    scene.add(envSystem.group);

    // 5b. Build Dynamic Weather Layer (Rain streaks, ground mist, wetness reflections)
    const weatherSys = createWeatherSystem();
    weatherSystemRef.current = weatherSys;
    scene.add(weatherSys.group);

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

    // 7. Raycasting for Drone Selection on genuine clicks (< 6px movement)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onPointerDown = (e: MouseEvent) => {
      pointerDownPos.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: MouseEvent) => {
      const dx = Math.abs(e.clientX - pointerDownPos.current.x);
      const dy = Math.abs(e.clientY - pointerDownPos.current.y);
      if (dx < 6 && dy < 6 && e.button === 0) {
        const rect = renderer.domElement.getBoundingClientRect();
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

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    // 7b. Keyboard Navigation Listeners for Free View 6-DOF Flight
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      keysPressed.current[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // 8. Resize Handler
    const handleResize = () => {
      if (!container || !activeRenderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      activeRenderer.setPixelRatio(
        effectiveTierRef.current === 'ECO' ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      activeRenderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // 9. Main Animation / Simulation Render Loop & WebGL Context-Loss Resilience
    let animId: number | null = null;
    let isDisposed = false;
    let lastTime = performance.now();
    let telemetryThrottleTimer = 0;
    let frameCount = -1;
    let prevShowLinks = controlsRef.current.showLinks;
    let prevShowTrails = controlsRef.current.showTrails;

    const loop = (time: number) => {
      if (isDisposed || isContextLostRef.current) {
        animId = null;
        return;
      }
      animId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.0, (time - lastTime) / 1000));
      lastTime = time;

      // Advance simulation physics tick
      simulationEngine.step(dt);

      // Check if drones were added
      if (simulationEngine.drones.length !== drones3DMap.current.size) {
        populateDrones();
      }

      const currentControls = controlsRef.current;

      // Check if scenario changed via controls or engine (only in MOCK mode; LIVE follows authoritative C++ snapshots)
      if (simulationEngine.dataMode !== 'LIVE' && currentControls.activeScenarioId && currentControls.activeScenarioId !== simulationEngine.activeScenarioId) {
        simulationEngine.initScenario(currentControls.activeScenarioId);
      }

      if (simulationEngine.activeScenarioId !== envSystemRef.current?.group.userData.scenarioId) {
        envSystem.rebuildEnvironment(simulationEngine.activeScenarioId, simulationEngine.obstacles);
        envSystem.group.userData.scenarioId = simulationEngine.activeScenarioId;
      }
      const activeWeather = currentControls.weather || 'clear';

      // Dynamic Weather Layer Update (Rain particle physics, ground mist, wetness reflections, atmospheric lerp)
      weatherSystemRef.current?.update(
        dt,
        activeWeather,
        camera.position,
        scene,
        sunLightRef.current || undefined,
        ambientLightRef.current || undefined,
        envSystemRef.current?.terrainMat
      );
      const selectedId = currentControls.selectedDroneId;
      const leaderId = simulationEngine.currentLeaderId;
      const avoidBuffer = currentControls.avoidBuffer || 4.8;
      const avoidRadius = avoidBuffer / 2; // e.g. 2.4m radius for 4.8m safety envelope
      const showSpheres = currentControls.showProximitySpheres !== false;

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
      // Condition: ONLY displayed when drones are within active avoidBuffer distance of other drones AND showSpheres is enabled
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
            groundY,
            showSpheres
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

      // 13. Update Communication Links & Flight Trails (throttled to every 3rd frame in ECO mode)
      frameCount = (frameCount + 1) % 3;
      const linksChanged = currentControls.showLinks !== prevShowLinks;
      const trailsChanged = currentControls.showTrails !== prevShowTrails;
      if (
        effectiveTierRef.current !== 'ECO' ||
        frameCount === 0 ||
        linksChanged ||
        trailsChanged
      ) {
        envSystem.updateLinks(simulationEngine.drones, currentControls.showLinks);
        envSystem.updateTrails(simulationEngine.drones, currentControls.showTrails);
        prevShowLinks = currentControls.showLinks;
        prevShowTrails = currentControls.showTrails;
      }

      // 14. Camera Management: Free View with OrbitControls vs. Preset Telemetry Tracking
      const curMode = activeModeRef.current || 'FREE_VIEW';
      const isFreeMode = curMode === 'FREE_VIEW' || curMode === 'ORBIT_FREE';

      // Calculate swarm centroid
      let cX = 0, cY = 0, cZ = 0;
      const dList = simulationEngine.drones;
      const cCount = Math.max(1, dList.length);
      for (let i = 0; i < dList.length; i++) {
        cX += dList[i].position.x;
        cY += dList[i].position.y;
        cZ += dList[i].position.z;
      }
      const centroid = new THREE.Vector3(cX / cCount, cY / cCount, cZ / cCount);

      const leaderDrone = simulationEngine.drones.find((d) => d.id === leaderId && !d.isFaulted) || simulationEngine.drones[0];
      const selectedDroneObj = selectedId ? simulationEngine.drones.find((d) => d.id === selectedId) : null;
      const targetDrone = selectedDroneObj || leaderDrone;

      if (isFreeMode) {
        // In Free View mode: OrbitControls allows full user manipulation
        orbitControls.enabled = true;
        camera.up.set(0, 1, 0);

        // WASD / QE keys allow 6-DOF flight through the scene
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
          const forward = new THREE.Vector3();
          camera.getWorldDirection(forward);
          forward.y = 0;
          forward.normalize();
          const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

          const deltaMove = new THREE.Vector3();
          deltaMove.addScaledVector(forward, fwdAmount);
          deltaMove.addScaledVector(right, rightAmount);
          deltaMove.y += upAmount;

          camera.position.add(deltaMove);
          orbitControls.target.add(deltaMove);
        }

        orbitControls.update();
      } else {
        // In Preset Tracking Modes: Disable OrbitControls override so camera position glides smoothly
        orbitControls.enabled = false;

        const targetLookAt = new THREE.Vector3(0, 45, 0);
        const targetCamPos = new THREE.Vector3(200, 240, 280);

        if (curMode === 'TOP_DOWN') {
          // Orthographic Satellite Reconnaissance from zenith
          camera.up.set(0, 0, -1);
          const focalX = targetDrone ? targetDrone.position.x : centroid.x;
          const focalZ = targetDrone ? targetDrone.position.z : centroid.z;
          targetLookAt.set(focalX, 0, focalZ);
          targetCamPos.set(focalX, 390, focalZ + 0.01);

        } else if (curMode === 'FOLLOW_LEADER' && leaderDrone) {
          camera.up.set(0, 1, 0);
          targetLookAt.set(leaderDrone.position.x, leaderDrone.position.y + 1, leaderDrone.position.z);
          const h = leaderDrone.heading || 0;
          targetCamPos.set(
            leaderDrone.position.x - 52 * Math.sin(h),
            leaderDrone.position.y + 22,
            leaderDrone.position.z - 52 * Math.cos(h)
          );

        } else if (curMode === 'CHASE_CAM' && targetDrone) {
          // Low Cockpit FPV Chase Cam
          camera.up.set(0, 1, 0);
          const h = targetDrone.heading || 0;
          targetCamPos.set(
            targetDrone.position.x - 24 * Math.sin(h),
            targetDrone.position.y + 6.5,
            targetDrone.position.z - 24 * Math.cos(h)
          );
          targetLookAt.set(
            targetDrone.position.x + 36 * Math.sin(h),
            targetDrone.position.y + 2,
            targetDrone.position.z + 36 * Math.cos(h)
          );

        } else if (curMode === 'FOLLOW_SELECTED') {
          // Over-the-shoulder tracking of selected unit
          camera.up.set(0, 1, 0);
          const droneToFollow = selectedDroneObj || leaderDrone;
          if (droneToFollow) {
            targetLookAt.set(droneToFollow.position.x, droneToFollow.position.y + 1, droneToFollow.position.z);
            targetCamPos.set(droneToFollow.position.x + 38, droneToFollow.position.y + 24, droneToFollow.position.z + 38);
          }

        } else if (curMode === 'SIDE_PROFILE') {
          // Flank profile for flight tier inspection
          camera.up.set(0, 1, 0);
          targetLookAt.set(centroid.x, Math.max(30, centroid.y), centroid.z);
          targetCamPos.set(centroid.x + 340, Math.max(30, centroid.y), centroid.z);

        } else if (curMode === 'ISOMETRIC') {
          // Classic 45° tactical perspective
          camera.up.set(0, 1, 0);
          targetLookAt.set(centroid.x, Math.max(25, centroid.y), centroid.z);
          targetCamPos.set(centroid.x + 240, Math.max(25, centroid.y) + 210, centroid.z + 240);
        }

        const damp = 1 - Math.exp(-8.0 * dt);
        camera.position.lerp(targetCamPos, damp);
        orbitControls.target.lerp(targetLookAt, damp);

        // Sanitize NaN guards
        if (isNaN(camera.position.x) || isNaN(camera.position.y) || isNaN(camera.position.z)) {
          camera.position.set(200, 240, 280);
        }
        if (isNaN(orbitControls.target.x) || isNaN(orbitControls.target.y) || isNaN(orbitControls.target.z)) {
          orbitControls.target.set(0, 30, 0);
        }

        camera.lookAt(orbitControls.target);
      }

      // 15. Camera-Following Real-Time Shadow Light
      // Follows camera focal point and tracks camera position to continuously maximize visual depth of drones & buildings
      if (sunLightRef.current && camera) {
        const focalTarget = isFreeMode ? orbitControls.target : camera.position;
        // Keep sunlight target centered on current focal target
        sunLightRef.current.target.position.set(focalTarget.x, Math.max(0, focalTarget.y), focalTarget.z);
        sunLightRef.current.target.updateMatrixWorld();

        // Directional solar offset (elevation +320m, azimuth offset +200m X, +160m Z)
        sunLightRef.current.position.set(
          focalTarget.x + 200,
          focalTarget.y + 320,
          focalTarget.z + 160
        );
      }

      // 16. Update Live Camera Telemetry for Orthographic Mini-Map Frustum
      if (simulationEngine) {
        simulationEngine.cameraTelemetry = {
          pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          target: { x: orbitControls.target.x, y: orbitControls.target.y, z: orbitControls.target.z },
        };
      }

      renderer.render(scene, camera);

      // Throttle telemetry HUD updates (10 Hz)
      telemetryThrottleTimer += dt;
      if (telemetryThrottleTimer > 0.1) {
        telemetryThrottleTimer = 0;
        setNearMissCount(alertCount);
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      isContextLostRef.current = true;
      setIsContextLost(true);
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    const handleContextRestored = () => {
      if (isDisposed) return;
      isContextLostRef.current = false;
      setIsContextLost(false);
      // Invalidate previous GPU-backed PMREM resources so they regenerate on the restored context
      if (envRenderTargetRef.current) {
        envRenderTargetRef.current.dispose();
        envRenderTargetRef.current = null;
      }
      scene.environment = null;
      if (pmremGeneratorRef.current) {
        pmremGeneratorRef.current.dispose();
        pmremGeneratorRef.current = null;
      }
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
      handleResize();
      applyQualityTier(effectiveTierRef.current);
      activeRenderer.shadowMap.needsUpdate = true;
      lastTime = performance.now();
      if (animId === null) {
        animId = requestAnimationFrame(loop);
      }
    };

    activeRenderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    activeRenderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    isContextLostRef.current = false;
    animId = requestAnimationFrame(loop);

    return () => {
      isDisposed = true;
      applyQualityRef.current = null;
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      window.removeEventListener('resize', handleResize);
      activeRenderer.domElement.removeEventListener('pointerdown', onPointerDown);
      activeRenderer.domElement.removeEventListener('pointerup', onPointerUp);
      activeRenderer.domElement.removeEventListener('contextmenu', onContextMenu);
      activeRenderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
      activeRenderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored, false);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dropLineGeo.dispose();
      dropLineMat.dispose();
      conflictGeo.dispose();
      conflictMat.dispose();
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
      if (envRenderTargetRef.current) {
        envRenderTargetRef.current.dispose();
        envRenderTargetRef.current = null;
      }
      scene.environment = null;
      if (pmremGeneratorRef.current) {
        pmremGeneratorRef.current.dispose();
        pmremGeneratorRef.current = null;
      }
      orbitControls.dispose();
      activeRenderer.dispose();
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      orbitControlsRef.current = null;
      sunLightRef.current = null;
      ambientLightRef.current = null;
      fillLightRef.current = null;
      envSystemRef.current = null;
      weatherSystemRef.current = null;
      drones3DMap.current.clear();
      if (container.contains(activeRenderer.domElement)) {
        container.removeChild(activeRenderer.domElement);
      }
    };
  }, [onSelectDrone, onCameraModeChange, onUpdateControls]);

  const effectiveBadgeHint =
    qualityMode === 'AUTO' ? (effectiveTier === 'ECO' ? 'ECO' : '1x') : null;

  return (
    <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
      {/* Three.js Canvas Container */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Compact Top-Left WebGL Render Quality Switcher */}
      {!webglError && (
        <div
          role="group"
          aria-label="WebGL render quality selector"
          className="absolute top-3 left-3 z-30 flex items-center gap-0.5 rounded-lg border border-[#2A384A] bg-[#151F2D]/85 p-0.5 backdrop-blur-md shadow-lg"
        >
          {QUALITY_OPTIONS.map(({ mode, label, ariaLabel }) => {
            const isSelected = qualityMode === mode;
            const title =
              mode === 'AUTO'
                ? `Auto quality (currently ${effectiveTier === 'ECO' ? 'ECO' : 'BALANCED'})`
                : ariaLabel;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setQualityMode(mode)}
                aria-label={ariaLabel}
                aria-pressed={isSelected}
                title={title}
                className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[10px] font-semibold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#8ad2ff] ${
                  isSelected
                    ? mode === 'ECO'
                      ? 'bg-[#51dea3]/20 text-[#51dea3] border border-[#51dea3]/40'
                      : mode === 'HIGH'
                      ? 'bg-[#8ad2ff]/20 text-[#8ad2ff] border border-[#8ad2ff]/40'
                      : 'bg-[#45b9f4]/20 text-[#EAF1F8] border border-[#45b9f4]/40'
                    : 'border border-transparent text-[#9BAABD] hover:text-[#EAF1F8] hover:bg-[#1B2838]/70'
                }`}
              >
                {label}
                {mode === 'AUTO' && isSelected && effectiveBadgeHint === 'ECO' && (
                  <span className="ml-1 text-[9px] text-[#51dea3]">ECO</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* WebGL Context-Lost Amber Status Overlay */}
      {isContextLost && !webglError && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#0e141c]/80 backdrop-blur-sm p-6"
        >
          <div className="max-w-sm w-full rounded-xl border border-[#F5B84B]/50 bg-[#151F2D]/95 p-5 shadow-2xl text-center">
            <div className="mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-full border border-[#F5B84B]/40 bg-[#F5B84B]/15">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F5B84B] animate-pulse" />
            </div>
            <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F5B84B]">
              WebGL Context Paused
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#9BAABD]">
              The browser reclaimed the 3D graphics context. Rendering is paused and will resume automatically once restored.
            </p>
            <button
              type="button"
              onClick={() => setQualityMode('ECO')}
              aria-label="Switch to ECO mode to reduce GPU memory pressure"
              className="mt-4 cursor-pointer rounded-md border border-[#F5B84B]/40 bg-[#F5B84B]/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#F5B84B] hover:bg-[#F5B84B]/25 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B84B]"
            >
              Switch to ECO Mode
            </button>
          </div>
        </div>
      )}

      {/* WebGL Unsupported Diagnostic Fallback Card */}
      {webglError && (
        <div
          role="alert"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#0e141c] p-6"
        >
          <div className="max-w-md w-full rounded-xl border border-[#F06B72]/40 bg-[#151F2D] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F06B72]" />
              <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#EAF1F8]">
                3D Viewport Unavailable
              </h3>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#9BAABD]">
              HIVE could not initialize a WebGL rendering context on this device. Switch to the 2D Tactical Radar view, enable hardware acceleration in your browser settings, or update your GPU drivers.
            </p>
            <div className="mt-4 rounded-lg border border-[#2A384A] bg-[#090f16] p-3 font-mono text-[11px] text-[#9BAABD] break-words">
              <div className="text-[#F06B72]">Diagnostic: {webglError}</div>
              <div className="mt-1 text-[#9BAABD]/80">
                Renderer probe: {getHardwareInfo().gpuRenderer}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
