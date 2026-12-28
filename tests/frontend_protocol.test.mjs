import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL_VERSION,
  DEFAULT_WS_URL,
  DEFAULT_HEALTH_URL,
  isValidBridgeSnapshot,
  isValidCommandResult,
} from '../src/types/protocol.ts';

function makeValidSnapshot(overrides = {}) {
  return {
    version: PROTOCOL_VERSION,
    type: 'snapshot',
    simulationTick: 42,
    simulationTimeSeconds: 2.1,
    status: 'running',
    scenarioId: 'GRID-07',
    drones: [
      {
        id: 1,
        role: 'LEADER',
        leaderId: 1,
        position: [0, 0, 25],
        velocity: [1, 0, 0],
        acceleration: [0, 0, 0],
        orientation: [0, 0, 0],
        battery: 98.5,
        state: 'PATROLLING',
        isAlive: true,
        faults: {
          motorFailed: false,
          gpsFailed: false,
          sensorsFailed: false,
          batteryDegradeRate: 1.0,
        },
      },
    ],
    metrics: {
      activeDrones: 1,
      collisions: 0,
      messages: 120,
      packetLoss: 0,
      leaderChanges: 0,
      averageBattery: 98.5,
      coveragePercentage: 12.3,
      averageTickDurationMs: 1.1,
      averageRecoveryTimeMs: 0,
      tickCount: 42,
    },
    events: [
      {
        id: 'evt-1',
        tick: 42,
        timestamp: '2026-12-28T17:00:00Z',
        severity: 'INFO',
        subsystem: 'SIM-CORE',
        nodeId: 'HOST',
        message: 'Tick complete',
      },
    ],
    faults: [],
    ...overrides,
  };
}

function makeValidCommandResult(overrides = {}) {
  return {
    version: PROTOCOL_VERSION,
    type: 'command_result',
    requestId: 'req-001',
    command: 'pause',
    status: 'accepted',
    error: null,
    ...overrides,
  };
}

test('exports expected protocol v1 defaults', () => {
  assert.equal(PROTOCOL_VERSION, 1);
  assert.equal(DEFAULT_WS_URL, 'ws://localhost:9002/ws');
  assert.equal(DEFAULT_HEALTH_URL, 'http://localhost:9002/health');
});

test('isValidBridgeSnapshot accepts valid populated and empty snapshots', () => {
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot()), true);
  assert.equal(
    isValidBridgeSnapshot(makeValidSnapshot({ drones: [], events: [], faults: [] })),
    true
  );
});

test('isValidBridgeSnapshot rejects non-object inputs', () => {
  for (const bad of [null, undefined, 123, 'snapshot', true, []]) {
    assert.equal(isValidBridgeSnapshot(bad), false);
  }
});

test('isValidBridgeSnapshot rejects invalid version or message type', () => {
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ version: 0 })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ version: 2 })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ version: '1' })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ version: undefined })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ type: 'command_result' })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ type: 'heartbeat' })), false);
  assert.equal(isValidBridgeSnapshot(makeValidSnapshot({ type: undefined })), false);
});

test('isValidBridgeSnapshot rejects missing or wrong-typed required fields', () => {
  const invalidCases = [
    { simulationTick: '42' },
    { simulationTick: undefined },
    { simulationTimeSeconds: '2.1' },
    { simulationTimeSeconds: undefined },
    { status: 1 },
    { status: undefined },
    { drones: null },
    { drones: {} },
    { metrics: null },
    { metrics: undefined },
    { metrics: 'metrics' },
    { events: null },
    { events: {} },
    { faults: null },
    { faults: 'none' },
  ];
  for (const patch of invalidCases) {
    assert.equal(
      isValidBridgeSnapshot(makeValidSnapshot(patch)),
      false,
      `Expected rejection for patch ${JSON.stringify(patch)}`
    );
  }
});

