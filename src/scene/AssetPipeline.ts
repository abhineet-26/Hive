import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AssetCategory = 'drone' | 'environment';

export interface AssetManifestEntry {
  id: string;
  name: string;
  category: AssetCategory;
  path: string;
  targetWingspanMeters?: number;
  targetHeightMeters?: number;
  triangleBudget: number;
  upAxis: string;
  forwardAxis?: string;
  license: string;
  fallback: string;
}

export interface AssetCoordinateSystem {
  upAxis: string;
  forwardAxis?: string;
  units: string;
}

export interface AssetManifest {
  version: number;
  coordinateSystem: AssetCoordinateSystem;
  assets: AssetManifestEntry[];
}

export type AssetLoadStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'error';

export interface AssetPipelineStats {
  status: AssetLoadStatus;
  loadedCount: number;
  failedCount: number;
  fallbackCount: number;
  totalTriangles: number;
  enabled: boolean;
  assetIds: string[];
  errors: string[];
}

export interface PreloadHiveAssetsOptions {
  manifestUrl?: string;
  enabled?: boolean;
  timeoutMs?: number;
  onStatus?: (stats: AssetPipelineStats) => void;
}

export interface CloneAssetOptions {
  useGlb?: boolean;
  desiredSpanMeters?: number;
}

export interface InstancedAssetPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
}

interface CachedAssetRecord {
  group: THREE.Group;
  entry: AssetManifestEntry;
  triangles: number;
  scaleFactor: number;
  horizontalSpanMeters: number;
  heightMeters: number;
}

const DEFAULT_MANIFEST_URL = '/assets/models/manifest.json';
const DEFAULT_TIMEOUT_MS = 8000;
const PRELOAD_CONCURRENCY = 8;
const EPSILON = 1e-6;
const PIVOT_USER_DATA_FLAG = '__hiveNormalizedPivot';

const templateCache = new Map<string, CachedAssetRecord>();
let loadGeneration = 0;

function createInitialStats(enabled = false, status: AssetLoadStatus = 'idle'): AssetPipelineStats {
  return {
    status,
    loadedCount: 0,
    failedCount: 0,
    fallbackCount: 0,
    totalTriangles: 0,
    enabled,
    assetIds: [],
    errors: [],
  };
}

let pipelineStats: AssetPipelineStats = createInitialStats(false, 'idle');

function snapshotStats(): AssetPipelineStats {
  return {
    ...pipelineStats,
    assetIds: [...pipelineStats.assetIds],
    errors: [...pipelineStats.errors],
  };
}

