import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  getAuditLog,
  LlmProvider,
  LlmTelemetryContext,
  planMissionWithAdapter
} from './server/llmAdapter';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const BRIDGE_HTTP_URL = process.env.HIVE_BRIDGE_HTTP_URL || 'http://localhost:9002';

app.use(express.json({ limit: '256kb' }));

const KNOWN_CLIENT_ROUTES = new Set([
  '/',
  '/overview',
  '/swarm',
  '/scenarios',
  '/environment',
  '/fault-injection',
  '/llm-control',
  '/replay',
  '/metrics',
  '/events-and-logs',
  '/settings',
  '/privacy',
  '/terms'
]);

// Bounded, privacy-first in-memory analytics (zero cookies, zero IP/PII storage)
const ALLOWED_ANALYTICS_EVENTS = new Set([
  'page_view',
  'scenario_change',
  'quality_change',
  'copilot_prompt'
]);
const analyticsState = {
  totalEvents: 0,
  countsByEvent: new Map<string, number>(),
  countsByRoute: new Map<string, number>(),
  maxRouteKeys: 32
};

// Initialize server-side Google GenAI provider only if API key is configured
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

const geminiProvider: LlmProvider | null = ai
  ? {
      name: 'gemini',
      async generate({ prompt, systemInstruction, useThinking }) {
        const model = useThinking ? 'gemini-4-argon' : 'gemini-3.8-flash';
        const config: Record<string, unknown> = {
          systemInstruction,
          responseMimeType: 'application/json'
        };
        if (useThinking) {
          config.thinkingConfig = { thinkingLevel: 'HIGH' };
        }
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config
        });
        return response.text || '{}';
      }
    }
  : null;

// Bridge health check endpoint for frontend diagnostics
app.get('/api/bridge-health', async (_req: Request, res: Response) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const response = await fetch(`${BRIDGE_HTTP_URL}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) {
      res.status(502).json({ status: 'unreachable', httpStatus: response.status });
      return;
    }
    const data = await response.json();
    res.json({ ...data, bridgeHttpUrl: BRIDGE_HTTP_URL });
  } catch {
    res.status(503).json({ status: 'offline', bridgeHttpUrl: BRIDGE_HTTP_URL });
  }
});

// Unified server-side LLM Mission Planner endpoint (protocol v1 allow-list & strict validation)
app.post('/api/mission-planner', async (req: Request, res: Response) => {
  const {
    prompt,
    activeScenario = 'GRID-07',
    droneCount = 0,
    status = 'unknown',
    metrics,
    useThinking = false
  } = (req.body || {}) as {
    prompt?: string;
    activeScenario?: string;
    droneCount?: number;
    status?: string;
    metrics?: LlmTelemetryContext['metrics'];
    useThinking?: boolean;
  };

  if (typeof prompt !== 'string' || prompt.trim().length < 3) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_PAYLOAD', message: 'Prompt must be at least 3 characters long.' }
    });
    return;
  }

  const result = await planMissionWithAdapter(
    prompt,
    { activeScenario, droneCount, status, metrics },
    { provider: geminiProvider, useThinking }
  );

  if (!result.success) {
    res.status(result.error?.code === 'INVALID_PAYLOAD' ? 400 : 422).json(result);
    return;
  }

  res.json(result);
});

// Bounded server-side LLM audit log endpoint (no credentials or raw secrets stored)
app.get('/api/mission-audit', (_req: Request, res: Response) => {
  const entries = getAuditLog();
  res.json({ count: entries.length, entries });
});

// Privacy-first local analytics (no PII, no cookies, bounded RAM counters)
app.post('/api/analytics/event', (req: Request, res: Response) => {
  const body = (req.body || {}) as { event?: unknown; route?: unknown };
  const eventName = typeof body.event === 'string' ? body.event.trim() : '';
  if (!ALLOWED_ANALYTICS_EVENTS.has(eventName)) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_EVENT', message: 'Unsupported analytics event name.' }
    });
    return;
  }
  const route =
    typeof body.route === 'string' && KNOWN_CLIENT_ROUTES.has(body.route)
      ? body.route
      : '/other';

  analyticsState.totalEvents += 1;
  analyticsState.countsByEvent.set(
    eventName,
    (analyticsState.countsByEvent.get(eventName) || 0) + 1
  );
  if (analyticsState.countsByRoute.has(route) || analyticsState.countsByRoute.size < analyticsState.maxRouteKeys) {
    analyticsState.countsByRoute.set(
      route,
      (analyticsState.countsByRoute.get(route) || 0) + 1
    );
  }
  res.status(202).json({ accepted: true, totalEvents: analyticsState.totalEvents });
});

app.get('/api/analytics/summary', (_req: Request, res: Response) => {
  res.json({
    enabled: true,
    mode: 'local-in-memory',
    piiCollected: false,
    cookiesUsed: false,
    totalEvents: analyticsState.totalEvents,
    countsByEvent: Object.fromEntries(analyticsState.countsByEvent),
    countsByRoute: Object.fromEntries(analyticsState.countsByRoute)
  });
});

// Explicit JSON 404 for unknown API routes
app.all('/api/*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `Unknown API endpoint: ${req.method} ${req.path}` }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req: Request, res: Response) => {
      const status = KNOWN_CLIENT_ROUTES.has(req.path) ? 200 : 404;
      res.status(status).sendFile('dist/index.html', { root: '.' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[HIVE-SERVER] Browser client & LLM adapter running at http://localhost:${PORT}`);
    console.log(`[HIVE-SERVER] LLM provider: ${geminiProvider ? 'gemini (API key configured)' : 'deterministic-fallback (no GEMINI_API_KEY)'}`);
  });
}

startServer();