test('isValidCommandResult accepts valid accepted and rejected payloads', () => {
  assert.equal(isValidCommandResult(makeValidCommandResult()), true);
  assert.equal(
    isValidCommandResult(
      makeValidCommandResult({
        status: 'rejected',
        error: { code: 'UNKNOWN_COMMAND', message: 'Command not allowed' },
      })
    ),
    true
  );
});

test('isValidCommandResult rejects non-objects, bad versions, bad types, and missing fields', () => {
  for (const bad of [null, undefined, 42, 'ok', false, []]) {
    assert.equal(isValidCommandResult(bad), false);
  }

  const invalidCases = [
    { version: 2 },
    { version: '1' },
    { version: undefined },
    { type: 'snapshot' },
    { type: 'ack' },
    { type: undefined },
    { requestId: 123 },
    { requestId: undefined },
    { command: null },
    { command: undefined },
    { status: 'pending' },
    { status: 'ok' },
    { status: '' },
    { status: undefined },
  ];
  for (const patch of invalidCases) {
    assert.equal(
      isValidCommandResult(makeValidCommandResult(patch)),
      false,
      `Expected rejection for patch ${JSON.stringify(patch)}`
    );
  }
});

test('isValidBridgeSnapshot accepts valid optional weather and sensorConfig fields', () => {
  const snapshot = makeValidSnapshot({
    weather: {
      condition: 'rainy',
      wind: [3.5, -1.2, 0.0],
      visibilityMeters: 420,
      dragMultiplier: 1.35,
      batteryMultiplier: 1.2,
      isNight: true,
    },
    sensorConfig: {
      gpsNoise: 2.5,
      imuNoise: 0.4,
      compassNoise: 0.1,
      barometerNoise: 0.8,
      lidarRange: 120,
      cameraRange: 250,
    },
    networkFault: {
      latencyMs: 80,
      packetLossPercent: 12,
      duplicateRatePercent: 5,
      blackout: false,
    },
  });
  assert.equal(isValidBridgeSnapshot(snapshot), true);
});

test('isValidBridgeSnapshot rejects malformed optional weather fields', () => {
  const validWeather = {
    condition: 'clear',
    wind: [0, 0, 0],
    visibilityMeters: 1000,
    dragMultiplier: 1.0,
    batteryMultiplier: 1.0,
    isNight: false,
  };
  const badWeathers = [
    null,
    'rainy',
    { ...validWeather, condition: 'snowy' },
    { ...validWeather, wind: [0, 0] },
    { ...validWeather, wind: [0, '1', 0] },
    { ...validWeather, wind: [0, Number.NaN, 0] },
    { ...validWeather, visibilityMeters: '1000' },
    { ...validWeather, dragMultiplier: Number.POSITIVE_INFINITY },
    { ...validWeather, batteryMultiplier: null },
    { ...validWeather, isNight: 'true' },
  ];
  for (const weather of badWeathers) {
    assert.equal(
      isValidBridgeSnapshot(makeValidSnapshot({ weather })),
      false,
      `Expected rejection for weather ${JSON.stringify(weather)}`
    );
  }
});

test('isValidBridgeSnapshot rejects malformed optional sensorConfig fields', () => {
  const validSensorConfig = {
    gpsNoise: 1.5,
    imuNoise: 0.2,
    compassNoise: 0.05,
    barometerNoise: 0.5,
    lidarRange: 100,
    cameraRange: 200,
  };
  const badConfigs = [
    null,
    [],
    { ...validSensorConfig, gpsNoise: '1.5' },
    { ...validSensorConfig, imuNoise: Number.NaN },
    { ...validSensorConfig, compassNoise: undefined },
    { ...validSensorConfig, barometerNoise: null },
    { ...validSensorConfig, lidarRange: Number.POSITIVE_INFINITY },
    { ...validSensorConfig, cameraRange: '200' },
  ];
  for (const sensorConfig of badConfigs) {
    assert.equal(
      isValidBridgeSnapshot(makeValidSnapshot({ sensorConfig })),
      false,
      `Expected rejection for sensorConfig ${JSON.stringify(sensorConfig)}`
    );
  }
});
