import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAuditLog,
  getAuditLog,
  MAX_AUDIT_ENTRIES,
  planMissionWithAdapter,
  validateProposalPayload
} from '../server/llmAdapter.ts';

test('accepts valid fake-provider spawn_drones proposal', async () => {
  const provider = {
    name: 'fake-llm',
    async generate() {
      return JSON.stringify({
        tool: 'spawn_drones',
        parameters: { count: 12 },
        confidence: 0.95,
        summary: 'Spawn 12 drones',
        auditChecks: ['ok'],
        requiresOperatorConfirmation: false
      });
    }
  };
  const res = await planMissionWithAdapter('spawn 12 drones', { droneCount: 8 }, { provider, requestId: 'r-1' });
  assert.equal(res.success, true);
  assert.equal(res.requestId, 'r-1');
  assert.equal(res.source, 'fake-llm');
  assert.equal(res.proposal.command, 'spawn_drones');
  assert.equal(res.proposal.parameters.count, 12);
  assert.equal(res.proposal.readOnly, false);
});

test('rejects malformed JSON from provider', async () => {
  const provider = {
    name: 'fake-llm',
    async generate() {
      return '{bad json';
    }
  };
  const res = await planMissionWithAdapter('spawn 5', {}, { provider });
  assert.equal(res.success, false);
  assert.equal(res.error.code, 'INVALID_JSON');
});

test('rejects unknown tool not in allow-list', () => {
  const check = validateProposalPayload({ tool: 'run_shell', parameters: { cmd: 'ls' } });
  assert.equal(check.ok, false);
  assert.equal(check.code, 'UNKNOWN_COMMAND');
});

test('rejects out-of-range parameters', () => {
  const tooMany = validateProposalPayload({ tool: 'spawn_drones', parameters: { count: 999 } });
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.code, 'OUT_OF_RANGE');

  const badScenario = validateProposalPayload({ tool: 'select_scenario', parameters: { scenarioId: 'FAKE-99' } });
  assert.equal(badScenario.ok, false);
  assert.equal(badScenario.code, 'OUT_OF_RANGE');

  const badNet = validateProposalPayload({ tool: 'inject_network_fault', parameters: { packetLossPercent: 120, latencyMs: 50 } });
  assert.equal(badNet.ok, false);
  assert.equal(badNet.code, 'OUT_OF_RANGE');
});

test('forces confirmation for risky kill_leader command even if provider sets false', () => {
  const check = validateProposalPayload({
    tool: 'kill_leader',
    parameters: {},
    requiresOperatorConfirmation: false
  });
  assert.equal(check.ok, true);
  assert.equal(check.proposal.requiresOperatorConfirmation, true);
  assert.equal(check.proposal.command, 'kill_leader');
});

test('falls back safely when provider throws outage error', async () => {
  const provider = {
    name: 'offline-llm',
    async generate() {
      throw new Error('upstream 503');
    }
  };
  const res = await planMissionWithAdapter('pause simulation', { droneCount: 16 }, { provider });
  assert.equal(res.success, true);
  assert.equal(res.proposal.command, 'pause');
  assert.equal(res.error.code, 'PROVIDER_OFFLINE');
});

test('grounds read-only explain_status strictly in supplied telemetry', async () => {
  const res = await planMissionWithAdapter('report current status and battery', {
    activeScenario: 'VAL-B9',
    droneCount: 24,
    metrics: { activeCount: 22, currentLeaderId: 3, avgBattery: 81.4, coverageRatio: 14.2, collisionCount: 0, packetLossRate: 1.5 }
  });
  assert.equal(res.success, true);
  assert.equal(res.proposal.readOnly, true);
  assert.equal(res.proposal.command, 'none');
  assert.match(res.proposal.summary, /22 active drones/);
  assert.match(res.proposal.summary, /81\.4%/);
});

