/**
 * HIVE Server-Side LLM Mission Adapter & Allow-Listed Tool Registry (TASK-LLM-01)
 *
 * Maps natural-language operator intent strictly to protocol v1 C++ bridge commands
 * (bridge/include/hive/HiveProtocol.hpp). Zero API keys ever leave the server.
 */

export interface LlmTelemetryContext {
  activeScenario?: string;
  droneCount?: number;
  status?: string;
  metrics?: {
    activeCount?: number;
    collisionCount?: number;
    coverageRatio?: number;
    avgBattery?: number;
    packetLossRate?: number;
    currentLeaderId?: number;
  };
}

export interface LlmProposal {
  tool: string;          // Canonical bridge v1 command name (or "explain_status" for read-only)
  command: string;       // Exact bridge v1 command name, or "none" for read-only explanation
  parameters: Record<string, unknown>;
  confidence: number;
  summary: string;
  auditChecks: string[];
  requiresOperatorConfirmation: boolean;
  readOnly: boolean;
}

export interface LlmAdapterResult {
  success: boolean;
  requestId: string;
  source: string;
  proposal?: LlmProposal;
  error?: { code: string; message: string };
  rawTimestamp: string;
}

export type LlmAuditOutcome = 'PROPOSED' | 'READ_ONLY' | 'REJECTED' | 'FALLBACK';

export interface LlmAuditEntry {
  requestId: string;
  timestamp: string;
  source: string;
  tool: string;
  command: string;
  parameters: Record<string, unknown>;
  outcome: LlmAuditOutcome;
  readOnly: boolean;
  errorCode?: string;
}

export const MAX_AUDIT_ENTRIES = 200;

const SENSITIVE_KEY_PATTERN = /(api[-_]?key|secret|token|password|authorization|credential)/i;
const auditLogBuffer: LlmAuditEntry[] = [];

function sanitizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item));
  }
  if (value && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      sanitized[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : sanitizeAuditValue(val);
    }
    return sanitized;
  }
  return value;
}

function sanitizeAuditParameters(params: unknown): Record<string, unknown> {
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    return {};
  }
  return sanitizeAuditValue(params) as Record<string, unknown>;
}

function recordAuditEntry(entry: LlmAuditEntry): void {
  const safeEntry: LlmAuditEntry = {
    requestId: entry.requestId,
    timestamp: entry.timestamp,
    source: entry.source,
    tool: entry.tool,
    command: entry.command,
    parameters: sanitizeAuditParameters(entry.parameters),
    outcome: entry.outcome,
    readOnly: entry.readOnly,
    ...(entry.errorCode ? { errorCode: entry.errorCode } : {})
  };
  if (auditLogBuffer.length >= MAX_AUDIT_ENTRIES) {
    auditLogBuffer.shift();
  }
  auditLogBuffer.push(safeEntry);
}

export function getAuditLog(): LlmAuditEntry[] {
  return auditLogBuffer.map((entry) => ({
    ...entry,
    parameters: sanitizeAuditParameters(entry.parameters)
  }));
}

export function clearAuditLog(): void {
  auditLogBuffer.length = 0;
}

export interface LlmProvider {
  name: string;
  generate(input: {
    prompt: string;
    systemInstruction: string;
    useThinking: boolean;
  }): Promise<string>;
}

export const ALLOWED_SCENARIOS = ['GRID-07', 'IND-TF3', 'VAL-B9', 'MAR-16', 'BENCH-01'] as const;
export const ALLOWED_FORMATIONS = [
  'HEXAGONAL_LATTICE',
  'LINEAR_PERIMETER',
  'CONCENTRIC_VORTEX',
  'COLUMN_TACTICAL'
] as const;
export const ALLOWED_WEATHER_CONDITIONS = ['clear', 'rainy', 'foggy'] as const;

export const ALLOWED_TOOLS = new Set<string>([
  'explain_status',
  'play',
  'pause',
  'reset',
  'spawn_drones',
  'remove_drone',
  'select_scenario',
  'set_formation',
  'set_speed',
  'set_weather',
  'set_sensor_config',
  'kill_leader',
  'kill_drone',
  'fail_motor',
  'fail_gps',
  'fail_sensors',
  'degrade_battery',
  'inject_network_fault',
  'clear_faults',
  'replay_start',
  'replay_stop'
]);

