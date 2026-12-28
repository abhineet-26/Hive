import {
  BridgeCommandName,
  BridgeCommandResult,
  BridgeConnectionStatus,
  BridgeControlCommand,
  BridgeSnapshot,
  DEFAULT_WS_URL,
  PROTOCOL_VERSION,
  isValidBridgeSnapshot,
  isValidCommandResult
} from '../types/protocol';

type SnapshotListener = (snapshot: BridgeSnapshot) => void;
type StatusListener = (status: BridgeConnectionStatus) => void;
type CommandResultListener = (result: BridgeCommandResult) => void;

interface PendingRequest {
  resolve: (result: BridgeCommandResult) => void;
  timer: ReturnType<typeof setTimeout>;
  command: string;
}

const STALE_AFTER_MS = 2000;
const COMMAND_TIMEOUT_MS = 5000;

export class HiveBridgeClient {
  private ws: WebSocket | null = null;
  private url: string;
  private status: BridgeConnectionStatus = 'disconnected';
  private shouldReconnect = false;
  private reconnectDelayMs = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private staleCheckTimer: ReturnType<typeof setInterval> | null = null;
  private lastSnapshotTime = 0;

  private snapshotListeners = new Set<SnapshotListener>();
  private statusListeners = new Set<StatusListener>();
  private resultListeners = new Set<CommandResultListener>();
  private pending = new Map<string, PendingRequest>();

  constructor(url?: string) {
    const envUrl = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_HIVE_WS_URL) as string | undefined;
    this.url = url || envUrl || DEFAULT_WS_URL;
  }

  public getStatus(): BridgeConnectionStatus {
    return this.status;
  }

  public getUrl(): string {
    return this.url;
  }

  public onSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    return () => this.snapshotListeners.delete(listener);
  }

  public onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => this.statusListeners.delete(listener);
  }

  public onCommandResult(listener: CommandResultListener): () => void {
    this.resultListeners.add(listener);
    return () => this.resultListeners.delete(listener);
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.shouldReconnect = true;
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(this.url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.reconnectDelayMs = 1000;
        this.lastSnapshotTime = Date.now();
        this.setStatus('connected');
        this.startStaleMonitor();
        // Request an immediate initial snapshot
        void this.sendCommand('get_status', {});
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws || typeof event.data !== 'string') return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          return;
        }

        if (isValidBridgeSnapshot(parsed)) {
          this.lastSnapshotTime = Date.now();
          if (this.status !== 'connected') {
            this.setStatus('connected');
          }
          this.snapshotListeners.forEach((fn) => fn(parsed));
        } else if (isValidCommandResult(parsed)) {
          const req = this.pending.get(parsed.requestId);
          if (req) {
            clearTimeout(req.timer);
            this.pending.delete(parsed.requestId);
            req.resolve(parsed);
          }
          this.resultListeners.forEach((fn) => fn(parsed));
        }
      };

      ws.onerror = () => {
        // Close event handles reconnect cleanly
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.stopStaleMonitor();
        this.failPendingRequests('Connection closed');
        this.setStatus('disconnected');
        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.setStatus('disconnected');
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    }
  }

  public disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopStaleMonitor();
    this.failPendingRequests('Client disconnected');
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.close();
    }
    this.setStatus('disconnected');
  }

  public sendCommand(
    command: BridgeCommandName,
    payload: Record<string, unknown> = {}
  ): Promise<BridgeCommandResult> {
    const requestId = `req-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve({
        version: PROTOCOL_VERSION,
        type: 'command_result',
        requestId,
        command,
        status: 'rejected',
        error: {
          code: 'NOT_CONNECTED',
          message: 'C++ bridge WebSocket is not connected'
        }
      });
    }

    const envelope: BridgeControlCommand = {
      version: PROTOCOL_VERSION,
      type: 'control_command',
      requestId,
      command,
      payload
    };

    return new Promise<BridgeCommandResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        resolve({
          version: PROTOCOL_VERSION,
          type: 'command_result',
          requestId,
          command,
          status: 'rejected',
          error: {
            code: 'TIMEOUT',
            message: `Timed out waiting for command_result (${COMMAND_TIMEOUT_MS}ms)`
          }
        });
      }, COMMAND_TIMEOUT_MS);

      this.pending.set(requestId, { resolve, timer, command });
      this.ws!.send(JSON.stringify(envelope));
    });
  }

  private setStatus(next: BridgeConnectionStatus) {
    if (this.status === next) return;
    this.status = next;
    this.statusListeners.forEach((fn) => fn(next));
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(5000, this.reconnectDelayMs + 1000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private startStaleMonitor() {
    this.stopStaleMonitor();
    this.staleCheckTimer = setInterval(() => {
      if (this.status === 'connected' && Date.now() - this.lastSnapshotTime > STALE_AFTER_MS) {
        this.setStatus('stale');
      }
    }, 500);
  }

  private stopStaleMonitor() {
    if (this.staleCheckTimer) {
      clearInterval(this.staleCheckTimer);
      this.staleCheckTimer = null;
    }
  }

  private failPendingRequests(message: string) {
    this.pending.forEach((req, requestId) => {
      clearTimeout(req.timer);
      req.resolve({
        version: PROTOCOL_VERSION,
        type: 'command_result',
        requestId,
        command: req.command,
        status: 'rejected',
        error: { code: 'DISCONNECTED', message }
      });
    });
    this.pending.clear();
  }
}

export const hiveBridgeClient = new HiveBridgeClient();
