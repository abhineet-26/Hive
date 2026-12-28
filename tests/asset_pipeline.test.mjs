import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PUBLIC_DIR = path.join(REPO_ROOT, 'public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'assets', 'models');
const MANIFEST_PATH = path.join(MODELS_DIR, 'manifest.json');
const ASSET_LICENSES_PATH = path.join(REPO_ROOT, 'blender', 'ASSET_LICENSES.md');
const EXPORT_SCRIPT_PATH = path.join(REPO_ROOT, 'blender', 'scripts', 'export_hive_assets.py');
const GENERATE_SCRIPT_PATH = path.join(REPO_ROOT, 'blender', 'scripts', 'generate_glb_assets.py');
const ASSET_PIPELINE_PATH = path.join(REPO_ROOT, 'src', 'scene', 'AssetPipeline.ts');

const MAX_GLB_BYTES = 100 * 1024;
const EXPECTED_ASSET_IDS = [
  'hive_drone_leader',
  'hive_drone_scout',
  'hive_drone_heavy',
  'hive_landing_pad',
  'hive_relay_tower',
  'hive_building_skyscraper',
  'hive_building_deco',
  'hive_building_helipad',
  'hive_building_rotunda',
  'hive_tree_deciduous',
  'hive_tree_conifer',
  'hive_grass_tuft',
  'hive_street_lamp',
  'hive_park_fountain',
  'hive_rock_boulder',
  'hive_mountain_peak',
  'hive_industrial_tank',
  'hive_wind_turbine',
  'hive_radar_radome',
  'hive_rescue_tent',
  'hive_flare_stack',
  'hive_distillation_col',
  'hive_hortonsphere',
  'hive_compressor_hall',
  'hive_substation',
  'hive_pipe_rack',
  'hive_oil_rig',
  'hive_support_vessel',
  'hive_channel_buoy_port',
  'hive_channel_buoy_stbd',
  'hive_subsea_wellhead',
  'hive_atc_tower',
  'hive_hardened_hangar',
  'hive_avionics_complex',
  'hive_runway_light',
  'hive_weather_cloud_fair',
  'hive_weather_cloud_storm',
  'hive_weather_fog_bank',
  'hive_weather_rain_drop',
  'hive_weather_lightning_bolt',
];
const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_VERSION = 2;
const CHUNK_TYPE_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_TYPE_BIN = 0x004e4942; // 'BIN\0'
const SCALE_TOLERANCE = 0.25; // ±25%

const ALLOWED_CATEGORIES = new Set(['drone', 'environment']);
const ALLOWED_ALPHA_MODES = new Set(['OPAQUE', 'MASK', 'BLEND']);

const MODE_TRIANGLES = 4;
const MODE_TRIANGLE_STRIP = 5;
const MODE_TRIANGLE_FAN = 6;

const NODE_IMPORT_FALLBACK_CODES = new Set([
  'ERR_MODULE_NOT_FOUND',
  'ERR_UNKNOWN_FILE_EXTENSION',
  'ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX',
  'ERR_INVALID_TYPESCRIPT_SYNTAX',
  'ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING',
]);

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function readJsonFile(filePath) {
  assert.ok(fs.existsSync(filePath), `Expected JSON file to exist: ${filePath}`);
  const raw = fs.readFileSync(filePath, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    assert.fail(`Invalid JSON in ${filePath}: ${err.message}`);
  }
}

function resolveModelPath(assetPath) {
  assert.ok(isNonEmptyString(assetPath), `Asset path must be a non-empty string, got ${JSON.stringify(assetPath)}`);
  assert.ok(
    assetPath.startsWith('/assets/models/'),
    `Asset path must start with "/assets/models/", got "${assetPath}"`
  );
  assert.ok(assetPath.endsWith('.glb'), `Asset path must end with ".glb", got "${assetPath}"`);
  assert.ok(!assetPath.includes('..'), `Asset path must not contain path traversal (".."): "${assetPath}"`);
  assert.ok(!assetPath.includes('\\'), `Asset path must use forward slashes only: "${assetPath}"`);
  assert.ok(!assetPath.includes('\0'), `Asset path must not contain null bytes: "${assetPath}"`);

  const resolved = path.resolve(PUBLIC_DIR, `.${assetPath}`);
  assert.ok(
    resolved.startsWith(`${MODELS_DIR}${path.sep}`),
    `Resolved asset path escapes models directory: "${assetPath}" -> "${resolved}"`
  );
  return resolved;
}

function formatHex(value) {
  return `0x${(value >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

function assertWithinTolerance(actual, target, label, assetId) {
  const minAllowed = target * (1 - SCALE_TOLERANCE);
  const maxAllowed = target * (1 + SCALE_TOLERANCE);
  assert.ok(
    actual >= minAllowed && actual <= maxAllowed,
    `${assetId}: ${label} ${actual.toFixed(4)}m is outside ±25% of target ${target}m ` +
      `(expected [${minAllowed.toFixed(4)}m, ${maxAllowed.toFixed(4)}m])`
  );
}

function validateManifestStructure(manifest) {
  assert.ok(manifest && typeof manifest === 'object' && !Array.isArray(manifest), 'manifest must be a JSON object');
  assert.equal(manifest.version, 1, `manifest.version must be 1, got ${JSON.stringify(manifest.version)}`);
  assert.ok(
    manifest.coordinateSystem && typeof manifest.coordinateSystem === 'object',
    'manifest.coordinateSystem must be an object'
  );
  assert.equal(
    manifest.coordinateSystem.upAxis,
    'Y',
    `manifest.coordinateSystem.upAxis must be "Y", got ${JSON.stringify(manifest.coordinateSystem.upAxis)}`
  );
  assert.equal(
    manifest.coordinateSystem.units,
    'meters',
    `manifest.coordinateSystem.units must be "meters", got ${JSON.stringify(manifest.coordinateSystem.units)}`
  );
  assert.ok(
    Array.isArray(manifest.assets) && manifest.assets.length > 0,
    'manifest.assets must be a non-empty array'
  );

  const seenIds = new Set();
  for (let i = 0; i < manifest.assets.length; i += 1) {
    const entry = manifest.assets[i];
    const ctx = `manifest.assets[${i}]`;
    assert.ok(entry && typeof entry === 'object' && !Array.isArray(entry), `${ctx} must be an object`);
    assert.ok(isNonEmptyString(entry.id), `${ctx}.id must be a non-empty string`);
    assert.ok(!seenIds.has(entry.id), `Duplicate asset id "${entry.id}" in manifest.assets`);
    seenIds.add(entry.id);

    const entryCtx = `${ctx} (${entry.id})`;
    assert.ok(isNonEmptyString(entry.name), `${entryCtx}.name must be a non-empty string`);
    assert.ok(
      ALLOWED_CATEGORIES.has(entry.category),
      `${entryCtx}.category must be "drone" or "environment", got ${JSON.stringify(entry.category)}`
    );
    resolveModelPath(entry.path);
    assert.ok(
      isPositiveFiniteNumber(entry.triangleBudget),
      `${entryCtx}.triangleBudget must be a finite number > 0, got ${JSON.stringify(entry.triangleBudget)}`
    );
    assert.equal(
      entry.upAxis,
      'Y',
      `${entryCtx}.upAxis must be "Y", got ${JSON.stringify(entry.upAxis)}`
    );
    assert.ok(isNonEmptyString(entry.license), `${entryCtx}.license must be a non-empty string`);
    assert.ok(isNonEmptyString(entry.fallback), `${entryCtx}.fallback must be a non-empty string`);

    const hasWingspan = entry.targetWingspanMeters !== undefined;
    const hasHeight = entry.targetHeightMeters !== undefined;
    assert.ok(
      hasWingspan || hasHeight,
      `${entryCtx} must specify targetWingspanMeters > 0 or targetHeightMeters > 0`
    );
    if (hasWingspan) {
      assert.ok(
        isPositiveFiniteNumber(entry.targetWingspanMeters),
        `${entryCtx}.targetWingspanMeters must be a finite number > 0, got ${JSON.stringify(entry.targetWingspanMeters)}`
      );
    }
    if (hasHeight) {
      assert.ok(
        isPositiveFiniteNumber(entry.targetHeightMeters),
        `${entryCtx}.targetHeightMeters must be a finite number > 0, got ${JSON.stringify(entry.targetHeightMeters)}`
      );
    }
  }
}

function validateGlbBinary(filePath, entry) {
  const assetId = entry.id;
  assert.ok(fs.existsSync(filePath), `${assetId}: GLB file does not exist at ${filePath}`);

  const buffer = fs.readFileSync(filePath);
  assert.ok(buffer.byteLength > 0, `${assetId}: GLB file is empty (${filePath})`);
  assert.ok(
    buffer.byteLength < MAX_GLB_BYTES,
    `${assetId}: GLB file size ${buffer.byteLength} bytes exceeds ${MAX_GLB_BYTES} byte budget`
  );
  assert.ok(
    buffer.byteLength >= 12,
    `${assetId}: GLB file is too short (${buffer.byteLength} bytes) for 12-byte header`
  );

  // 12-byte GLB header
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const declaredLength = buffer.readUInt32LE(8);
  assert.equal(
    magic,
    GLB_MAGIC,
    `${assetId}: invalid GLB magic ${formatHex(magic)}, expected ${formatHex(GLB_MAGIC)} ("glTF")`
  );
  assert.equal(version, GLB_VERSION, `${assetId}: invalid GLB version ${version}, expected ${GLB_VERSION}`);
  assert.equal(
    declaredLength,
    buffer.byteLength,
    `${assetId}: GLB header total length (${declaredLength}) does not match file byte length (${buffer.byteLength})`
  );

  // Chunk 0: JSON
  const jsonHeaderOffset = 12;
  assert.ok(
    jsonHeaderOffset + 8 <= buffer.byteLength,
    `${assetId}: GLB truncated before Chunk 0 (JSON) header`
  );
  const jsonChunkLength = buffer.readUInt32LE(jsonHeaderOffset);
  const jsonChunkType = buffer.readUInt32LE(jsonHeaderOffset + 4);
  assert.equal(
    jsonChunkType,
    CHUNK_TYPE_JSON,
    `${assetId}: Chunk 0 type ${formatHex(jsonChunkType)}, expected ${formatHex(CHUNK_TYPE_JSON)} ("JSON")`
  );
  assert.ok(jsonChunkLength > 0, `${assetId}: Chunk 0 (JSON) length must be > 0`);
  assert.equal(
    jsonChunkLength % 4,
    0,
    `${assetId}: Chunk 0 (JSON) length (${jsonChunkLength}) is not 4-byte aligned`
  );
  const jsonDataStart = jsonHeaderOffset + 8;
  const jsonDataEnd = jsonDataStart + jsonChunkLength;
  assert.ok(
    jsonDataEnd <= buffer.byteLength,
    `${assetId}: Chunk 0 (JSON) extends past end of file (${jsonDataEnd} > ${buffer.byteLength})`
  );

  const jsonBytes = buffer.subarray(jsonDataStart, jsonDataEnd);
  let trimmedEnd = jsonBytes.byteLength;
  while (trimmedEnd > 0 && jsonBytes[trimmedEnd - 1] === 0x20) {
    trimmedEnd -= 1;
  }
  const jsonText = jsonBytes.subarray(0, trimmedEnd).toString('utf8');
  let gltf;
  try {
    gltf = JSON.parse(jsonText);
  } catch (err) {
    assert.fail(`${assetId}: Chunk 0 contains invalid JSON: ${err.message}`);
  }

  assert.equal(
    gltf?.asset?.version,
    '2.0',
    `${assetId}: glTF asset.version must be "2.0", got ${JSON.stringify(gltf?.asset?.version)}`
  );
  for (const requiredArray of ['meshes', 'materials', 'accessors', 'bufferViews', 'buffers']) {
    assert.ok(
      Array.isArray(gltf[requiredArray]) && gltf[requiredArray].length > 0,
      `${assetId}: glTF "${requiredArray}" must be a non-empty array`
    );
  }

  for (let i = 0; i < gltf.materials.length; i += 1) {
    const mat = gltf.materials[i];
    if (mat && mat.alphaMode !== undefined) {
      assert.ok(
        ALLOWED_ALPHA_MODES.has(mat.alphaMode),
        `${assetId}: materials[${i}].alphaMode must be OPAQUE, MASK, or BLEND, got ${JSON.stringify(mat.alphaMode)}`
      );
    }
  }

  // Chunk 1: BIN\0
  const binHeaderOffset = jsonDataEnd;
  assert.ok(
    binHeaderOffset + 8 <= buffer.byteLength,
    `${assetId}: GLB truncated before Chunk 1 (BIN\\0) header`
  );
  const binChunkLength = buffer.readUInt32LE(binHeaderOffset);
  const binChunkType = buffer.readUInt32LE(binHeaderOffset + 4);
  assert.equal(
    binChunkType,
    CHUNK_TYPE_BIN,
    `${assetId}: Chunk 1 type ${formatHex(binChunkType)}, expected ${formatHex(CHUNK_TYPE_BIN)} ("BIN\\0")`
  );
  assert.equal(
    binChunkLength % 4,
    0,
    `${assetId}: Chunk 1 (BIN\\0) length (${binChunkLength}) is not 4-byte aligned`
  );
  const binDataStart = binHeaderOffset + 8;
  const binDataEnd = binDataStart + binChunkLength;
  assert.ok(
    binDataEnd <= buffer.byteLength,
    `${assetId}: Chunk 1 (BIN\\0) extends past end of file (${binDataEnd} > ${buffer.byteLength})`
  );

  // Verify any optional trailing chunks remain well-formed and 4-byte aligned
  let cursor = binDataEnd;
  while (cursor < buffer.byteLength) {
    assert.ok(
      cursor + 8 <= buffer.byteLength,
      `${assetId}: truncated trailing GLB chunk header at offset ${cursor}`
    );
    const extraLength = buffer.readUInt32LE(cursor);
    assert.equal(
      extraLength % 4,
      0,
      `${assetId}: trailing GLB chunk at offset ${cursor} has unaligned length ${extraLength}`
    );
    cursor += 8 + extraLength;
    assert.ok(
      cursor <= buffer.byteLength,
      `${assetId}: trailing GLB chunk extends past end of file (${cursor} > ${buffer.byteLength})`
    );
  }

  const buffer0ByteLength = gltf.buffers[0]?.byteLength;
  assert.ok(
    isPositiveFiniteNumber(buffer0ByteLength) && Number.isInteger(buffer0ByteLength),
    `${assetId}: buffers[0].byteLength must be a positive integer, got ${JSON.stringify(buffer0ByteLength)}`
  );
  assert.ok(
    binChunkLength >= buffer0ByteLength,
    `${assetId}: Chunk 1 length (${binChunkLength}) is smaller than buffers[0].byteLength (${buffer0ByteLength})`
  );

  // Validate bufferViews fit within Chunk 1
  for (let i = 0; i < gltf.bufferViews.length; i += 1) {
    const view = gltf.bufferViews[i];
    assert.ok(view && typeof view === 'object', `${assetId}: bufferViews[${i}] must be an object`);
    assert.ok(
      Number.isInteger(view.buffer) && view.buffer >= 0 && view.buffer < gltf.buffers.length,
      `${assetId}: bufferViews[${i}].buffer out of range: ${JSON.stringify(view.buffer)}`
    );
    const byteOffset = view.byteOffset ?? 0;
    assert.ok(
      Number.isInteger(byteOffset) && byteOffset >= 0,
      `${assetId}: bufferViews[${i}].byteOffset must be a non-negative integer`
    );
    assert.ok(
      Number.isInteger(view.byteLength) && view.byteLength > 0,
      `${assetId}: bufferViews[${i}].byteLength must be a positive integer`
    );
    if (view.buffer === 0) {
      assert.ok(
        byteOffset + view.byteLength <= binChunkLength,
        `${assetId}: bufferViews[${i}] (${byteOffset}+${view.byteLength}) exceeds BIN chunk (${binChunkLength})`
      );
    }
  }

  // Validate mesh primitives, attributes, triangles, and POSITION bounding box
  let totalTriangles = 0;
  let primitiveCount = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let m = 0; m < gltf.meshes.length; m += 1) {
    const mesh = gltf.meshes[m];
    assert.ok(
      mesh && Array.isArray(mesh.primitives) && mesh.primitives.length > 0,
      `${assetId}: meshes[${m}] must have a non-empty primitives array`
    );
    for (let p = 0; p < mesh.primitives.length; p += 1) {
      const prim = mesh.primitives[p];
      const primCtx = `${assetId}: meshes[${m}].primitives[${p}]`;
      primitiveCount += 1;

      assert.ok(prim && prim.attributes && typeof prim.attributes === 'object', `${primCtx} missing attributes`);
      const posIdx = prim.attributes.POSITION;
      const normIdx = prim.attributes.NORMAL;
      assert.ok(
        Number.isInteger(posIdx) && posIdx >= 0 && posIdx < gltf.accessors.length,
        `${primCtx} missing or invalid POSITION accessor index (${JSON.stringify(posIdx)})`
      );
      assert.ok(
        Number.isInteger(normIdx) && normIdx >= 0 && normIdx < gltf.accessors.length,
        `${primCtx} missing or invalid NORMAL accessor index (${JSON.stringify(normIdx)})`
      );

      const posAccessor = gltf.accessors[posIdx];
      const normAccessor = gltf.accessors[normIdx];
      assert.equal(posAccessor.type, 'VEC3', `${primCtx} POSITION accessor must be VEC3`);
      assert.equal(normAccessor.type, 'VEC3', `${primCtx} NORMAL accessor must be VEC3`);
      assert.ok(
        Number.isInteger(posAccessor.count) && posAccessor.count > 0,
        `${primCtx} POSITION accessor count must be a positive integer`
      );
      assert.ok(
        Number.isInteger(normAccessor.count) && normAccessor.count > 0,
        `${primCtx} NORMAL accessor count must be a positive integer`
      );

      assert.ok(
        Array.isArray(posAccessor.min) && posAccessor.min.length === 3 &&
          Array.isArray(posAccessor.max) && posAccessor.max.length === 3,
        `${primCtx} POSITION accessor must include 3-element min and max arrays`
      );
      for (let axis = 0; axis < 3; axis += 1) {
        const lo = posAccessor.min[axis];
        const hi = posAccessor.max[axis];
        assert.ok(
          typeof lo === 'number' && Number.isFinite(lo) &&
            typeof hi === 'number' && Number.isFinite(hi),
          `${primCtx} POSITION min/max must contain finite numbers on axis ${axis}`
        );
        assert.ok(lo <= hi, `${primCtx} POSITION min[${axis}] (${lo}) > max[${axis}] (${hi})`);
      }

      minX = Math.min(minX, posAccessor.min[0]);
      minY = Math.min(minY, posAccessor.min[1]);
      minZ = Math.min(minZ, posAccessor.min[2]);
      maxX = Math.max(maxX, posAccessor.max[0]);
      maxY = Math.max(maxY, posAccessor.max[1]);
      maxZ = Math.max(maxZ, posAccessor.max[2]);

      const mode = prim.mode === undefined ? MODE_TRIANGLES : prim.mode;
      let elementCount;
      if (prim.indices !== undefined) {
        assert.ok(
          Number.isInteger(prim.indices) && prim.indices >= 0 && prim.indices < gltf.accessors.length,
          `${primCtx} invalid indices accessor index (${JSON.stringify(prim.indices)})`
        );
        const idxAccessor = gltf.accessors[prim.indices];
        assert.equal(idxAccessor.type, 'SCALAR', `${primCtx} indices accessor must be SCALAR`);
        assert.ok(
          Number.isInteger(idxAccessor.count) && idxAccessor.count > 0,
          `${primCtx} indices accessor count must be a positive integer`
        );
        elementCount = idxAccessor.count;
      } else {
        elementCount = posAccessor.count;
      }

      if (mode === MODE_TRIANGLES) {
        assert.equal(
          elementCount % 3,
          0,
          `${primCtx} TRIANGLES count (${elementCount}) must be divisible by 3`
        );
        totalTriangles += elementCount / 3;
      } else if (mode === MODE_TRIANGLE_STRIP || mode === MODE_TRIANGLE_FAN) {
        assert.ok(elementCount >= 3, `${primCtx} strip/fan count (${elementCount}) must be >= 3`);
        totalTriangles += elementCount - 2;
      } else {
        assert.fail(`${primCtx} uses unsupported non-triangle primitive mode ${mode}`);
      }
    }
  }

  assert.ok(primitiveCount > 0, `${assetId}: GLB contains no mesh primitives`);
  assert.ok(
    totalTriangles > 0 && Number.isInteger(totalTriangles),
    `${assetId}: computed triangle count must be a positive integer, got ${totalTriangles}`
  );
  assert.ok(
    totalTriangles <= entry.triangleBudget,
    `${assetId}: triangle count ${totalTriangles} exceeds budget ${entry.triangleBudget}`
  );

  let spanX = maxX - minX;
  let spanY = maxY - minY;
  let spanZ = maxZ - minZ;

  // Apply glTF node translation/scale transforms when computing world-space bounds
  // (e.g., spinning Rotor_* child nodes translated to motor shafts).
  if (Array.isArray(gltf.nodes) && gltf.nodes.length > 0) {
    const parentOf = new Map();
    for (let ni = 0; ni < gltf.nodes.length; ni++) {
      const node = gltf.nodes[ni];
      if (Array.isArray(node.children)) {
        for (const ci of node.children) parentOf.set(ci, ni);
      }
    }
    const worldOffset = (ni) => {
      let tx = 0, ty = 0, tz = 0;
      let cur = ni;
      while (cur !== undefined) {
        const n = gltf.nodes[cur];
        if (n && Array.isArray(n.translation) && n.translation.length === 3) {
          tx += n.translation[0];
          ty += n.translation[1];
          tz += n.translation[2];
        }
        cur = parentOf.get(cur);
      }
      return [tx, ty, tz];
    };
    let wMinX = Infinity, wMinY = Infinity, wMinZ = Infinity;
    let wMaxX = -Infinity, wMaxY = -Infinity, wMaxZ = -Infinity;
    for (let ni = 0; ni < gltf.nodes.length; ni++) {
      const node = gltf.nodes[ni];
      if (node.mesh === undefined) continue;
      const mesh = gltf.meshes[node.mesh];
      if (!mesh || !Array.isArray(mesh.primitives)) continue;
      const [ox, oy, oz] = worldOffset(ni);
      for (const prim of mesh.primitives) {
        const acc = gltf.accessors[prim.attributes.POSITION];
        if (!acc || !Array.isArray(acc.min) || !Array.isArray(acc.max)) continue;
        wMinX = Math.min(wMinX, acc.min[0] + ox);
        wMinY = Math.min(wMinY, acc.min[1] + oy);
        wMinZ = Math.min(wMinZ, acc.min[2] + oz);
        wMaxX = Math.max(wMaxX, acc.max[0] + ox);
        wMaxY = Math.max(wMaxY, acc.max[1] + oy);
        wMaxZ = Math.max(wMaxZ, acc.max[2] + oz);
      }
    }
    if (Number.isFinite(wMinX) && Number.isFinite(wMaxX)) {
      minX = wMinX; minY = wMinY; minZ = wMinZ;
      maxX = wMaxX; maxY = wMaxY; maxZ = wMaxZ;
      spanX = maxX - minX;
      spanY = maxY - minY;
      spanZ = maxZ - minZ;
    }
  }
  for (const [name, value] of [
    ['minX', minX], ['minY', minY], ['minZ', minZ],
    ['maxX', maxX], ['maxY', maxY], ['maxZ', maxZ],
    ['spanX', spanX], ['spanY', spanY], ['spanZ', spanZ],
  ]) {
    assert.ok(Number.isFinite(value), `${assetId}: bounding box ${name} is not finite (${value})`);
  }
  assert.ok(
    spanX > 0 && spanY > 0 && spanZ > 0,
    `${assetId}: degenerate bounding box spans (X=${spanX}, Y=${spanY}, Z=${spanZ})`
  );

  if (entry.targetWingspanMeters !== undefined) {
    const wingspan = Math.max(spanX, spanZ);
    assertWithinTolerance(
      wingspan,
      entry.targetWingspanMeters,
      `wingspan max(X=${spanX.toFixed(4)}, Z=${spanZ.toFixed(4)})`,
      assetId
    );
  }
  if (entry.targetHeightMeters !== undefined) {
    assertWithinTolerance(spanY, entry.targetHeightMeters, 'height (Y span)', assetId);
  }

  return {
    byteLength: buffer.byteLength,
    triangles: totalTriangles,
    spanX,
    spanY,
    spanZ,
  };
}

function makeSyntheticValidManifest() {
  return {
    version: 1,
    coordinateSystem: {
      upAxis: 'Y',
      units: 'meters',
    },
    assets: [
      {
        id: 'quad-drone',
        name: 'Quadrotor Drone',
        category: 'drone',
        path: '/assets/models/quad-drone.glb',
        triangleBudget: 2000,
        targetWingspanMeters: 1.2,
        upAxis: 'Y',
        license: 'CC0-1.0',
        fallback: 'procedural-drone',
      },
      {
        id: 'landing-pad',
        name: 'Landing Pad',
        category: 'environment',
        path: '/assets/models/landing-pad.glb',
        triangleBudget: 1000,
        targetHeightMeters: 0.5,
        upAxis: 'Y',
        license: 'CC0-1.0',
        fallback: 'procedural-pad',
      },
    ],
  };
}

test('manifest.json exists and satisfies full-world 40-asset schema', () => {
  const manifest = readJsonFile(MANIFEST_PATH);
  validateManifestStructure(manifest);
  assert.equal(
    manifest.assets.length,
    EXPECTED_ASSET_IDS.length,
    `Expected ${EXPECTED_ASSET_IDS.length} manifest assets, got ${manifest.assets.length}`
  );
  const actualIds = manifest.assets.map((entry) => entry.id);
  const uniqueIds = new Set(actualIds);
  assert.equal(uniqueIds.size, actualIds.length, 'manifest.json must not contain duplicate asset IDs');
  for (const expectedId of EXPECTED_ASSET_IDS) {
    assert.ok(uniqueIds.has(expectedId), `manifest.json is missing required asset "${expectedId}"`);
  }
  const diskGlbs = fs.readdirSync(MODELS_DIR).filter((name) => name.endsWith('.glb')).sort();
  assert.equal(
    diskGlbs.length,
    EXPECTED_ASSET_IDS.length,
    `Expected ${EXPECTED_ASSET_IDS.length} .glb files in ${MODELS_DIR}, found ${diskGlbs.length}: ${diskGlbs.join(', ')}`
  );
});

test('every GLB asset referenced by manifest.json is valid and within budget', async (t) => {
  const manifest = readJsonFile(MANIFEST_PATH);
  validateManifestStructure(manifest);

  for (const entry of manifest.assets) {
    await t.test(`${entry.id} (${entry.path})`, () => {
      const filePath = resolveModelPath(entry.path);
      const stats = validateGlbBinary(filePath, entry);
      t.diagnostic(
        `${stats.byteLength} bytes, ${stats.triangles}/${entry.triangleBudget} tris, ` +
          `bbox=[${stats.spanX.toFixed(3)}, ${stats.spanY.toFixed(3)}, ${stats.spanZ.toFixed(3)}]m`
      );
    });
  }
});

test('asset provenance docs and blender scripts exist and cover every manifest asset', () => {
  const manifest = readJsonFile(MANIFEST_PATH);
  validateManifestStructure(manifest);

  assert.ok(fs.existsSync(ASSET_LICENSES_PATH), `Missing provenance doc: ${ASSET_LICENSES_PATH}`);
  const licenseDoc = fs.readFileSync(ASSET_LICENSES_PATH, 'utf8');
  assert.ok(licenseDoc.trim().length > 0, `${ASSET_LICENSES_PATH} must not be empty`);

  for (const entry of manifest.assets) {
    assert.ok(
      licenseDoc.includes(entry.id),
      `ASSET_LICENSES.md must document provenance for asset id "${entry.id}"`
    );
  }

  for (const scriptPath of [EXPORT_SCRIPT_PATH, GENERATE_SCRIPT_PATH]) {
    assert.ok(fs.existsSync(scriptPath), `Missing Blender asset script: ${scriptPath}`);
    const content = fs.readFileSync(scriptPath, 'utf8');
    assert.ok(content.trim().length > 0, `Blender asset script must not be empty: ${scriptPath}`);
    for (const entry of manifest.assets) {
      assert.ok(
        content.includes(entry.id),
        `${path.basename(scriptPath)} must reference asset id "${entry.id}"`
      );
    }
  }
});

test('src/scene/AssetPipeline.ts exposes isValidAssetManifest and graceful fallback contract', async (t) => {
  assert.ok(fs.existsSync(ASSET_PIPELINE_PATH), `Missing runtime module: ${ASSET_PIPELINE_PATH}`);
  const source = fs.readFileSync(ASSET_PIPELINE_PATH, 'utf8');
  assert.match(
    source,
    /\bexport\s+(?:function|const)\s+isValidAssetManifest\b/,
    'AssetPipeline.ts must export isValidAssetManifest'
  );

  let mod = null;
  try {
    mod = await import('../src/scene/AssetPipeline.ts');
  } catch (err) {
    const code = err?.code ?? '';
    const message = String(err?.message ?? '');
    const isNodeResolutionOrStripIssue =
      NODE_IMPORT_FALLBACK_CODES.has(code) ||
      message.includes('GLTFLoader') ||
      message.includes('three/examples');
    if (!isNodeResolutionOrStripIssue) {
      throw err;
    }
    t.diagnostic(
      `Direct Node import of AssetPipeline.ts skipped (${code || err.name}): using pure-source contract checks`
    );
  }

  if (mod && typeof mod.isValidAssetManifest === 'function') {
    const guard = mod.isValidAssetManifest;

    // On-disk manifest passes the runtime guard (reported independently)
    await t.test('isValidAssetManifest accepts on-disk manifest.json', () => {
      const diskManifest = readJsonFile(MANIFEST_PATH);
      assert.equal(guard(diskManifest), true, 'isValidAssetManifest must accept on-disk manifest.json');
    });

    // Synthetic valid manifest passes
    await t.test('isValidAssetManifest validates synthetic manifests', () => {
      assert.equal(guard(makeSyntheticValidManifest()), true, 'isValidAssetManifest must accept valid manifest');

      // Rejects non-objects
      for (const bad of [null, undefined, 42, 'manifest', true, []]) {
        assert.equal(guard(bad), false, `isValidAssetManifest must reject ${JSON.stringify(bad)}`);
      }

      // Rejects invalid version or coordinateSystem
      for (const patch of [
        { version: 0 },
        { version: 2 },
        { version: '1' },
        { version: undefined },
        { coordinateSystem: null },
        { coordinateSystem: { upAxis: 'Z', units: 'meters' } },
        { coordinateSystem: { upAxis: 'Y', units: 'feet' } },
        { assets: null },
        { assets: {} },
      ]) {
        const candidate = { ...makeSyntheticValidManifest(), ...patch };
        assert.equal(
          guard(candidate),
          false,
          `isValidAssetManifest must reject patch ${JSON.stringify(patch)}`
        );
      }

      // Rejects invalid asset entries
      const baseAsset = makeSyntheticValidManifest().assets[0];
      for (const assetPatch of [
        { id: '' },
        { category: 'vehicle' },
        { path: '/wrong/path.glb' },
        { triangleBudget: 0 },
        { triangleBudget: -10 },
        { upAxis: 'Z' },
        { license: '' },
        { fallback: '' },
      ]) {
        const candidate = {
          ...makeSyntheticValidManifest(),
          assets: [{ ...baseAsset, ...assetPatch }],
        };
        assert.equal(
          guard(candidate),
          false,
          `isValidAssetManifest must reject asset patch ${JSON.stringify(assetPatch)}`
        );
      }
    });

    // Verify graceful missing-manifest fallback if a manifest loader is exported
    await t.test('manifest loader and fallback helper degrade gracefully', async () => {
      const loaderName = ['loadAssetManifest', 'fetchAssetManifest'].find(
        (name) => typeof mod[name] === 'function'
      );
      if (loaderName) {
        const originalFetch = globalThis.fetch;
        try {
          globalThis.fetch = async () => new Response('Not Found', { status: 404, statusText: 'Not Found' });
          const missingResult = await mod[loaderName]('/assets/models/__missing_manifest__.json');
          assert.ok(
            missingResult === null || (typeof missingResult === 'object' && missingResult !== undefined),
            `${loaderName} should gracefully resolve to null or a fallback object when manifest returns 404`
          );

          globalThis.fetch = async () => {
            throw new TypeError('Network unavailable');
          };
          const networkErrorResult = await mod[loaderName]('/assets/models/__missing_manifest__.json');
          assert.ok(
            networkErrorResult === null || (typeof networkErrorResult === 'object' && networkErrorResult !== undefined),
            `${loaderName} should gracefully resolve to null or a fallback object when fetch rejects`
          );
        } finally {
          globalThis.fetch = originalFetch;
        }
      } else {
        // Confirm source implements graceful missing-manifest / error handling
        assert.match(source, /catch\b|\.catch\s*\(/, 'AssetPipeline.ts must handle fetch/load errors gracefully');
        assert.match(source, /fallback/i, 'AssetPipeline.ts must expose or reference fallback behavior');
      }

      // Verify fallback helper contract returns the procedural fallback cleanly when uncached
      if (typeof mod.cloneAssetOrFallback === 'function') {
        if (typeof mod.disposeAssetPipeline === 'function') {
          mod.disposeAssetPipeline();
        }
        let fallbackCalls = 0;
        const sentinelFallback = { userData: {} };
        const resolved = mod.cloneAssetOrFallback('__uncached_asset__', () => {
          fallbackCalls += 1;
          return sentinelFallback;
        });
        assert.equal(fallbackCalls, 1, 'cloneAssetOrFallback must invoke fallbackFactory for uncached assets');
        assert.equal(resolved, sentinelFallback, 'cloneAssetOrFallback must return the fallback object');
        assert.equal(
          resolved.userData.assetSource,
          'procedural',
          'cloneAssetOrFallback must tag fallback output with assetSource="procedural"'
        );
        if (typeof mod.disposeAssetPipeline === 'function') {
          mod.disposeAssetPipeline();
        }
      }
    });
  } else {
    // Pure-source contract verification when Node cannot resolve browser/Three.js loader imports
    assert.match(source, /\bversion\b/, 'isValidAssetManifest must check version');
    assert.match(source, /\bcoordinateSystem\b/, 'isValidAssetManifest must check coordinateSystem');
    assert.match(source, /\bupAxis\b/, 'isValidAssetManifest must check upAxis');
    assert.match(source, /\bunits\b/, 'isValidAssetManifest must check units');
    assert.match(source, /\bassets\b/, 'isValidAssetManifest must check assets array');
    assert.match(
      source,
      /\bexport\s+(?:async\s+)?(?:function|const)\s+(?:load|create|get|resolve)\w*(?:Asset|Model|Manifest|Fallback)\w*\b/,
      'AssetPipeline.ts must export asset/manifest loader or fallback helper functions'
    );
    assert.match(
      source,
      /catch\b|\.catch\s*\(/,
      'AssetPipeline.ts must catch missing manifest / GLB load failures gracefully'
    );
    assert.match(
      source,
      /!response\.ok|!res\.ok|status\s*===?\s*404|status\s*>=\s*400|\.ok\b/,
      'AssetPipeline.ts must guard against non-OK HTTP responses when fetching manifest'
    );
    assert.match(source, /fallback/i, 'AssetPipeline.ts must reference procedural fallback behavior');
  }
});