function emitStatus(onStatus?: (stats: AssetPipelineStats) => void): AssetPipelineStats {
  const snapshot = snapshotStats();
  if (onStatus) {
    try {
      onStatus(snapshot);
    } catch {
      // Never allow listener errors to break the asset pipeline.
    }
  }
  return snapshot;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isValidManifestEntry(value: unknown): value is AssetManifestEntry {
  if (!isPlainObject(value)) return false;

  if (!isNonEmptyString(value.id)) return false;
  if (!isNonEmptyString(value.name)) return false;
  if (value.category !== 'drone' && value.category !== 'environment') return false;
  if (!isNonEmptyString(value.path)) return false;
  if (!value.path.startsWith('/assets/models/') || !value.path.endsWith('.glb') || value.path.includes('..')) {
    return false;
  }

  if (value.targetWingspanMeters !== undefined && !isPositiveFiniteNumber(value.targetWingspanMeters)) {
    return false;
  }
  if (value.targetHeightMeters !== undefined && !isPositiveFiniteNumber(value.targetHeightMeters)) {
    return false;
  }

  if (typeof value.triangleBudget !== 'number' || !Number.isFinite(value.triangleBudget) || value.triangleBudget <= 0) {
    return false;
  }

  if (value.upAxis !== 'Y') return false;
  if (value.targetWingspanMeters === undefined && value.targetHeightMeters === undefined) return false;
  if (value.forwardAxis !== undefined && !isNonEmptyString(value.forwardAxis)) return false;
  if (!isNonEmptyString(value.license)) return false;
  if (!isNonEmptyString(value.fallback)) return false;

  return true;
}

function isValidCoordinateSystem(value: unknown): value is AssetCoordinateSystem {
  if (!isPlainObject(value)) return false;
  if (value.upAxis !== 'Y') return false;
  if (value.units !== 'meters') return false;
  if (value.forwardAxis !== undefined && !isNonEmptyString(value.forwardAxis)) return false;
  return true;
}

/**
 * Pure runtime type guard for validating asset manifests without requiring DOM APIs.
 */
export function isValidAssetManifest(value: unknown): value is AssetManifest {
  if (!isPlainObject(value)) return false;
  if (value.version !== 1) {
    return false;
  }
  if (!isValidCoordinateSystem(value.coordinateSystem)) return false;
  if (!Array.isArray(value.assets)) return false;

  const seenIds = new Set<string>();
  for (const item of value.assets) {
    if (!isValidManifestEntry(item)) return false;
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
  }

  return true;
}

/**
 * Fetches and validates the asset manifest. Never throws; returns null on any failure or timeout.
 */
export async function loadAssetManifest(
  url: string = DEFAULT_MANIFEST_URL,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<AssetManifest | null> {
  if (!isNonEmptyString(url) || typeof fetch !== 'function') {
    return null;
  }

  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId: ReturnType<typeof setTimeout> | undefined;

  try {
    if (controller) {
      timerId = setTimeout(() => {
        controller.abort();
      }, effectiveTimeout);
    }

    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response || !response.ok) {
      return null;
    }

    const data: unknown = await response.json();
    if (!isValidAssetManifest(data)) {
      return null;
    }

    return data;
  } catch {
    return null;
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

function countGeometryTriangles(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry;
  if (!geometry) return 0;

  let baseTriangles = 0;
  if (geometry.index) {
    baseTriangles = Math.floor(geometry.index.count / 3);
  } else {
    const positionAttr = geometry.getAttribute('position');
    if (positionAttr) {
      baseTriangles = Math.floor(positionAttr.count / 3);
    }
  }

  const instancedMesh = mesh as THREE.InstancedMesh;
  if (instancedMesh.isInstancedMesh && Number.isFinite(instancedMesh.count)) {
    return baseTriangles * Math.max(0, instancedMesh.count);
  }

  return baseTriangles;
}

/**
 * Normalizes a loaded asset group in-place via an internal pivot so the returned group keeps
 * identity transform while fitting target dimensions, horizontal centering, and vertical alignment.
 */
export function normalizeAssetGroup(
  group: THREE.Group,
  entry: AssetManifestEntry,
): { triangles: number; scaleFactor: number } {
  let triangles = 0;
  let scaleFactor = 1;

  if (group.children.length > 0) {
    const pivot = new THREE.Group();
    pivot.name = `${entry.id}__normalized_pivot`;
    pivot.userData[PIVOT_USER_DATA_FLAG] = true;

    while (group.children.length > 0) {
      pivot.add(group.children[0]);
    }
    group.add(pivot);

    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    group.scale.set(1, 1, 1);
    group.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(pivot);
    if (!rawBox.isEmpty()) {
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);

      if (isPositiveFiniteNumber(entry.targetWingspanMeters)) {
        const horizontalSpan = Math.max(rawSize.x, rawSize.z);
        if (horizontalSpan > EPSILON) {
          scaleFactor = entry.targetWingspanMeters / horizontalSpan;
        }
      } else if (isPositiveFiniteNumber(entry.targetHeightMeters)) {
        if (rawSize.y > EPSILON) {
          scaleFactor = entry.targetHeightMeters / rawSize.y;
        }
      }

      if (scaleFactor !== 1) {
        pivot.scale.setScalar(scaleFactor);
        pivot.updateMatrixWorld(true);
      }

      const scaledBox = new THREE.Box3().setFromObject(pivot);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);

      const offsetY = entry.category === 'environment' ? -scaledBox.min.y : -center.y;
      pivot.position.set(-center.x, offsetY, -center.z);
      group.updateMatrixWorld(true);
    }
  }

  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.frustumCulled = true;
      triangles += countGeometryTriangles(mesh);
    }
  });

  group.userData.assetId = entry.id;
  group.userData.assetSource = 'glb';
  group.userData.assetCategory = entry.category;
  group.userData.upAxis = entry.upAxis;
  if (entry.forwardAxis !== undefined) {
    group.userData.forwardAxis = entry.forwardAxis;
  }
  group.userData.triangleBudget = entry.triangleBudget;
  group.userData.triangles = triangles;
  group.userData.scaleFactor = scaleFactor;
  if (entry.triangleBudget > 0 && triangles > entry.triangleBudget) {
    group.userData.overTriangleBudget = true;
  }

  return { triangles, scaleFactor };
}