test('records audit entries for accepted, read-only, rejected, and fallback proposals', async () => {
  clearAuditLog();
  assert.equal(getAuditLog().length, 0);

  // 1. Accepted state-changing proposal
  const acceptedProvider = {
    name: 'audit-provider',
    async generate() {
      return JSON.stringify({
        tool: 'set_formation',
        parameters: { formation: 'COLUMN_TACTICAL', spacing: 16 },
        confidence: 0.91,
        summary: 'Switch to column formation',
        auditChecks: ['ok'],
        requiresOperatorConfirmation: false
      });
    }
  };
  await planMissionWithAdapter('column formation 16m', {}, { provider: acceptedProvider, requestId: 'aud-proposed' });

  // 2. Read-only proposal
  await planMissionWithAdapter('report current status', {
    activeScenario: 'GRID-07',
    droneCount: 10,
    metrics: { activeCount: 10, currentLeaderId: 1, avgBattery: 92.0, coverageRatio: 5.5, collisionCount: 0, packetLossRate: 0 }
  }, { requestId: 'aud-readonly' });

  // 3. Rejected proposals (invalid payload, invalid JSON, unknown command, out-of-range)
  await planMissionWithAdapter('   ', {}, { requestId: 'aud-empty' });
  const badJsonProvider = { name: 'bad-json', async generate() { return '{not valid'; } };
  await planMissionWithAdapter('anything', {}, { provider: badJsonProvider, requestId: 'aud-badjson' });
  const badToolProvider = {
    name: 'bad-tool',
    async generate() {
      return JSON.stringify({ tool: 'run_shell', parameters: { cmd: 'whoami' } });
    }
  };
  await planMissionWithAdapter('run shell', {}, { provider: badToolProvider, requestId: 'aud-badtool' });
  const badRangeProvider = {
    name: 'bad-range',
    async generate() {
      return JSON.stringify({ tool: 'spawn_drones', parameters: { count: 999 } });
    }
  };
  await planMissionWithAdapter('spawn 999', {}, { provider: badRangeProvider, requestId: 'aud-badrange' });

  // 4. Fallback proposals (provider offline & deterministic non-read-only)
  const offlineProvider = {
    name: 'offline-audit',
    async generate() {
      throw new Error('upstream failure');
    }
  };
  await planMissionWithAdapter('pause', {}, { provider: offlineProvider, requestId: 'aud-fallback-offline' });
  await planMissionWithAdapter('spawn 4 drones', {}, { requestId: 'aud-fallback-det' });

  const entries = getAuditLog();
  assert.equal(entries.length, 8);

  const byId = new Map(entries.map((entry) => [entry.requestId, entry]));

  const proposed = byId.get('aud-proposed');
  assert.equal(proposed.outcome, 'PROPOSED');
  assert.equal(proposed.source, 'audit-provider');
  assert.equal(proposed.tool, 'set_formation');
  assert.equal(proposed.command, 'set_formation');
  assert.deepEqual(proposed.parameters, { formation: 'COLUMN_TACTICAL', spacing: 16 });
  assert.equal(proposed.readOnly, false);
  assert.equal(proposed.errorCode, undefined);
  assert.ok(!Number.isNaN(Date.parse(proposed.timestamp)));

  const readOnly = byId.get('aud-readonly');
  assert.equal(readOnly.outcome, 'READ_ONLY');
  assert.equal(readOnly.tool, 'explain_status');
  assert.equal(readOnly.command, 'none');
  assert.equal(readOnly.readOnly, true);

  const emptyRejected = byId.get('aud-empty');
  assert.equal(emptyRejected.outcome, 'REJECTED');
  assert.equal(emptyRejected.errorCode, 'INVALID_PAYLOAD');

  const jsonRejected = byId.get('aud-badjson');
  assert.equal(jsonRejected.outcome, 'REJECTED');
  assert.equal(jsonRejected.errorCode, 'INVALID_JSON');

  const toolRejected = byId.get('aud-badtool');
  assert.equal(toolRejected.outcome, 'REJECTED');
  assert.equal(toolRejected.tool, 'run_shell');
  assert.equal(toolRejected.command, 'none');
  assert.equal(toolRejected.errorCode, 'UNKNOWN_COMMAND');

  const rangeRejected = byId.get('aud-badrange');
  assert.equal(rangeRejected.outcome, 'REJECTED');
  assert.equal(rangeRejected.tool, 'spawn_drones');
  assert.equal(rangeRejected.command, 'none');
  assert.equal(rangeRejected.errorCode, 'OUT_OF_RANGE');

  const offlineFallback = byId.get('aud-fallback-offline');
  assert.equal(offlineFallback.outcome, 'FALLBACK');
  assert.equal(offlineFallback.command, 'pause');
  assert.equal(offlineFallback.errorCode, 'PROVIDER_OFFLINE');

  const detFallback = byId.get('aud-fallback-det');
  assert.equal(detFallback.outcome, 'FALLBACK');
  assert.equal(detFallback.command, 'spawn_drones');
  assert.equal(detFallback.errorCode, undefined);
});

