import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createInstancedDroneLayer,
  HERO_GLB_DRONE_LIMIT,
  resolveDroneRenderMode,
} from '../src/scene/InstancedDroneLayer.ts';

function makeDrones(count, options = {}) {
  const drones = [];
  for (let i = 0; i < count; i++) {
    const id = i + 1;
    drones.push({
      id,
      position: {
        x: (i % 25) * 12,
        y: 25 + (i % 3) * 4,
        z: Math.floor(i / 25) * 12,
      },
      heading: (i * 0.25) % (Math.PI * 2),
      pitch: 0.05,
      roll: -0.04,
      isFaulted: options.faultId === id,
    });
  }
  return drones;
}

function getInstancedChild(layer, name) {
  const child = layer.group.getObjectByName(name);
  assert.ok(child instanceof THREE.InstancedMesh, `Expected InstancedMesh named ${name}`);
  return child;
}

test('resolveDroneRenderMode selects INSTANCED, HERO_GLB, and HYBRID correctly', () => {
  assert.equal(HERO_GLB_DRONE_LIMIT, 32);

  // ECO always forces INSTANCED
  assert.equal(resolveDroneRenderMode(0, true, 'ECO'), 'INSTANCED');
  assert.equal(resolveDroneRenderMode(12, true, 'ECO'), 'INSTANCED');
  assert.equal(resolveDroneRenderMode(250, true, 'ECO'), 'INSTANCED');
  assert.equal(resolveDroneRenderMode(1000, false, 'ECO'), 'INSTANCED');

  // Procedural / no GLB always forces INSTANCED
  assert.equal(resolveDroneRenderMode(12, false, 'BALANCED'), 'INSTANCED');
  assert.equal(resolveDroneRenderMode(32, false, 'HIGH'), 'INSTANCED');
  assert.equal(resolveDroneRenderMode(500, false, 'HIGH'), 'INSTANCED');

  // GLB enabled at or below 32 drones -> HERO_GLB
  assert.equal(resolveDroneRenderMode(0, true, 'BALANCED'), 'HERO_GLB');
  assert.equal(resolveDroneRenderMode(12, true, 'BALANCED'), 'HERO_GLB');
  assert.equal(resolveDroneRenderMode(32, true, 'BALANCED'), 'HERO_GLB');
  assert.equal(resolveDroneRenderMode(32, true, 'HIGH'), 'HERO_GLB');

  // GLB enabled above 32 drones -> HYBRID
  assert.equal(resolveDroneRenderMode(33, true, 'BALANCED'), 'HYBRID');
  assert.equal(resolveDroneRenderMode(250, true, 'BALANCED'), 'HYBRID');
  assert.equal(resolveDroneRenderMode(1000, true, 'HIGH'), 'HYBRID');
});

test('createInstancedDroneLayer uses 6 draw calls and scales capacity dynamically', () => {
  const layer = createInstancedDroneLayer(16);
  try {
    assert.deepEqual(layer.getStats(), {
      drawCalls: 6,
      instanceCount: 0,
      capacity: 16,
    });
    assert.equal(layer.group.children.length, 6);

    // 12 drones fits initial capacity
    layer.update(makeDrones(12), 1, 2, 0.016);
    assert.deepEqual(layer.getStats(), {
      drawCalls: 6,
      instanceCount: 12,
      capacity: 16,
    });

    // 100 drones grows capacity to power of two (128)
    layer.update(makeDrones(100), 1, 5, 0.016);
    assert.deepEqual(layer.getStats(), {
      drawCalls: 6,
      instanceCount: 100,
      capacity: 128,
    });

    // 500 drones grows capacity to power of two (512)
    layer.update(makeDrones(500), 1, 10, 0.016);
    assert.deepEqual(layer.getStats(), {
      drawCalls: 6,
      instanceCount: 500,
      capacity: 512,
    });

    // Shrinking back to 0 resets instanceCount without dropping capacity
    layer.update([], 1, null, 0.016);
    assert.deepEqual(layer.getStats(), {
      drawCalls: 6,
      instanceCount: 0,
      capacity: 512,
    });
  } finally {
    layer.dispose();
  }
});

