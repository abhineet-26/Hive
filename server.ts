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

app.use(express.json());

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

  const result = await planMissionWithAdapter(
    prompt || '',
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

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[HIVE-SERVER] Browser client & LLM adapter running at http://localhost:${PORT}`);
    console.log(`[HIVE-SERVER] LLM provider: ${geminiProvider ? 'gemini (API key configured)' : 'deterministic-fallback (no GEMINI_API_KEY)'}`);
  });
}

startServer();
