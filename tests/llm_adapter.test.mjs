import test from 'node:test';
import assert from 'node:assert/strict';
import { planMissionWithAdapter, validateProposalPayload } from '../server/llmAdapter.ts';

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
