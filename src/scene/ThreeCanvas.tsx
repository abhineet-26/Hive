import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { simulationEngine } from '../simulation/engine';
import { createProceduralDrone, Drone3DComposite } from './DroneModel';
import {
  createInstancedDroneLayer,
  DroneRenderMode,
  InstancedDroneLayer,
  resolveDroneRenderMode,
} from './InstancedDroneLayer';
import {
  cloneAssetOrFallback,
  disposeAssetPipeline,
  getAssetPipelineStats,
  getCachedAssetTemplate,
  preloadHiveAssets,
} from './AssetPipeline';
import {
  createEnvironmentSystem,
  Environment3DSystem,
  getTerrainElevation,
  createWeatherSystem,
  WeatherSystem3D,
} from './EnvironmentScene';
import { CameraMode, SimulationControlState } from '../types/simulation';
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

interface HiveDebugPerfSnapshot {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  qualityTier: EffectiveQualityTier;
  assetMode: 'GLB' | 'PROC';
  glbLoadedCount: number;
  weatherMode?: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  droneCount: number;
  droneRenderMode: DroneRenderMode;
  instancedDroneCount: number;
}

declare global {
  interface Window {
    __HIVE_DEBUG_PERF?: HiveDebugPerfSnapshot;
  }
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
  hw: HardwareInfo,
): EffectiveQualityTier {
  if (mode === 'ECO') return 'ECO';
  if (mode === 'HIGH') return 'HIGH';
  return hw.isAutoLowEnd ? 'ECO' : 'BALANCED';
}

function getDprCapForTier(tier: EffectiveQualityTier): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (tier === 'ECO') return 1.0;
  if (tier === 'HIGH') return Math.min(raw, 1.5);
  return Math.min(raw, 1.25);
}

function getDroneAssetSpec(id: number, isLeader: boolean): { assetId: string; span: number } {
  if (id === 1 || isLeader) {
    return { assetId: 'hive_drone_leader', span: 5.8 };
  }
  if (id % 5 === 0) {
    return { assetId: 'hive_drone_heavy', span: 6.4 };
  }
  return { assetId: 'hive_drone_scout', span: 4.8 };
}

const QUALITY_OPTIONS: ReadonlyArray<{ mode: RenderQualityMode; label: string; ariaLabel: string }> = [
  { mode: 'ECO', label: 'ECO', ariaLabel: 'Switch WebGL render quality to ECO (low power, no shadows)' },
  { mode: 'AUTO', label: 'AUTO', ariaLabel: 'Switch WebGL render quality to AUTO (hardware adaptive)' },
  { mode: 'HIGH', label: 'HIGH', ariaLabel: 'Switch WebGL render quality to HIGH (sharp resolution and shadows)' },
];