function collectDisposableResources(
  root: THREE.Object3D,
  geometries: Set<THREE.BufferGeometry>,
  materials: Set<THREE.Material>,
  textures: Set<THREE.Texture>,
): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      geometries.add(mesh.geometry);
    }

    const mat = mesh.material;
    const matList = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const material of matList) {
      if (!material || typeof material.dispose !== 'function') continue;
      materials.add(material);

      const record = material as unknown as Record<string, unknown>;
      for (const value of Object.values(record)) {
        if (value && typeof value === 'object' && (value as THREE.Texture).isTexture === true) {
          textures.add(value as THREE.Texture);
        }
      }
    }
  });
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  collectDisposableResources(root, geometries, materials, textures);

  for (const texture of textures) {
    texture.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }
  for (const geometry of geometries) {
    geometry.dispose();
  }
}

async function loadGltfWithTimeout(
  loader: GLTFLoader,
  path: string,
  timeoutMs: number,
): Promise<THREE.Group> {
  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Timed out after ${effectiveTimeout}ms loading ${path}`));
    }, effectiveTimeout);
  });

  try {
    const gltf = await Promise.race([loader.loadAsync(path), timeoutPromise]);
    return gltf.scene;
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

/**
 * Loads the asset manifest and caches normalized GLB templates with per-asset error isolation.
 * Falls back cleanly when disabled, missing, invalid, or when individual GLBs fail to load.
 */
export async function preloadHiveAssets(
  options: PreloadHiveAssetsOptions = {},
): Promise<AssetPipelineStats> {
  const manifestUrl = options.manifestUrl ?? DEFAULT_MANIFEST_URL;
  const enabled = options.enabled ?? true;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const onStatus = options.onStatus;

  const generation = ++loadGeneration;

  if (!enabled) {
    pipelineStats = createInitialStats(false, 'fallback');
    return emitStatus(onStatus);
  }

  pipelineStats = createInitialStats(true, 'loading');
  emitStatus(onStatus);

  try {
    const manifest = await loadAssetManifest(manifestUrl, timeoutMs);
    if (generation !== loadGeneration) {
      return snapshotStats();
    }

    if (!manifest) {
      pipelineStats = {
        ...createInitialStats(true, 'fallback'),
        errors: [`Asset manifest unavailable at ${manifestUrl}; using procedural fallbacks.`],
      };
      return emitStatus(onStatus);
    }

    if (manifest.assets.length === 0) {
      pipelineStats = createInitialStats(true, 'fallback');
      return emitStatus(onStatus);
    }

    const loader = new GLTFLoader();
    const errors: string[] = [];
    const assetIds: string[] = [];
    let loadedCount = 0;
    let failedCount = 0;
    let totalTriangles = 0;

    const pushProgress = () => {
      pipelineStats = {
        status: 'loading',
        loadedCount,
        failedCount,
        fallbackCount: pipelineStats.fallbackCount,
        totalTriangles,
        enabled: true,
        assetIds: [...assetIds],
        errors: [...errors],
      };
      emitStatus(onStatus);
    };

    const loadSingleEntry = async (entry: AssetManifestEntry): Promise<void> => {
      if (generation !== loadGeneration) return;

      const existing = templateCache.get(entry.id);
      if (existing) {
        loadedCount += 1;
        totalTriangles += existing.triangles;
        assetIds.push(entry.id);
        return;
      }

      try {
        const scene = await loadGltfWithTimeout(loader, entry.path, timeoutMs);
        if (generation !== loadGeneration) {
          disposeObjectTree(scene);
          return;
        }

        const { triangles, scaleFactor } = normalizeAssetGroup(scene, entry);
        if (entry.triangleBudget > 0 && triangles > entry.triangleBudget) {
          console.warn(
            `[AssetPipeline] "${entry.id}" has ${triangles} triangles (budget: ${entry.triangleBudget}).`,
          );
        }

        const bounds = new THREE.Box3().setFromObject(scene);
        const size = new THREE.Vector3();
        if (!bounds.isEmpty()) {
          bounds.getSize(size);
        }

        templateCache.set(entry.id, {
          group: scene,
          entry,
          triangles,
          scaleFactor,
          horizontalSpanMeters: Math.max(size.x, size.z),
          heightMeters: size.y,
        });

        loadedCount += 1;
        totalTriangles += triangles;
        assetIds.push(entry.id);
      } catch (err) {
        failedCount += 1;
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${entry.id}: ${message}`);
      }
    };

    // Load in parallel batches so 40+ small GLBs finish quickly without serial waterfalls.
    const queue = [...manifest.assets];
    for (let i = 0; i < queue.length; i += PRELOAD_CONCURRENCY) {
      if (generation !== loadGeneration) {
        return snapshotStats();
      }
      const batch = queue.slice(i, i + PRELOAD_CONCURRENCY);
      await Promise.allSettled(batch.map((entry) => loadSingleEntry(entry)));
      if (generation !== loadGeneration) {
        return snapshotStats();
      }
      pushProgress();
    }

    if (generation !== loadGeneration) {
      return snapshotStats();
    }

    const finalStatus: AssetLoadStatus = loadedCount > 0 ? 'ready' : 'fallback';
    pipelineStats = {
      status: finalStatus,
      loadedCount,
      failedCount,
      fallbackCount: pipelineStats.fallbackCount,
      totalTriangles,
      enabled: true,
      assetIds,
      errors,
    };
    return emitStatus(onStatus);
  } catch (err) {
    if (generation !== loadGeneration) {
      return snapshotStats();
    }

    const message = err instanceof Error ? err.message : String(err);
    pipelineStats = {
      ...createInitialStats(true, 'error'),
      errors: [message],
    };
    return emitStatus(onStatus);
  }
}