const CONFIRMATION_REQUIRED_TOOLS = new Set<string>([
  'reset',
  'kill_leader',
  'kill_drone',
  'fail_motor',
  'fail_gps',
  'fail_sensors',
  'degrade_battery',
  'inject_network_fault',
  'select_scenario'
]);

export const SYSTEM_INSTRUCTION = `You are HIVE AI Mission Copilot, a high-level tactical planner for an autonomous decentralized drone swarm simulator.
Translate operator natural language into STRICT JSON matching ONE allow-listed C++ bridge v1 command (or "explain_status" for read-only questions).
Never invent telemetry. Ground summaries strictly in provided metrics/context.

Allow-listed tools & payload schemas:
- explain_status: {} (read-only explanation grounded in provided metrics)
- play / pause: {}
- reset: { count?: int 1..250 }
- spawn_drones: { count: int 1..250 }
- remove_drone: { droneId?: uint32 }
- select_scenario: { scenarioId: "GRID-07" | "IND-TF3" | "VAL-B9" | "MAR-16" | "BENCH-01" }
- set_formation: { formation: "HEXAGONAL_LATTICE" | "LINEAR_PERIMETER" | "CONCENTRIC_VORTEX" | "COLUMN_TACTICAL", spacing?: number 4..40 }
- set_speed: { multiplier: number 0.25..5.0 }
- set_weather: { condition: "clear" | "rainy" | "foggy", windX?: number -30..30, windY?: number -30..30, windZ?: number -30..30, isNight?: boolean }
- set_sensor_config: { gpsNoise?: number 0..50, imuNoise?: number 0..10, compassNoise?: number 0..1.5, barometerNoise?: number 0..20, lidarRange?: number 5..500, cameraRange?: number 5..500 }
- kill_leader: {}
- kill_drone: { droneId?: uint32 }
- fail_motor / fail_gps / fail_sensors: { droneId?: uint32 }
- degrade_battery: { droneId?: uint32, multiplier: number 0.1..50.0 }
- inject_network_fault: { packetLossPercent?: number 0..100, latencyMs?: number 0..1000, duplicateRatePercent?: number 0..100, blackout?: boolean }
- clear_faults: {}
- replay_start / replay_stop: {}

Respond with JSON only:
{
  "tool": "one of the allowed tools",
  "parameters": { ... },
  "confidence": 0.9,
  "summary": "1-2 sentence explanation",
  "auditChecks": ["..."],
  "requiresOperatorConfirmation": boolean
}`;

function validateBoundedNumber(
  value: unknown,
  min: number,
  max: number,
  integerOnly: boolean,
  field: string
): { ok: true; value: number } | { ok: false; message: string } {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { ok: false, message: `${field} must be a finite number` };
  }
  if (integerOnly && !Number.isInteger(value)) {
    return { ok: false, message: `${field} must be an integer` };
  }
  if (value < min || value > max) {
    return { ok: false, message: `${field} must be between ${min} and ${max}` };
  }
  return { ok: true, value };
}