// Default close-up tactical camera framing Central Park, surrounding towers, and drone swarm
const DEFAULT_CAM_POS = new THREE.Vector3(95, 78, 115);
const DEFAULT_CAM_TARGET = new THREE.Vector3(10, 26, 5);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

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
  onUpdateControls,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Store callbacks & controls in refs so the main WebGL setup effect mounts EXACTLY ONCE
  const controlsRef = useRef(controls);
  controlsRef.current = controls;
  const onSelectDroneRef = useRef(onSelectDrone);
  onSelectDroneRef.current = onSelectDrone;
  const onCameraModeChangeRef = useRef(onCameraModeChange);
  onCameraModeChangeRef.current = onCameraModeChange;
  const onUpdateControlsRef = useRef(onUpdateControls);
  onUpdateControlsRef.current = onUpdateControls;

  // Scene references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const drones3DMap = useRef<Map<number, Drone3DComposite>>(new Map());
  const instancedLayerRef = useRef<InstancedDroneLayer | null>(null);
  const envSystemRef = useRef<Environment3DSystem | null>(null);
  const weatherSystemRef = useRef<WeatherSystem3D | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const ambientLightRef = useRef<THREE.HemisphereLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const pmremGeneratorRef = useRef<THREE.PMREMGenerator | null>(null);
  const envRenderTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const orbitControlsRef = useRef<OrbitControls | null>(null);

  // Hardware & adaptive quality state
  const hardwareInfoRef = useRef<HardwareInfo | null>(null);
  const getHardwareInfo = () => {
    if (!hardwareInfoRef.current) {
      hardwareInfoRef.current = detectHardwareInfo();
    }
    return hardwareInfoRef.current;
  };

  const [qualityMode, setQualityMode] = useState<RenderQualityMode>(() =>
    getHardwareInfo().forceLowFromQuery ? 'ECO' : 'AUTO',
  );
  const [useGlbAssets, setUseGlbAssets] = useState<boolean>(() => !getHardwareInfo().forceLowFromQuery);
  const useGlbAssetsRef = useRef(useGlbAssets);
  useGlbAssetsRef.current = useGlbAssets;

  const [glbLoadedCount, setGlbLoadedCount] = useState<number>(0);
  const [isGlbLoading, setIsGlbLoading] = useState<boolean>(false);
  const glbLoadedCountRef = useRef(0);
  glbLoadedCountRef.current = glbLoadedCount;

  const [effectiveTier, setEffectiveTier] = useState<EffectiveQualityTier>(() =>
    resolveEffectiveTier(
      getHardwareInfo().forceLowFromQuery ? 'ECO' : 'AUTO',
      getHardwareInfo(),
    ),
  );
  const effectiveTierRef = useRef<EffectiveQualityTier>(effectiveTier);
  effectiveTierRef.current = effectiveTier;

  const applyQualityRef = useRef<((tier: EffectiveQualityTier) => void) | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const isContextLostRef = useRef(false);
  const [isContextLost, setIsContextLost] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const activeModeRef = useRef<CameraMode>(controls.cameraMode || 'FREE_VIEW');
  const pointerDownPos = useRef({ x: 0, y: 0 });
  const keysPressed = useRef<Record<string, boolean>>({});
  const forceShadowUpdateRef = useRef(true);
  const lastAppliedGlbStateRef = useRef<{ allowGlb: boolean; count: number }>({ allowGlb: false, count: 0 });

  const syncDroneGlbVisual = useCallback((d3D: Drone3DComposite, id: number, isLeader: boolean, allowGlb: boolean) => {
    if (!allowGlb) {
      if (d3D.currentAssetSource !== 'procedural') {
        d3D.swapVisualModel(null);
      }
      return;
    }

    const spec = getDroneAssetSpec(id, isLeader);
    if (d3D.currentAssetSource === 'glb' && d3D.currentAssetId === spec.assetId) {
      return;
    }
    if (!getCachedAssetTemplate(spec.assetId)) {
      if (d3D.currentAssetSource !== 'procedural') {
        d3D.swapVisualModel(null);
      }
      return;
    }

    const clone = cloneAssetOrFallback(spec.assetId, () => new THREE.Group(), {
      useGlb: true,
      desiredSpanMeters: spec.span,
    });
    if (clone.userData?.assetSource === 'glb') {
      d3D.swapVisualModel(clone, spec.assetId);
    }
  }, []);

  // Sync external cameraMode updates from parent (never resets camera target)
  useEffect(() => {
    if (controls.cameraMode && controls.cameraMode !== activeModeRef.current) {
      activeModeRef.current = controls.cameraMode;
    }
  }, [controls.cameraMode]);

  // ONLY rebuild terrain/environment when activeScenarioId actually changes!
  useEffect(() => {
    const scId = controls.activeScenarioId;
    if (!scId) return;
    const envSystem = envSystemRef.current;
    if (!envSystem) return;
    if (envSystem.group.userData.scenarioId === scId) return;

    if (simulationEngine.dataMode !== 'LIVE' && simulationEngine.activeScenarioId !== scId) {
      simulationEngine.initScenario(scId);
    }

    envSystem.rebuildEnvironment(scId, simulationEngine.obstacles);
    envSystem.group.userData.scenarioId = scId;
    envSystem.updateTrails([], false);

    // Keep target Y safely above terrain floor without yanking user's zoom or pan
    const groundElev = scId === 'VAL-B9' ? 62 : 20;
    if (orbitControlsRef.current) {
      if (orbitControlsRef.current.target.y < groundElev) {
        orbitControlsRef.current.target.y = groundElev;
      }
      orbitControlsRef.current.update();
    }

    forceShadowUpdateRef.current = true;
    if (rendererRef.current && sceneRef.current && cameraRef.current && !isContextLostRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
  }, [controls.activeScenarioId]);

  // Swap GLB/procedural props and drone models WITHOUT rebuilding terrain or resetting camera
  useEffect(() => {
    const allowGlb = useGlbAssets && effectiveTier !== 'ECO' && glbLoadedCount > 0;
    const prev = lastAppliedGlbStateRef.current;
    if (prev.allowGlb === allowGlb && prev.count === glbLoadedCount) {
      return;
    }
    lastAppliedGlbStateRef.current = { allowGlb, count: glbLoadedCount };

    envSystemRef.current?.updateGlbAssets(allowGlb);
    weatherSystemRef.current?.updateGlbAssets(allowGlb);

    const leaderId = simulationEngine.currentLeaderId;
    drones3DMap.current.forEach((d3D, id) => {
      syncDroneGlbVisual(d3D, id, id === leaderId, allowGlb);
    });

    forceShadowUpdateRef.current = true;
    if (rendererRef.current && !isContextLostRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
  }, [useGlbAssets, glbLoadedCount, effectiveTier, syncDroneGlbVisual]);

  // Apply render quality changes live without recreating WebGLRenderer
  useEffect(() => {
    const tier = resolveEffectiveTier(qualityMode, getHardwareInfo());
    effectiveTierRef.current = tier;
    setEffectiveTier(tier);
    if (!isContextLostRef.current && applyQualityRef.current) {
      applyQualityRef.current(tier);
    }
    forceShadowUpdateRef.current = true;
  }, [qualityMode]);

  // Main WebGL setup — EMPTY dependency array guarantees mount EXACTLY ONCE!
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const hwInfo = getHardwareInfo();
    const initialTier = effectiveTierRef.current;

    // 1. Scene & Atmosphere
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x152334);
    scene.fog = new THREE.FogExp2(0x152334, 0.00185);

    // 2. PerspectiveCamera with tight near/far ratio (2..2200) for crisp depth precision (eliminates distant z-fighting)
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(48, width / height, 2, 2200);
    cameraRef.current = camera;
    camera.position.copy(DEFAULT_CAM_POS);

    // 3. Renderer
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
    renderer.setPixelRatio(getDprCapForTier(initialTier));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.shadowMap.enabled = initialTier !== 'ECO';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // Manual shadow throttling cuts GPU heat dramatically!
    renderer.shadowMap.needsUpdate = true;

    container.appendChild(renderer.domElement);

    // 3b. OrbitControls
    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.target.copy(DEFAULT_CAM_TARGET);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.08;
    orbitControls.screenSpacePanning = true;
    orbitControls.minDistance = 6;
    orbitControls.maxDistance = 950;
    orbitControls.minPolarAngle = 0.08;
    orbitControls.maxPolarAngle = Math.PI / 2 - 0.04;
    orbitControls.rotateSpeed = 0.85;
    orbitControls.zoomSpeed = 1.15;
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
    orbitControls.update();
    renderer.domElement.style.touchAction = 'none';
    orbitControlsRef.current = orbitControls;

    // Only notify parent when leaving a preset mode into FREE_VIEW
    orbitControls.addEventListener('start', () => {
      if (activeModeRef.current !== 'FREE_VIEW') {
        activeModeRef.current = 'FREE_VIEW';
        onCameraModeChangeRef.current?.('FREE_VIEW');
        onUpdateControlsRef.current?.({ cameraMode: 'FREE_VIEW' });
      }
    });

    // 4. Balanced Dusk-Daylight Studio PBR Lighting Rig (no pitch-black buildings!)
    const ambientLight = new THREE.HemisphereLight(0xa6dcff, 0x2f4358, initialTier === 'ECO' ? 1.4 : 1.15);
    ambientLightRef.current = ambientLight;
    scene.add(ambientLight);

    const initialShadowSize = initialTier === 'HIGH' ? 2048 : 1024;
    const sunLight = new THREE.DirectionalLight(0xfff6e5, 2.4);
    sunLight.name = 'realtime_shadow_sun';
    sunLight.position.set(200, 320, 160);
    sunLight.castShadow = initialTier !== 'ECO';
    sunLight.shadow.mapSize.width = initialShadowSize;
    sunLight.shadow.mapSize.height = initialShadowSize;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 900;
    const shadowBound = 240;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
    sunLightRef.current = sunLight;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0x74beff, initialTier === 'ECO' ? 1.05 : 0.95);
    fillLight.position.set(-200, 180, -200);
    fillLightRef.current = fillLight;
    scene.add(fillLight);

    const activeRenderer = renderer;
    const applyQualityTier = (tier: EffectiveQualityTier) => {
      if (!activeRenderer || isContextLostRef.current) return;
      const isEco = tier === 'ECO';
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      activeRenderer.setPixelRatio(getDprCapForTier(tier));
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
      forceShadowUpdateRef.current = true;

      if (isEco) {
        scene.environment = null;
        if (envRenderTargetRef.current) {
          envRenderTargetRef.current.dispose();
          envRenderTargetRef.current = null;
        }
        ambientLight.intensity = 1.4;
        fillLight.intensity = 1.05;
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
            scene.environment = null;
          }
        }
        if (envRenderTargetRef.current) {
          scene.environment = envRenderTargetRef.current.texture;
          ambientLight.intensity = 1.15;
          fillLight.intensity = 0.95;
        } else {
          ambientLight.intensity = 1.4;
          fillLight.intensity = 1.05;
        }
      }
    };

    applyQualityRef.current = applyQualityTier;
    applyQualityTier(initialTier);

    // 5. Environment & Weather Systems
    const envSystem = createEnvironmentSystem(simulationEngine.activeScenarioId, simulationEngine.obstacles);
    envSystemRef.current = envSystem;
    scene.add(envSystem.group);

    const weatherSys = createWeatherSystem();
    weatherSystemRef.current = weatherSys;
    scene.add(weatherSys.group);

    // 6. Drones Group (hero GLB composites) + Instanced Drone Layer (6 draw calls for 100–1,000+ drones)
    const dronesGroup = new THREE.Group();
    dronesGroup.name = 'drones_group';
    scene.add(dronesGroup);

    const instancedLayer = createInstancedDroneLayer(128);
    instancedLayerRef.current = instancedLayer;
    scene.add(instancedLayer.group);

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

    const maxConflictLines = 64;
    const conflictPositions = new Float32Array(maxConflictLines * 6);
    const conflictGeo = new THREE.BufferGeometry();
    conflictGeo.setAttribute('position', new THREE.BufferAttribute(conflictPositions, 3));
    const conflictMat = new THREE.LineBasicMaterial({
      color: 0xf06b72,
      transparent: true,
      opacity: 0.95,
    });
    const conflictLinesMesh = new THREE.LineSegments(conflictGeo, conflictMat);
    scene.add(conflictLinesMesh);

    let isDisposed = false;
    isMountedRef.current = true;

    const neededHeroIds = new Set<number>();
    const heroHiddenIds = new Set<number>();

    const syncHeroDrones = (
      mode: DroneRenderMode,
      leaderId: number,
      selectedId: number | null | undefined,
      allowGlb: boolean,
    ) => {
      neededHeroIds.clear();
      const drones = simulationEngine.drones;
      if (mode === 'HERO_GLB') {
        for (let i = 0; i < drones.length; i++) {
          neededHeroIds.add(drones[i].id);
        }
      } else if (mode === 'HYBRID') {
        for (let i = 0; i < drones.length; i++) {
          const id = drones[i].id;
          if (id === leaderId || (selectedId !== null && selectedId !== undefined && id === selectedId)) {
            neededHeroIds.add(id);
          }
        }
      }

      // Remove/dispose hero drones no longer needed in the active render mode
      drones3DMap.current.forEach((d3D, id) => {
        if (!neededHeroIds.has(id)) {
          dronesGroup.remove(d3D.group);
          d3D.dispose();
          drones3DMap.current.delete(id);
        }
      });

      // Create missing hero drones
      neededHeroIds.forEach((id) => {
        if (!drones3DMap.current.has(id)) {
          const drone3D = createProceduralDrone(id);
          drones3DMap.current.set(id, drone3D);
          dronesGroup.add(drone3D.group);
          if (allowGlb) {
            syncDroneGlbVisual(drone3D, id, id === leaderId, true);
          }
        }
      });
    };

    const initialAllowGlb =
      useGlbAssetsRef.current && effectiveTierRef.current !== 'ECO' && glbLoadedCountRef.current > 0;
    const initialRenderMode = resolveDroneRenderMode(
      simulationEngine.drones.length,
      initialAllowGlb,
      effectiveTierRef.current,
    );
    syncHeroDrones(
      initialRenderMode,
      simulationEngine.currentLeaderId,
      controlsRef.current.selectedDroneId,
      initialAllowGlb,
    );
    instancedLayer.group.visible = initialRenderMode !== 'HERO_GLB';

    // Start parallel GLB preload — update UI & upgrade scene ONCE when settled (zero flicker!)
    if (useGlbAssetsRef.current && initialTier !== 'ECO') {
      setIsGlbLoading(true);
      void preloadHiveAssets({
        enabled: true,
        onStatus: (stats) => {
          if (isDisposed || !isMountedRef.current) return;
          if (stats.status === 'ready' || stats.status === 'fallback' || stats.status === 'error') {
            setGlbLoadedCount(stats.loadedCount);
            setIsGlbLoading(false);
          }
        },
      });
    }

    // 7. Raycasting for drone clicks
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onPointerDown = (e: MouseEvent) => {
      pointerDownPos.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: MouseEvent) => {
      const dx = Math.abs(e.clientX - pointerDownPos.current.x);
      const dy = Math.abs(e.clientY - pointerDownPos.current.y);
      if (dx < 6 && dy < 6 && e.button === 0) {
        const rect = activeRenderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        let pickedId: number | null = null;
        if (dronesGroup.children.length > 0) {
          const intersects = raycaster.intersectObjects(dronesGroup.children, true);
          if (intersects.length > 0) {
            let curr: THREE.Object3D | null = intersects[0].object;
            while (curr && curr !== dronesGroup) {
              if (curr.userData && curr.userData.droneId) {
                pickedId = curr.userData.droneId;
                break;
              }
              curr = curr.parent;
            }
          }
        }
        if (pickedId === null) {
          pickedId = instancedLayer.pickDroneId(raycaster);
        }
        if (pickedId !== null) {
          onSelectDroneRef.current(pickedId);
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      keysPressed.current[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };

    activeRenderer.domElement.addEventListener('pointerdown', onPointerDown);
    activeRenderer.domElement.addEventListener('pointerup', onPointerUp);
    activeRenderer.domElement.addEventListener('contextmenu', onContextMenu);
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
      activeRenderer.setPixelRatio(getDprCapForTier(effectiveTierRef.current));
      activeRenderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Pre-allocated scratch vectors for zero GC pressure in rAF loop
    const scratchCentroid = new THREE.Vector3();
    const scratchForward = new THREE.Vector3();
    const scratchRight = new THREE.Vector3();
    const scratchDeltaMove = new THREE.Vector3();
    const scratchTargetLookAt = new THREE.Vector3();
    const scratchTargetCamPos = new THREE.Vector3();

    let animId: number | null = null;
    let lastTime = performance.now();
    let frameIndex = 0;
    let ecoSkipToggle = false;
    let prevShowLinks = controlsRef.current.showLinks;
    let prevShowTrails = controlsRef.current.showTrails;
    let lastSnappedSunX = Number.NaN;
    let lastSnappedSunZ = Number.NaN;
    let lastObservedLeaderId = simulationEngine.currentLeaderId;
    let lastObservedSelectedId = controlsRef.current.selectedDroneId;
    let lastObservedRenderMode: DroneRenderMode = initialRenderMode;
    let lastObservedAllowGlb = initialAllowGlb;
    let lastObservedDroneCount = simulationEngine.drones.length;

    // Perf telemetry accumulators (published every 500ms to window.__HIVE_DEBUG_PERF)
    let perfWindowStart = lastTime;
    let perfFrames = 0;
    let perfMsAccum = 0;

    // Pause CPU/GPU work when browser tab is hidden
    const onVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const loop = (time: number) => {
      if (isDisposed || isContextLostRef.current) {
        animId = null;
        return;
      }
      animId = requestAnimationFrame(loop);

      if (document.hidden) {
        lastTime = time;
        return;
      }

      // Cap ECO mode to ~30fps on low-spec laptops to keep thermals cool
      if (effectiveTierRef.current === 'ECO') {
        ecoSkipToggle = !ecoSkipToggle;
        if (ecoSkipToggle) return;
      }

      const frameStart = performance.now();
      const dt = Math.min(0.05, Math.max(0.0, (time - lastTime) / 1000));
      lastTime = time;
      frameIndex++;

      simulationEngine.step(dt);

      const currentControls = controlsRef.current;

      if (
        simulationEngine.dataMode !== 'LIVE' &&
        currentControls.activeScenarioId &&
        currentControls.activeScenarioId !== simulationEngine.activeScenarioId
      ) {
        simulationEngine.initScenario(currentControls.activeScenarioId);
      }

      if (simulationEngine.activeScenarioId !== envSystem.group.userData.scenarioId) {
        envSystem.rebuildEnvironment(simulationEngine.activeScenarioId, simulationEngine.obstacles);
        envSystem.group.userData.scenarioId = simulationEngine.activeScenarioId;
        forceShadowUpdateRef.current = true;
      }

      weatherSys.update(
        dt,
        currentControls.weather || 'clear',
        camera.position,
        scene,
        sunLightRef.current || undefined,
        ambientLightRef.current || undefined,
        envSystem.terrainMat,
        effectiveTierRef.current === 'ECO' ? 1.4 : undefined,
      );

      const selectedId = currentControls.selectedDroneId;
      const leaderId = simulationEngine.currentLeaderId;
      const avoidBuffer = currentControls.avoidBuffer || 4.8;
      const avoidRadius = avoidBuffer / 2;
      const showSpheres = currentControls.showProximitySpheres !== false;
      const drones = simulationEngine.drones;
      const obstacles = simulationEngine.obstacles;

      // Proximity conflict lines (skip O(N^2) pairwise scan for very large instanced swarms)
      let conflictLineIdx = 0;
      if (drones.length <= 200) {
        const posAttr = conflictGeo.attributes.position as THREE.BufferAttribute;
        const dangerDistSq = avoidBuffer * avoidBuffer * 1.35;

        for (let i = 0; i < drones.length; i++) {
          const d1 = drones[i];
          for (let j = i + 1; j < drones.length; j++) {
            const d2 = drones[j];
            const dx = d1.position.x - d2.position.x;
            const dy = d1.position.y - d2.position.y;
            const dz = d1.position.z - d2.position.z;
            if (dx * dx + dy * dy + dz * dz < dangerDistSq && conflictLineIdx < maxConflictLines) {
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
      }
      conflictLinesMesh.visible = conflictLineIdx > 0;

      // Resolve drone render mode: INSTANCED (ECO or PROC), HERO_GLB (<=32 GLB), or HYBRID (>32 GLB)
      const allowGlb = useGlbAssetsRef.current && effectiveTierRef.current !== 'ECO' && glbLoadedCountRef.current > 0;
      const droneRenderMode = resolveDroneRenderMode(drones.length, allowGlb, effectiveTierRef.current);
      const leaderChanged = leaderId !== lastObservedLeaderId;
      const selectedChanged = selectedId !== lastObservedSelectedId;
      const modeChanged = droneRenderMode !== lastObservedRenderMode;
      const glbChanged = allowGlb !== lastObservedAllowGlb;
      const countChanged = drones.length !== lastObservedDroneCount;

      if (modeChanged || glbChanged || countChanged || (droneRenderMode !== 'INSTANCED' && (leaderChanged || selectedChanged))) {
        syncHeroDrones(droneRenderMode, leaderId, selectedId, allowGlb);
        lastObservedLeaderId = leaderId;
        lastObservedSelectedId = selectedId;
        lastObservedRenderMode = droneRenderMode;
        lastObservedAllowGlb = allowGlb;
        lastObservedDroneCount = drones.length;
      }

      // Update Hero GLB Drones (0 in INSTANCED, 1–2 in HYBRID, <=32 in HERO_GLB)
      const scId = simulationEngine.activeScenarioId;
      if (drones3DMap.current.size > 0) {
        const computeProximity = drones.length <= 200;
        for (let i = 0; i < drones.length; i++) {
          const d = drones[i];
          const d3D = drones3DMap.current.get(d.id);
          if (!d3D) continue;

          let minDistance = 999;
          if (computeProximity) {
            for (let j = 0; j < drones.length; j++) {
              if (i === j) continue;
              const other = drones[j];
              const dx = d.position.x - other.position.x;
              const dy = d.position.y - other.position.y;
              const dz = d.position.z - other.position.z;
              const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
              if (dist < minDistance) minDistance = dist;
            }

            for (let o = 0; o < obstacles.length; o++) {
              const obs = obstacles[o];
              const dx = d.position.x - obs.position.x;
              const dz = d.position.z - obs.position.z;
              const obsRadius = obs.radius || obs.size.x * 0.5;
              const distToHull = Math.sqrt(dx * dx + dz * dz) - obsRadius;
              if (d.position.y < obs.position.y + obs.size.y * 0.5 + 8 && distToHull < minDistance) {
                minDistance = Math.max(0.2, distToHull);
              }
            }
          }

          let proximityLevel = 0;
          if (computeProximity && minDistance <= avoidBuffer * 1.08) {
            proximityLevel = Math.max(0.05, Math.min(1.0, 1.0 - (minDistance - 1.2) / (avoidBuffer * 1.08 - 1.2)));
          }

          const isLeader = d.id === leaderId && !d.isFaulted;
          if (allowGlb && (leaderChanged || glbChanged)) {
            syncDroneGlbVisual(d3D, d.id, isLeader, true);
          }

          const groundY = getTerrainElevation(d.position.x, d.position.z, scId);
          d3D.update(
            d.position,
            d.heading,
            d.pitch,
            d.roll,
            isLeader,
            d.id === selectedId,
            d.isFaulted,
            dt,
            proximityLevel,
            avoidRadius,
            groundY,
            showSpheres,
          );
        }
      }

      // Update Instanced Drone Layer (6 draw calls for all non-hero drones)
      let instancedDroneCount = 0;
      if (droneRenderMode === 'INSTANCED') {
        instancedLayer.group.visible = true;
        instancedLayer.update(drones, leaderId, selectedId, dt);
        instancedDroneCount = drones.length;
      } else if (droneRenderMode === 'HYBRID') {
        instancedLayer.group.visible = true;
        heroHiddenIds.clear();
        drones3DMap.current.forEach((_v, id) => {
          heroHiddenIds.add(id);
        });
        instancedLayer.update(drones, leaderId, selectedId, dt, heroHiddenIds);
        instancedDroneCount = Math.max(0, drones.length - heroHiddenIds.size);
      } else {
        instancedLayer.group.visible = false;
      }

      // Drop Line
      if (selectedId && currentControls.showDropLines) {
        const selDrone = drones.find((d) => d.id === selectedId);
        if (selDrone) {
          dropLineMesh.visible = true;
          const pDrop = dropLineGeo.attributes.position as THREE.BufferAttribute;
          pDrop.setXYZ(0, selDrone.position.x, selDrone.position.y, selDrone.position.z);
          pDrop.setXYZ(1, selDrone.position.x, getTerrainElevation(selDrone.position.x, selDrone.position.z, scId), selDrone.position.z);
          pDrop.needsUpdate = true;
          dropLineMesh.computeLineDistances();
        } else {
          dropLineMesh.visible = false;
        }
      } else {
        dropLineMesh.visible = false;
      }

      // Links & Trails (throttled in ECO)
      const linksChanged = currentControls.showLinks !== prevShowLinks;
      const trailsChanged = currentControls.showTrails !== prevShowTrails;
      if (effectiveTierRef.current !== 'ECO' || frameIndex % 3 === 0 || linksChanged || trailsChanged) {
        envSystem.updateLinks(drones, currentControls.showLinks);
        envSystem.updateTrails(drones, currentControls.showTrails);
        prevShowLinks = currentControls.showLinks;
        prevShowTrails = currentControls.showTrails;
      }

      // Camera Update (zero auto-zoom-out!)
      const curMode = activeModeRef.current || 'FREE_VIEW';
      const isFreeMode = curMode === 'FREE_VIEW' || curMode === 'ORBIT_FREE';

      let cX = 0;
      let cY = 0;
      let cZ = 0;
      const cCount = Math.max(1, drones.length);
      for (let i = 0; i < drones.length; i++) {
        cX += drones[i].position.x;
        cY += drones[i].position.y;
        cZ += drones[i].position.z;
      }
      scratchCentroid.set(cX / cCount, cY / cCount, cZ / cCount);

      const leaderDrone = drones.find((d) => d.id === leaderId && !d.isFaulted) || drones[0];
      const selectedDroneObj = selectedId ? drones.find((d) => d.id === selectedId) : undefined;
      const targetDrone = selectedDroneObj || leaderDrone;

      if (isFreeMode) {
        orbitControls.enabled = true;
        camera.up.copy(WORLD_UP);

        let fwdAmount = 0;
        let rightAmount = 0;
        let upAmount = 0;
        const flightSpeed = (keysPressed.current['shift'] ? 220 : 100) * dt;

        if (keysPressed.current['w'] || keysPressed.current['arrowup']) fwdAmount += flightSpeed;
        if (keysPressed.current['s'] || keysPressed.current['arrowdown']) fwdAmount -= flightSpeed;
        if (keysPressed.current['a'] || keysPressed.current['arrowleft']) rightAmount -= flightSpeed;
        if (keysPressed.current['d'] || keysPressed.current['arrowright']) rightAmount += flightSpeed;
        if (keysPressed.current['e'] || keysPressed.current[' ']) upAmount += flightSpeed;
        if (keysPressed.current['q']) upAmount -= flightSpeed;

        if (fwdAmount !== 0 || rightAmount !== 0 || upAmount !== 0) {
          camera.getWorldDirection(scratchForward);
          scratchForward.y = 0;
          if (scratchForward.lengthSq() > 1e-6) {
            scratchForward.normalize();
            scratchRight.crossVectors(scratchForward, WORLD_UP).normalize();
            scratchDeltaMove.set(0, 0, 0);
            scratchDeltaMove.addScaledVector(scratchForward, fwdAmount);
            scratchDeltaMove.addScaledVector(scratchRight, rightAmount);
            scratchDeltaMove.y += upAmount;
            camera.position.add(scratchDeltaMove);
            orbitControls.target.add(scratchDeltaMove);
          }
        }

        orbitControls.update();
      } else {
        orbitControls.enabled = false;
        scratchTargetLookAt.set(10, 26, 5);
        scratchTargetCamPos.copy(DEFAULT_CAM_POS);

        if (curMode === 'TOP_DOWN') {
          camera.up.set(0, 0, -1);
          const focalX = targetDrone ? targetDrone.position.x : scratchCentroid.x;
          const focalZ = targetDrone ? targetDrone.position.z : scratchCentroid.z;
          scratchTargetLookAt.set(focalX, 0, focalZ);
          scratchTargetCamPos.set(focalX, 340, focalZ + 0.01);
        } else if (curMode === 'FOLLOW_LEADER' && leaderDrone) {
          camera.up.copy(WORLD_UP);
          scratchTargetLookAt.set(leaderDrone.position.x, leaderDrone.position.y + 1, leaderDrone.position.z);
          const h = leaderDrone.heading || 0;
          scratchTargetCamPos.set(
            leaderDrone.position.x - 42 * Math.sin(h),
            leaderDrone.position.y + 18,
            leaderDrone.position.z - 42 * Math.cos(h),
          );
        } else if (curMode === 'CHASE_CAM' && targetDrone) {
          camera.up.copy(WORLD_UP);
          const h = targetDrone.heading || 0;
          scratchTargetCamPos.set(
            targetDrone.position.x - 20 * Math.sin(h),
            targetDrone.position.y + 6,
            targetDrone.position.z - 20 * Math.cos(h),
          );
          scratchTargetLookAt.set(
            targetDrone.position.x + 32 * Math.sin(h),
            targetDrone.position.y + 2,
            targetDrone.position.z + 32 * Math.cos(h),
          );
        } else if (curMode === 'FOLLOW_SELECTED' && (selectedDroneObj || leaderDrone)) {
          camera.up.copy(WORLD_UP);
          const dtf = selectedDroneObj || leaderDrone;
          scratchTargetLookAt.set(dtf.position.x, dtf.position.y + 1, dtf.position.z);
          scratchTargetCamPos.set(dtf.position.x + 34, dtf.position.y + 20, dtf.position.z + 34);
        } else if (curMode === 'SIDE_PROFILE') {
          camera.up.copy(WORLD_UP);
          scratchTargetLookAt.set(scratchCentroid.x, Math.max(25, scratchCentroid.y), scratchCentroid.z);
          scratchTargetCamPos.set(scratchCentroid.x + 260, Math.max(25, scratchCentroid.y), scratchCentroid.z);
        } else if (curMode === 'ISOMETRIC') {
          camera.up.copy(WORLD_UP);
          scratchTargetLookAt.set(scratchCentroid.x, Math.max(25, scratchCentroid.y), scratchCentroid.z);
          scratchTargetCamPos.set(scratchCentroid.x + 150, Math.max(25, scratchCentroid.y) + 125, scratchCentroid.z + 150);
        }

        const damp = 1 - Math.exp(-8.0 * dt);
        camera.position.lerp(scratchTargetCamPos, damp);
        orbitControls.target.lerp(scratchTargetLookAt, damp);
        if (!Number.isFinite(camera.position.x)) camera.position.copy(DEFAULT_CAM_POS);
        if (!Number.isFinite(orbitControls.target.x)) orbitControls.target.copy(DEFAULT_CAM_TARGET);
        camera.lookAt(orbitControls.target);
      }

      // Snap sun shadow camera to a 20m grid + throttle shadow pass to every 8 frames (huge GPU savings, zero shimmering!)
      if (sunLightRef.current && effectiveTierRef.current !== 'ECO') {
        const focal = isFreeMode ? orbitControls.target : scratchCentroid;
        const snappedX = Math.round(focal.x / 20) * 20;
        const snappedZ = Math.round(focal.z / 20) * 20;
        const movedGrid = snappedX !== lastSnappedSunX || snappedZ !== lastSnappedSunZ;
        if (movedGrid) {
          lastSnappedSunX = snappedX;
          lastSnappedSunZ = snappedZ;
          sunLightRef.current.target.position.set(snappedX, 0, snappedZ);
          sunLightRef.current.target.updateMatrixWorld();
          sunLightRef.current.position.set(snappedX + 200, 320, snappedZ + 160);
        }
        if (forceShadowUpdateRef.current || movedGrid || (currentControls.isRunning && frameIndex % 8 === 0)) {
          activeRenderer.shadowMap.needsUpdate = true;
          forceShadowUpdateRef.current = false;
        }
      }

      simulationEngine.cameraTelemetry = {
        pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        target: { x: orbitControls.target.x, y: orbitControls.target.y, z: orbitControls.target.z },
      };

      if (!isDisposed) {
        activeRenderer.render(scene, camera);
      }

      // Update lightweight debug perf snapshot every 500ms
      const frameEnd = performance.now();
      perfFrames++;
      perfMsAccum += frameEnd - frameStart;
      const elapsed = frameEnd - perfWindowStart;
      if (elapsed >= 500 && typeof window !== 'undefined') {
        const info = activeRenderer.info;
        window.__HIVE_DEBUG_PERF = {
          fps: Math.round((perfFrames * 1000) / Math.max(1, elapsed)),
          frameMs: Number((perfMsAccum / Math.max(1, perfFrames)).toFixed(2)),
          drawCalls: info.render.calls,
          triangles: info.render.triangles,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          qualityTier: effectiveTierRef.current,
          assetMode: useGlbAssetsRef.current && effectiveTierRef.current !== 'ECO' && glbLoadedCountRef.current > 0 ? 'GLB' : 'PROC',
          glbLoadedCount: glbLoadedCountRef.current,
          weatherMode: currentControls.weather || 'clear',
          cameraPos: [
            Number(camera.position.x.toFixed(1)),
            Number(camera.position.y.toFixed(1)),
            Number(camera.position.z.toFixed(1)),
          ],
          cameraTarget: [
            Number(orbitControls.target.x.toFixed(1)),
            Number(orbitControls.target.y.toFixed(1)),
            Number(orbitControls.target.z.toFixed(1)),
          ],
          droneCount: drones.length,
          droneRenderMode,
          instancedDroneCount,
        };
        perfWindowStart = frameEnd;
        perfFrames = 0;
        perfMsAccum = 0;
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
      forceShadowUpdateRef.current = true;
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
      isMountedRef.current = false;
      applyQualityRef.current = null;
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
      drones3DMap.current.forEach((d3D) => {
        dronesGroup.remove(d3D.group);
        d3D.dispose();
      });
      drones3DMap.current.clear();
      scene.remove(instancedLayer.group);
      instancedLayer.dispose();
      instancedLayerRef.current = null;
      envSystem.dispose();
      weatherSys.dispose();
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
      disposeAssetPipeline();
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      orbitControlsRef.current = null;
      sunLightRef.current = null;
      ambientLightRef.current = null;
      fillLightRef.current = null;
      envSystemRef.current = null;
      weatherSystemRef.current = null;
      if (container.contains(activeRenderer.domElement)) {
        container.removeChild(activeRenderer.domElement);
      }
    };
  }, []);

  const effectiveBadgeHint =
    qualityMode === 'AUTO' ? (effectiveTier === 'ECO' ? 'ECO' : 'BAL') : null;

  return (
    <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
      {/* Three.js Canvas Container */}
      <div
        ref={containerRef}
        role="img"
        aria-label="Interactive 3D drone swarm simulation viewport"
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Non-blocking GLB Asset Loading Indicator */}
      {isGlbLoading && !webglError && (
        <div
          role="status"
          aria-live="polite"
          style={{ top: 'calc(3.25rem + var(--hive-drawer-offset, 0px))' }}
          className="absolute left-3 z-30 flex items-center gap-2 rounded-lg border border-[#38bdf8]/30 bg-[#0f1724]/90 px-2.5 py-1 font-mono text-[10px] text-[#8ad2ff] backdrop-blur-md shadow-lg"
        >
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#38bdf8] border-t-transparent animate-spin" aria-hidden="true" />
          <span>Loading 3D assets…</span>
        </div>
      )}

      {/* Compact Top-Left WebGL Render Quality & Asset Mode Switcher */}
      {!webglError && (
        <div
          role="group"
          aria-label="WebGL render quality selector"
          style={{ top: 'calc(0.75rem + var(--hive-drawer-offset, 0px))' }}
          className="absolute left-3 z-30 flex items-center gap-0.5 rounded-lg border border-[#2A384A] bg-[#151F2D]/85 p-0.5 backdrop-blur-md shadow-lg"
        >
          {QUALITY_OPTIONS.map(({ mode, label, ariaLabel }) => {
            const isSelected = qualityMode === mode;
            const title =
              mode === 'AUTO'
                ? `Auto quality (currently ${effectiveTier})`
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
          <span className="mx-0.5 h-4 w-px bg-[#2A384A]" aria-hidden="true" />
          <button
            type="button"
            disabled={effectiveTier === 'ECO'}
            onClick={() => {
              if (effectiveTierRef.current === 'ECO') return;
              const next = !useGlbAssets;
              setUseGlbAssets(next);
              if (!next) return;
              // Reuse already-cached templates without re-fetching manifest.json
              const stats = getAssetPipelineStats();
              if (stats.status === 'ready' && stats.loadedCount > 0) {
                setGlbLoadedCount(stats.loadedCount);
                return;
              }
              void preloadHiveAssets({
                enabled: true,
                onStatus: (nextStats) => {
                  if (!isMountedRef.current) return;
                  if (nextStats.status === 'ready' || nextStats.status === 'fallback' || nextStats.status === 'error') {
                    setGlbLoadedCount(nextStats.loadedCount);
                  }
                },
              });
            }}
            aria-label="Toggle optional GLB 3D assets"
            aria-pressed={useGlbAssets && effectiveTier !== 'ECO'}
            title={
              effectiveTier === 'ECO'
                ? 'ECO mode forces lightweight procedural geometry'
                : useGlbAssets
                ? `Artist-swappable GLB assets active (${glbLoadedCount} loaded)`
                : 'Using lightweight procedural fallback geometry'
            }
            className={`rounded-md px-2 py-1 font-mono text-[10px] font-semibold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#8ad2ff] disabled:opacity-50 disabled:cursor-not-allowed ${
              useGlbAssets && effectiveTier !== 'ECO'
                ? 'cursor-pointer bg-[#d2c1ff]/15 text-[#d2c1ff] border border-[#d2c1ff]/40'
                : 'cursor-pointer border border-transparent text-[#9BAABD] hover:text-[#EAF1F8] hover:bg-[#1B2838]/70'
            }`}
          >
            {useGlbAssets && effectiveTier !== 'ECO' ? `GLB${glbLoadedCount ? `:${glbLoadedCount}` : ''}` : 'PROC'}
          </button>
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