test('hiddenIds zeroes instance matrices and updates chassis colors by role/fault', () => {
  const layer = createInstancedDroneLayer(16);
  try {
    const drones = makeDrones(10, { faultId: 3 });
    const hidden = new Set([1, 4]);
    layer.update(drones, 1, 2, 0.016, hidden);

    const chassis = getInstancedChild(layer, 'instanced_drones_chassis');
    const halo = getInstancedChild(layer, 'instanced_drones_leader_halo');
    const bracket = getInstancedChild(layer, 'instanced_drones_select_bracket');

    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    // Hidden drone (index 0, id 1) has zeroed 3x3 rotation/scale entries
    chassis.getMatrixAt(0, mat);
    assert.equal(mat.elements[0], 0);
    assert.equal(mat.elements[5], 0);
    assert.equal(mat.elements[10], 0);

    // Selected drone (index 1, id 2) is visible and has visible select bracket
    chassis.getMatrixAt(1, mat);
    mat.decompose(pos, quat, scale);
    assert.ok(scale.x > 0);
    bracket.getMatrixAt(1, mat);
    mat.decompose(pos, quat, scale);
    assert.ok(scale.x > 0);

    // Non-leader drone (index 1, id 2) has zeroed halo matrix
    halo.getMatrixAt(1, mat);
    assert.equal(mat.elements[0], 0);
    assert.equal(mat.elements[5], 0);
    assert.equal(mat.elements[10], 0);

    // Colors: id 2 = scout (#45b9f4), id 3 = faulted (#f06b72), id 5 = heavy (#f5b84b)
    const color = new THREE.Color();
    const expectedScout = new THREE.Color('#45b9f4');
    const expectedFault = new THREE.Color('#f06b72');
    const expectedHeavy = new THREE.Color('#f5b84b');

    chassis.getColorAt(1, color);
    assert.ok(Math.abs(color.r - expectedScout.r) < 1e-4);
    assert.ok(Math.abs(color.g - expectedScout.g) < 1e-4);
    assert.ok(Math.abs(color.b - expectedScout.b) < 1e-4);

    chassis.getColorAt(2, color);
    assert.ok(Math.abs(color.r - expectedFault.r) < 1e-4);
    assert.ok(Math.abs(color.g - expectedFault.g) < 1e-4);
    assert.ok(Math.abs(color.b - expectedFault.b) < 1e-4);

    chassis.getColorAt(4, color);
    assert.ok(Math.abs(color.r - expectedHeavy.r) < 1e-4);
    assert.ok(Math.abs(color.g - expectedHeavy.g) < 1e-4);
    assert.ok(Math.abs(color.b - expectedHeavy.b) < 1e-4);
  } finally {
    layer.dispose();
  }
});

test('pickDroneId raycasts visible drones and skips hidden or invisible layers', () => {
  const layer = createInstancedDroneLayer(8);
  try {
    const drones = [
      { id: 101, position: { x: 0, y: 20, z: 0 }, heading: 0, pitch: 0, roll: 0, isFaulted: false },
      { id: 202, position: { x: 40, y: 20, z: 0 }, heading: 0, pitch: 0, roll: 0, isFaulted: false },
    ];
    layer.update(drones, 101, null, 0.016, new Set([202]));
    layer.group.updateMatrixWorld(true);

    // Ray aiming directly down at drone 101
    const ray = new THREE.Raycaster(
      new THREE.Vector3(0, 40, 0),
      new THREE.Vector3(0, -1, 0),
    );
    assert.equal(layer.pickDroneId(ray), 101);

    // Ray aiming directly down at hidden drone 202 -> null
    const rayHidden = new THREE.Raycaster(
      new THREE.Vector3(40, 40, 0),
      new THREE.Vector3(0, -1, 0),
    );
    assert.equal(layer.pickDroneId(rayHidden), null);

    // When layer group is hidden -> null
    layer.group.visible = false;
    assert.equal(layer.pickDroneId(ray), null);
  } finally {
    layer.dispose();
  }
});

test('dispose is idempotent and clears instance count', () => {
  const layer = createInstancedDroneLayer(8);
  layer.update(makeDrones(4), 1, null, 0.016);
  layer.dispose();
  assert.equal(layer.getStats().instanceCount, 0);
  // Second dispose and post-dispose update must be safe no-ops
  layer.dispose();
  layer.update(makeDrones(4), 1, null, 0.016);
  assert.equal(layer.getStats().instanceCount, 0);
});