export function validateProposalPayload(raw: unknown): { ok: true; proposal: LlmProposal } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, code: 'INVALID_JSON', message: 'LLM response must be a JSON object' };
  }

  const obj = raw as Record<string, unknown>;
  const tool = typeof obj.tool === 'string' ? obj.tool : '';
  if (!ALLOWED_TOOLS.has(tool)) {
    return { ok: false, code: 'UNKNOWN_COMMAND', message: `Tool "${tool}" is not in allow-list` };
  }

  const params = (obj.parameters && typeof obj.parameters === 'object' && !Array.isArray(obj.parameters))
    ? { ...(obj.parameters as Record<string, unknown>) }
    : {};

  // Strict per-tool schema & bounds validation matching HiveProtocol.cpp
  if (tool === 'spawn_drones') {
    const check = validateBoundedNumber(params.count, 1, 250, true, 'parameters.count');
    if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
  } else if (tool === 'reset' && params.count !== undefined) {
    const check = validateBoundedNumber(params.count, 1, 250, true, 'parameters.count');
    if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
  } else if (tool === 'select_scenario') {
    if (typeof params.scenarioId !== 'string' || !ALLOWED_SCENARIOS.includes(params.scenarioId as any)) {
      return { ok: false, code: 'OUT_OF_RANGE', message: `Invalid scenarioId (allowed: ${ALLOWED_SCENARIOS.join(', ')})` };
    }
  } else if (tool === 'set_formation') {
    if (typeof params.formation !== 'string' || !ALLOWED_FORMATIONS.includes(params.formation as any)) {
      return { ok: false, code: 'OUT_OF_RANGE', message: `Invalid formation (allowed: ${ALLOWED_FORMATIONS.join(', ')})` };
    }
    if (params.spacing !== undefined) {
      const check = validateBoundedNumber(params.spacing, 4, 40, false, 'parameters.spacing');
      if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
    }
  } else if (tool === 'set_speed') {
    const check = validateBoundedNumber(params.multiplier, 0.25, 5.0, false, 'parameters.multiplier');
    if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
  } else if (tool === 'set_weather') {
    if (typeof params.condition !== 'string' || !ALLOWED_WEATHER_CONDITIONS.includes(params.condition as any)) {
      return { ok: false, code: 'OUT_OF_RANGE', message: `Invalid condition (allowed: ${ALLOWED_WEATHER_CONDITIONS.join(', ')})` };
    }
    for (const axis of ['windX', 'windY', 'windZ'] as const) {
      if (params[axis] !== undefined) {
        const check = validateBoundedNumber(params[axis], -30, 30, false, `parameters.${axis}`);
        if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
      }
    }
    if (params.isNight !== undefined && typeof params.isNight !== 'boolean') {
      return { ok: false, code: 'OUT_OF_RANGE', message: 'parameters.isNight must be a boolean' };
    }
  } else if (tool === 'set_sensor_config') {
    const sensorBounds: Array<[string, number, number]> = [
      ['gpsNoise', 0, 50],
      ['imuNoise', 0, 10],
      ['compassNoise', 0, 1.5],
      ['barometerNoise', 0, 20],
      ['lidarRange', 5, 500],
      ['cameraRange', 5, 500]
    ];
    for (const [field, min, max] of sensorBounds) {
      if (params[field] !== undefined) {
        const check = validateBoundedNumber(params[field], min, max, false, `parameters.${field}`);
        if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
      }
    }
  } else if (tool === 'degrade_battery') {
    const check = validateBoundedNumber(params.multiplier, 0.1, 50.0, false, 'parameters.multiplier');
    if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
  } else if (tool === 'inject_network_fault') {
    if (params.packetLossPercent !== undefined) {
      const check = validateBoundedNumber(params.packetLossPercent, 0, 100, false, 'parameters.packetLossPercent');
      if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
    }
    if (params.latencyMs !== undefined) {
      const check = validateBoundedNumber(params.latencyMs, 0, 1000, false, 'parameters.latencyMs');
      if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
    }
    if (params.duplicateRatePercent !== undefined) {
      const check = validateBoundedNumber(params.duplicateRatePercent, 0, 100, false, 'parameters.duplicateRatePercent');
      if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
    }
    if (params.blackout !== undefined && typeof params.blackout !== 'boolean') {
      return { ok: false, code: 'OUT_OF_RANGE', message: 'parameters.blackout must be a boolean' };
    }
  }

  if (params.droneId !== undefined) {
    const check = validateBoundedNumber(params.droneId, 0, 4294967295, true, 'parameters.droneId');
    if (!check.ok) return { ok: false, code: 'OUT_OF_RANGE', message: check.message };
  }

  const readOnly = tool === 'explain_status';
  const confidence = typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
    ? Math.max(0, Math.min(1, obj.confidence))
    : 0.9;
  const summary = typeof obj.summary === 'string' && obj.summary.trim()
    ? obj.summary.trim()
    : `Validated command proposal: ${tool}`;
  const auditChecks = Array.isArray(obj.auditChecks)
    ? obj.auditChecks.filter((x): x is string => typeof x === 'string')
    : ['Schema validated against C++ bridge v1 allow-list'];
  const highImpactNetworkFault =
    tool === 'inject_network_fault' &&
    (params.blackout === true || (typeof params.packetLossPercent === 'number' && params.packetLossPercent >= 50));
  const requiresOperatorConfirmation =
    CONFIRMATION_REQUIRED_TOOLS.has(tool) || highImpactNetworkFault
      ? true
      : Boolean(obj.requiresOperatorConfirmation);

  return {
    ok: true,
    proposal: {
      tool,
      command: readOnly ? 'none' : tool,
      parameters: params,
      confidence,
      summary,
      auditChecks,
      requiresOperatorConfirmation,
      readOnly
    }
  };
}