test('audit ring buffer enforces MAX_AUDIT_ENTRIES bound and retains newest entries', async () => {
  clearAuditLog();
  const total = MAX_AUDIT_ENTRIES + 25;
  for (let i = 0; i < total; i++) {
    await planMissionWithAdapter('pause', {}, { requestId: `ring-${i}` });
  }
  const entries = getAuditLog();
  assert.equal(entries.length, MAX_AUDIT_ENTRIES);
  assert.equal(entries[0].requestId, 'ring-25');
  assert.equal(entries[entries.length - 1].requestId, `ring-${total - 1}`);
});

test('audit log never stores API keys or raw sensitive credentials and returns defensive copies', async () => {
  clearAuditLog();
  const fakeKey = 'AIzaSyFakeSecretKey987654321';
  const secretErrorProvider = {
    name: 'leaky-provider',
    async generate() {
      throw new Error(`HTTP 401 unauthorized for key=${fakeKey}`);
    }
  };
  await planMissionWithAdapter('pause', {}, { provider: secretErrorProvider, requestId: 'sec-err' });

  const secretParamProvider = {
    name: 'param-provider',
    async generate() {
      return JSON.stringify({
        tool: 'spawn_drones',
        parameters: {
          count: 4,
          apiKey: fakeKey,
          nested: { token: 'tok-secret-xyz', authorization: 'Bearer abc' }
        },
        summary: 'Spawn 4 drones'
      });
    }
  };
  await planMissionWithAdapter('spawn 4 drones', {}, { provider: secretParamProvider, requestId: 'sec-param' });

  const serialized = JSON.stringify(getAuditLog());
  assert.equal(serialized.includes(fakeKey), false);
  assert.equal(serialized.includes('tok-secret-xyz'), false);
  assert.equal(serialized.includes('Bearer abc'), false);

  const entries = getAuditLog();
  const paramEntry = entries.find((entry) => entry.requestId === 'sec-param');
  assert.equal(paramEntry.parameters.apiKey, '[REDACTED]');
  assert.equal(paramEntry.parameters.nested.token, '[REDACTED]');
  assert.equal(paramEntry.parameters.nested.authorization, '[REDACTED]');

  // Defensive copy check
  paramEntry.parameters.count = 999;
  const freshEntries = getAuditLog();
  const freshParamEntry = freshEntries.find((entry) => entry.requestId === 'sec-param');
  assert.equal(freshParamEntry.parameters.count, 4);
});

test('accepts valid fake-provider set_weather proposal and rejects out-of-range weather fields', async () => {
  const provider = {
    name: 'weather-llm',
    async generate() {
      return JSON.stringify({
        tool: 'set_weather',
        parameters: { condition: 'rainy', windX: 12.5, windY: -3.0, windZ: 1.5, isNight: true },
        confidence: 0.94,
        summary: 'Set rainy night weather with crosswind',
        requiresOperatorConfirmation: false
      });
    }
  };
  const res = await planMissionWithAdapter('rainy night with wind', {}, { provider, requestId: 'wx-ok' });
  assert.equal(res.success, true);
  assert.equal(res.proposal.command, 'set_weather');
  assert.deepEqual(res.proposal.parameters, {
    condition: 'rainy',
    windX: 12.5,
    windY: -3.0,
    windZ: 1.5,
    isNight: true
  });

  assert.equal(validateProposalPayload({ tool: 'set_weather', parameters: { condition: 'tornado' } }).ok, false);
  assert.equal(validateProposalPayload({ tool: 'set_weather', parameters: { condition: 'clear', windX: 31 } }).ok, false);
  assert.equal(validateProposalPayload({ tool: 'set_weather', parameters: { condition: 'clear', windY: -35 } }).ok, false);
  assert.equal(validateProposalPayload({ tool: 'set_weather', parameters: { condition: 'foggy', windZ: Number.NaN } }).ok, false);
  assert.equal(validateProposalPayload({ tool: 'set_weather', parameters: { condition: 'clear', isNight: 'yes' } }).ok, false);
});