/**
 * Returns the cached normalized GLB template group for an asset id, or null if unavailable.
 */
export function getCachedAssetTemplate(assetId: string): THREE.Group | null {
  return templateCache.get(assetId)?.group ?? null;
}

/**
 * Extracts normalized geometry, material, and baked root-relative localMatrix entries
 * from a cached GLB template so repeated environment props can be rendered via THREE.InstancedMesh.
 */
export function extractInstancedParts(assetId: string): InstancedAssetPart[] | null {
  const cached = templateCache.get(assetId);
  if (!cached) return null;

  const root = cached.group;
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const parts: InstancedAssetPart[] = [];

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    const rawMat = mesh.material;
    const material = Array.isArray(rawMat) ? rawMat[0] : rawMat;
    if (!material) return;

    const localMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    parts.push({
      geometry: mesh.geometry,
      material,
      localMatrix,
    });
  });

  return parts.length > 0 ? parts : null;
}

/**
 * Always returns a usable THREE.Group: clones the cached GLB template (sharing geometries
 * and materials for low-end GPU efficiency) when enabled and cached, or invokes fallbackFactory.
 */
export function cloneAssetOrFallback(
  assetId: string,
  fallbackFactory: () => THREE.Group,
  options?: CloneAssetOptions,
): THREE.Group {
  const useGlb = options?.useGlb !== false;
  const cached = useGlb ? templateCache.get(assetId) : undefined;

  if (cached) {
    const clone = cached.group.clone(true);

    const desiredSpan = options?.desiredSpanMeters;
    if (isPositiveFiniteNumber(desiredSpan) && cached.horizontalSpanMeters > EPSILON) {
      const ratio = desiredSpan / cached.horizontalSpanMeters;
      const pivot = clone.children.find((child) => child.userData?.[PIVOT_USER_DATA_FLAG] === true);
      if (pivot) {
        pivot.scale.multiplyScalar(ratio);
        pivot.position.multiplyScalar(ratio);
      } else {
        clone.scale.multiplyScalar(ratio);
      }
      clone.updateMatrixWorld(true);
    }

    clone.userData.assetId = assetId;
    clone.userData.assetSource = 'glb';
    return clone;
  }

  const fallback = fallbackFactory();
  pipelineStats.fallbackCount += 1;
  fallback.userData.assetId = assetId;
  fallback.userData.assetSource = 'procedural';
  return fallback;
}

/**
 * Returns a defensive snapshot of current asset pipeline statistics.
 */
export function getAssetPipelineStats(): AssetPipelineStats {
  return snapshotStats();
}

/**
 * Disposes all cached template geometries, materials, and textures and resets pipeline state.
 */
export function disposeAssetPipeline(): void {
  loadGeneration += 1;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  for (const record of templateCache.values()) {
    collectDisposableResources(record.group, geometries, materials, textures);
  }

  for (const texture of textures) {
    texture.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }
  for (const geometry of geometries) {
    geometry.dispose();
  }

  templateCache.clear();
  pipelineStats = createInitialStats(false, 'idle');
}
