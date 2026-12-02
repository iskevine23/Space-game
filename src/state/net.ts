import type { Action, RoomState } from '../core/types';

type Status = 'offline' | 'connecting' | 'online' | 'error';

/**
 * Thin WebSocket client for team rooms. Uses a relative URL so it works through
 * the preview proxy, a custom domain, or localhost without any configuration.
 */
export class NetClient {
  private ws: WebSocket | null = null;
  private pending: ((state: RoomState) => void) | null = null;
  private reject: ((err: Error) => void) | null = null;
  private queue: string[] = [];
  private closed = false;
  private retryTimer: number | null = null;
  private lastRequest: { t: 'create' | 'join'; payload: Record<string, unknown> } | null = null;
  private roomCode: string | null = null;

  onState: (state: RoomState) => void = () => {};
  onStatus: (status: Status, error?: string) => void = () => {};

  private url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  private connect(): Promise<void> {
    this.onStatus('connecting');
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url());
      this.ws = ws;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Could not reach the mission server. Team play needs the server running.'));
          try {
            ws.close();
          } catch {
            /* ignore */
          }
        }
      }, 9000);

      ws.onopen = () => {
        settled = true;
        clearTimeout(timer);
        this.onStatus('online');
        for (const q of this.queue.splice(0)) ws.send(q);
        resolve();
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('WebSocket connection failed.'));
        }
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.closed) return;
        this.onStatus('error', 'Connection to mission control lost. Reconnecting…');
        if (!settled) {
          settled = true;
          reject(new Error('Connection closed before joining a room.'));
        }
        this.scheduleRetry();
      };
      ws.onmessage = (ev) => {
        let msg: any;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.t === 'joined' || msg.t === 'state') {
          if (msg.state?.code) this.roomCode = msg.state.code;
          if (this.pending) {
            this.pending(msg.state as RoomState);
            this.pending = null;
            this.reject = null;
          } else {
            this.onState(msg.state as RoomState);
          }
        } else if (msg.t === 'error') {
          if (this.reject) {
            this.reject(new Error(msg.message));
            this.reject = null;
            this.pending = null;
          } else {
            this.onStatus('online', msg.message);
          }
        }
      };
    });
  }

  private scheduleRetry() {
    if (this.closed || this.retryTimer != null) return;
    this.retryTimer = window.setTimeout(async () => {
      this.retryTimer = null;
      if (this.closed || !this.lastRequest) return;
      try {
        await this.connect();
        // Always rejoin the room we already know about — never create a second one.
        if (this.roomCode) {
          this.send({
            t: 'join',
            code: this.roomCode,
            playerId: this.lastRequest.payload.playerId,
            playerName: this.lastRequest.payload.playerName,
          });
        } else {
          this.send(this.lastRequest);
        }
      } catch {
        this.scheduleRetry();
      }
    }, 2500);
  }

  private send(msg: Record<string, unknown>) {
    const raw = JSON.stringify(msg);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(raw);
    else this.queue.push(raw);
  }

  async create(payload: Record<string, unknown>): Promise<RoomState> {
    this.lastRequest = { t: 'create', payload };
    await this.connect();
    return new Promise<RoomState>((resolve, reject) => {
      this.pending = resolve;
      this.reject = reject;
      this.send({ t: 'create', ...payload });
      window.setTimeout(() => {
        if (this.pending === resolve) {
          this.pending = null;
          this.reject = null;
          reject(new Error('The mission server did not respond.'));
        }
      }, 9000);
    });
  }

  async join(payload: Record<string, unknown>): Promise<RoomState> {
    this.lastRequest = { t: 'join', payload };
    await this.connect();
    return new Promise<RoomState>((resolve, reject) => {
      this.pending = resolve;
      this.reject = reject;
      this.send({ t: 'join', ...payload });
      window.setTimeout(() => {
        if (this.pending === resolve) {
          this.pending = null;
          this.reject = null;
          reject(new Error('The mission server did not respond.'));
        }
      }, 9000);
    });
  }

  action(action: Action) {
    this.send({ t: 'action', action });
  }

  leave() {
    this.send({ t: 'leave' });
    this.lastRequest = null;
    this.roomCode = null;
  }

  close() {
    this.closed = true;
    if (this.retryTimer != null) clearTimeout(this.retryTimer);
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
    this.ws = null;
    this.onStatus('offline');
  }
}