test('accepts valid fake-provider set_sensor_config proposal and rejects out-of-range sensor fields', async () => {
  const provider = {
    name: 'sensor-llm',
    async generate() {
      return JSON.stringify({
        tool: 'set_sensor_config',
        parameters: {
          gpsNoise: 3.5,
          imuNoise: 0.6,
          compassNoise: 0.25,
          barometerNoise: 1.5,
          lidarRange: 150,
          cameraRange: 300
        },
        confidence: 0.92,
        summary: 'Configure sensor noise and ranges'
      });
    }
  };
  const res = await planMissionWithAdapter('set sensor config', {}, { provider, requestId: 'sns-ok' });
  assert.equal(res.success, true);
  assert.equal(res.proposal.command, 'set_sensor_config');
  assert.equal(res.proposal.parameters.lidarRange, 150);

  const badCases = [
    { gpsNoise: 51 },
    { gpsNoise: -1 },
    { imuNoise: 11 },
    { compassNoise: 1.6 },
    { barometerNoise: 21 },
    { lidarRange: 4 },
    { cameraRange: 501 },
    { lidarRange: '100' }
  ];
  for (const parameters of badCases) {
    const check = validateProposalPayload({ tool: 'set_sensor_config', parameters });
    assert.equal(check.ok, false, `Expected rejection for ${JSON.stringify(parameters)}`);
    assert.equal(check.code, 'OUT_OF_RANGE');
  }
});

test('inject_network_fault validates duplicateRatePercent & blackout and forces confirmation on high impact', async () => {
  const provider = {
    name: 'net-llm',
    async generate() {
      return JSON.stringify({
        tool: 'inject_network_fault',
        parameters: { latencyMs: 250, packetLossPercent: 60, duplicateRatePercent: 25, blackout: true },
        confidence: 0.9,
        summary: 'Activate network blackout',
        requiresOperatorConfirmation: false
      });
    }
  };
  const res = await planMissionWithAdapter('trigger blackout', {}, { provider, requestId: 'net-blackout' });
  assert.equal(res.success, true);
  assert.equal(res.proposal.command, 'inject_network_fault');
  assert.equal(res.proposal.parameters.duplicateRatePercent, 25);
  assert.equal(res.proposal.parameters.blackout, true);
  assert.equal(res.proposal.requiresOperatorConfirmation, true);

  const highLoss = validateProposalPayload({
    tool: 'inject_network_fault',
    parameters: { packetLossPercent: 50, latencyMs: 0 },
    requiresOperatorConfirmation: false
  });
  assert.equal(highLoss.ok, true);
  assert.equal(highLoss.proposal.requiresOperatorConfirmation, true);

  assert.equal(
    validateProposalPayload({ tool: 'inject_network_fault', parameters: { duplicateRatePercent: 101 } }).ok,
    false
  );
  assert.equal(
    validateProposalPayload({ tool: 'inject_network_fault', parameters: { blackout: 'true' } }).ok,
    false
  );
});

test('deterministic fallback handles weather, sensor config, and blackout intents', async () => {
  const wx = await planMissionWithAdapter('set foggy weather night wind 8', {});
  assert.equal(wx.success, true);
  assert.equal(wx.proposal.command, 'set_weather');
  assert.equal(wx.proposal.parameters.condition, 'foggy');
  assert.equal(wx.proposal.parameters.isNight, true);
  assert.equal(wx.proposal.parameters.windX, 8);

  const sns = await planMissionWithAdapter('set gps noise 4.5 lidar range 180', {});
  assert.equal(sns.success, true);
  assert.equal(sns.proposal.command, 'set_sensor_config');
  assert.equal(sns.proposal.parameters.gpsNoise, 4.5);
  assert.equal(sns.proposal.parameters.lidarRange, 180);

  const blk = await planMissionWithAdapter('trigger network blackout with 15% duplicate', {});
  assert.equal(blk.success, true);
  assert.equal(blk.proposal.command, 'inject_network_fault');
  assert.equal(blk.proposal.parameters.blackout, true);
  assert.equal(blk.proposal.parameters.duplicateRatePercent, 15);
  assert.equal(blk.proposal.requiresOperatorConfirmation, true);
});