export function deterministicFallbackProposal(prompt: string, context: LlmTelemetryContext): LlmProposal {
  const lower = prompt.toLowerCase();

  if (lower.includes('status') || lower.includes('metric') || lower.includes('report') || lower.includes('how many') || lower.includes('battery')) {
    const m = context.metrics;
    const summary = m
      ? `Observed telemetry: ${m.activeCount ?? context.droneCount ?? 0} active drones, leader #${m.currentLeaderId ?? '?'}, avg battery ${m.avgBattery ?? '—'}%, coverage ${m.coverageRatio ?? '—'}%, collisions ${m.collisionCount ?? 0}, packet loss ${m.packetLossRate ?? 0}%.`
      : `Scenario "${context.activeScenario || 'GRID-07'}" has ${context.droneCount ?? 0} drones (${context.status || 'status unavailable'}).`;
    return {
      tool: 'explain_status',
      command: 'none',
      parameters: {},
      confidence: 1.0,
      summary,
      auditChecks: ['Read-only query grounded strictly in supplied telemetry context'],
      requiresOperatorConfirmation: false,
      readOnly: true
    };
  }

  if (lower.includes('leader') && (lower.includes('kill') || lower.includes('drop') || lower.includes('fail'))) {
    return {
      tool: 'kill_leader',
      command: 'kill_leader',
      parameters: {},
      confidence: 0.96,
      summary: 'Terminate the current leader drone to test decentralized leader re-election in C++ SimEngine.',
      auditChecks: ['High-impact action: requires operator confirmation', 'Validated against bridge v1 command allow-list'],
      requiresOperatorConfirmation: true,
      readOnly: false
    };
  }

  if (lower.includes('clear') && lower.includes('fault')) {
    return {
      tool: 'clear_faults',
      command: 'clear_faults',
      parameters: {},
      confidence: 0.95,
      summary: 'Clear all active faults and restore degraded agents in C++ SimEngine.',
      auditChecks: ['Matches bridge v1 clear_faults command'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('pause')) {
    return {
      tool: 'pause',
      command: 'pause',
      parameters: {},
      confidence: 0.98,
      summary: 'Pause simulation ticks in the authoritative engine.',
      auditChecks: ['Matches bridge v1 pause command'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('resume') || lower.includes('play') || lower.includes('start')) {
    return {
      tool: 'play',
      command: 'play',
      parameters: {},
      confidence: 0.98,
      summary: 'Resume simulation ticks in the authoritative engine.',
      auditChecks: ['Matches bridge v1 play command'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('packet loss') || lower.includes('latency') || lower.includes('jitter') || lower.includes('blackout') || lower.includes('duplicate')) {
    const lossMatch = lower.match(/(\d+(?:\.\d+)?)\s*%\s*(?:packet\s*)?loss/) || (lower.includes('loss') ? lower.match(/(\d+(?:\.\d+)?)\s*%/) : null);
    const dupMatch = lower.match(/duplicate\w*\s*(?:rate)?\s*(\d+(?:\.\d+)?)\s*%?/) || lower.match(/(\d+(?:\.\d+)?)\s*%\s*duplicate/);
    const latMatch = lower.match(/(\d+(?:\.\d+)?)\s*ms/);
    const blackout = lower.includes('blackout');
    const packetLossPercent = lossMatch ? Math.min(100, Math.max(0, Number(lossMatch[1]))) : (blackout ? 100 : 5.0);
    const latencyMs = latMatch ? Math.min(1000, Math.max(0, Number(latMatch[1]))) : 120;
    const duplicateRatePercent = dupMatch ? Math.min(100, Math.max(0, Number(dupMatch[1]))) : 0;
    const parameters: Record<string, unknown> = { packetLossPercent, latencyMs };
    if (dupMatch) parameters.duplicateRatePercent = duplicateRatePercent;
    if (blackout) parameters.blackout = true;
    return {
      tool: 'inject_network_fault',
      command: 'inject_network_fault',
      parameters,
      confidence: 0.92,
      summary: blackout
        ? `Activate network blackout (+${latencyMs}ms latency, ${packetLossPercent}% loss).`
        : `Apply network fault profile: +${latencyMs}ms latency, ${packetLossPercent}% packet loss${dupMatch ? `, ${duplicateRatePercent}% duplicates` : ''}.`,
      auditChecks: ['Bounded to 0..100% loss/duplicates and 0..1000ms latency', 'High-impact fault: requires operator confirmation'],
      requiresOperatorConfirmation: true,
      readOnly: false
    };
  }

  if (lower.includes('weather') || lower.includes('rain') || lower.includes('fog') || lower.includes('clear sky') || lower.includes('night') || lower.includes('daytime') || lower.includes('wind')) {
    let condition: 'clear' | 'rainy' | 'foggy' = 'clear';
    if (lower.includes('rain')) condition = 'rainy';
    else if (lower.includes('fog')) condition = 'foggy';
    const parameters: Record<string, unknown> = { condition };
    const windMatch = lower.match(/wind\s*(?:x\s*)?(-?\d+(?:\.\d+)?)/);
    if (windMatch) {
      parameters.windX = Math.max(-30, Math.min(30, Number(windMatch[1])));
    }
    if (lower.includes('night')) parameters.isNight = true;
    else if (lower.includes('daytime') || lower.includes('day mode')) parameters.isNight = false;
    return {
      tool: 'set_weather',
      command: 'set_weather',
      parameters,
      confidence: 0.93,
      summary: `Set atmospheric weather to ${condition}${parameters.isNight !== undefined ? (parameters.isNight ? ' (night)' : ' (day)') : ''}${parameters.windX !== undefined ? ` with windX=${parameters.windX} m/s` : ''}.`,
      auditChecks: ['Condition and wind bounds validated against C++ bridge v1 schema'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('sensor') || lower.includes('gps noise') || lower.includes('imu noise') || lower.includes('compass noise') || lower.includes('barometer') || lower.includes('lidar') || lower.includes('camera range')) {
    const parameters: Record<string, unknown> = {};
    const gpsMatch = lower.match(/gps(?:\s+noise)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    const imuMatch = lower.match(/imu(?:\s+noise)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    const compassMatch = lower.match(/compass(?:\s+noise)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    const baroMatch = lower.match(/barometer(?:\s+noise)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    const lidarMatch = lower.match(/lidar(?:\s+range)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    const camMatch = lower.match(/camera(?:\s+range)?\s*[:=]?\s*(\d+(?:\.\d+)?)/);
    if (gpsMatch) parameters.gpsNoise = Math.max(0, Math.min(50, Number(gpsMatch[1])));
    if (imuMatch) parameters.imuNoise = Math.max(0, Math.min(10, Number(imuMatch[1])));
    if (compassMatch) parameters.compassNoise = Math.max(0, Math.min(1.5, Number(compassMatch[1])));
    if (baroMatch) parameters.barometerNoise = Math.max(0, Math.min(20, Number(baroMatch[1])));
    if (lidarMatch) parameters.lidarRange = Math.max(5, Math.min(500, Number(lidarMatch[1])));
    if (camMatch) parameters.cameraRange = Math.max(5, Math.min(500, Number(camMatch[1])));
    return {
      tool: 'set_sensor_config',
      command: 'set_sensor_config',
      parameters,
      confidence: 0.91,
      summary: `Update sensor & perception configuration (${Object.keys(parameters).length} parameter(s)).`,
      auditChecks: ['Sensor noise and range values clamped to C++ bridge v1 bounds'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('formation') || lower.includes('spacing') || lower.includes('column') || lower.includes('vortex') || lower.includes('linear')) {
    let formation = 'HEXAGONAL_LATTICE';
    if (lower.includes('column')) formation = 'COLUMN_TACTICAL';
    else if (lower.includes('vortex') || lower.includes('ring')) formation = 'CONCENTRIC_VORTEX';
    else if (lower.includes('linear') || lower.includes('line')) formation = 'LINEAR_PERIMETER';
    const numMatch = lower.match(/(\d+)\s*m\b/);
    const spacing = numMatch ? Math.max(4, Math.min(40, Number(numMatch[1]))) : 14;
    return {
      tool: 'set_formation',
      command: 'set_formation',
      parameters: { formation, spacing },
      confidence: 0.94,
      summary: `Reconfigure swarm formation to ${formation} with ${spacing}m spacing.`,
      auditChecks: ['Formation enum matches C++ bridge v1 allow-list', 'Spacing clamped to 4..40m'],
      requiresOperatorConfirmation: false,
      readOnly: false
    };
  }

  if (lower.includes('industrial') || lower.includes('mountain') || lower.includes('valley') || lower.includes('marine') || lower.includes('offshore') || lower.includes('benchmark') || lower.includes('urban')) {
    let scenarioId = 'GRID-07';
    if (lower.includes('industrial')) scenarioId = 'IND-TF3';
    else if (lower.includes('mountain') || lower.includes('valley')) scenarioId = 'VAL-B9';
    else if (lower.includes('marine') || lower.includes('offshore')) scenarioId = 'MAR-16';
    else if (lower.includes('benchmark')) scenarioId = 'BENCH-01';
    return {
      tool: 'select_scenario',
      command: 'select_scenario',
      parameters: { scenarioId },
      confidence: 0.94,
      summary: `Switch active C++ environment scenario to ${scenarioId}.`,
      auditChecks: ['Scenario ID validated against bridge v1 enum', 'High-impact change: requires operator confirmation'],
      requiresOperatorConfirmation: true,
      readOnly: false
    };
  }

  if (lower.includes('spawn') || lower.includes('deploy') || lower.includes('add')) {
    const match = lower.match(/\d+/);
    const count = match ? Math.max(1, Math.min(250, parseInt(match[0], 10))) : 16;
    return {
      tool: 'spawn_drones',
      command: 'spawn_drones',
      parameters: { count },
      confidence: 0.95,
      summary: `Spawn ${count} additional drones into the authoritative C++ simulation.`,
      auditChecks: [`Count ${count} validated within 1..250`, 'Routed through bridge v1 spawn_drones'],
      requiresOperatorConfirmation: count > 50,
      readOnly: false
    };
  }

  const m = context.metrics;
  return {
    tool: 'explain_status',
    command: 'none',
    parameters: {},
    confidence: 0.85,
    summary: m
      ? `No matching state-changing command parsed. Current telemetry: ${m.activeCount ?? 0} active drones, leader #${m.currentLeaderId ?? '?'}, avg battery ${m.avgBattery ?? '—'}%, coverage ${m.coverageRatio ?? '—'}%.`
      : 'No matching state-changing command parsed. Try: "spawn 12 drones", "kill leader", "switch to industrial", or "set formation column 16m".',
    auditChecks: ['Safe read-only fallback; no simulation state modified'],
    requiresOperatorConfirmation: false,
    readOnly: true
  };
}

export async function planMissionWithAdapter(
  prompt: string,
  context: LlmTelemetryContext,
  options: { provider?: LlmProvider | null; useThinking?: boolean; requestId?: string } = {}
): Promise<LlmAdapterResult> {
  const requestId = options.requestId || `req-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const rawTimestamp = new Date().toISOString();

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    recordAuditEntry({
      requestId,
      timestamp: rawTimestamp,
      source: 'validator',
      tool: 'none',
      command: 'none',
      parameters: {},
      outcome: 'REJECTED',
      readOnly: true,
      errorCode: 'INVALID_PAYLOAD'
    });
    return {
      success: false,
      requestId,
      source: 'validator',
      error: { code: 'INVALID_PAYLOAD', message: 'Prompt is required' },
      rawTimestamp
    };
  }

  if (options.provider) {
    try {
      const ctxStr = `Active Scenario: "${context.activeScenario || 'GRID-07'}", Drones: ${context.droneCount ?? 0}, Status: ${context.status || 'unknown'}, Metrics: ${JSON.stringify(context.metrics || {})}`;
      const rawText = await options.provider.generate({
        prompt: `${ctxStr}\nOperator Instruction: "${prompt}"`,
        systemInstruction: SYSTEM_INSTRUCTION,
        useThinking: Boolean(options.useThinking)
      });

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        recordAuditEntry({
          requestId,
          timestamp: rawTimestamp,
          source: options.provider.name,
          tool: 'none',
          command: 'none',
          parameters: {},
          outcome: 'REJECTED',
          readOnly: true,
          errorCode: 'INVALID_JSON'
        });
        return {
          success: false,
          requestId,
          source: options.provider.name,
          error: { code: 'INVALID_JSON', message: 'Provider returned malformed JSON' },
          rawTimestamp
        };
      }

      const validated = validateProposalPayload(parsed);
      if (!validated.ok) {
        const parsedObj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
        const attemptedTool = parsedObj && typeof parsedObj.tool === 'string' && parsedObj.tool.trim()
          ? parsedObj.tool.trim().slice(0, 64)
          : 'none';
        recordAuditEntry({
          requestId,
          timestamp: rawTimestamp,
          source: options.provider.name,
          tool: attemptedTool,
          command: 'none',
          parameters: parsedObj ? sanitizeAuditParameters(parsedObj.parameters) : {},
          outcome: 'REJECTED',
          readOnly: true,
          errorCode: validated.code
        });
        return {
          success: false,
          requestId,
          source: options.provider.name,
          error: { code: validated.code, message: validated.message },
          rawTimestamp
        };
      }

      recordAuditEntry({
        requestId,
        timestamp: rawTimestamp,
        source: options.provider.name,
        tool: validated.proposal.tool,
        command: validated.proposal.command,
        parameters: validated.proposal.parameters,
        outcome: validated.proposal.readOnly ? 'READ_ONLY' : 'PROPOSED',
        readOnly: validated.proposal.readOnly
      });
      return {
        success: true,
        requestId,
        source: options.provider.name,
        proposal: validated.proposal,
        rawTimestamp
      };
    } catch (err: any) {
      const fallbackProposal = deterministicFallbackProposal(prompt, context);
      const source = 'deterministic-fallback (provider-offline)';
      recordAuditEntry({
        requestId,
        timestamp: rawTimestamp,
        source,
        tool: fallbackProposal.tool,
        command: fallbackProposal.command,
        parameters: fallbackProposal.parameters,
        outcome: 'FALLBACK',
        readOnly: fallbackProposal.readOnly,
        errorCode: 'PROVIDER_OFFLINE'
      });
      return {
        success: true,
        requestId,
        source,
        proposal: fallbackProposal,
        error: { code: 'PROVIDER_OFFLINE', message: err?.message || 'LLM provider failed' },
        rawTimestamp
      };
    }
  }

  const deterministicProposal = deterministicFallbackProposal(prompt, context);
  const source = 'deterministic-bridge-v1-adapter';
  recordAuditEntry({
    requestId,
    timestamp: rawTimestamp,
    source,
    tool: deterministicProposal.tool,
    command: deterministicProposal.command,
    parameters: deterministicProposal.parameters,
    outcome: deterministicProposal.readOnly ? 'READ_ONLY' : 'FALLBACK',
    readOnly: deterministicProposal.readOnly
  });
  return {
    success: true,
    requestId,
    source,
    proposal: deterministicProposal,
    rawTimestamp
  };
}
