import type { Action, RoomState } from '../core/types';

type Status = 'offline' | 'connecting' | 'online' | 'error';

interface Transport {
  create(payload: Record<string, unknown>): Promise<RoomState>;
  join(payload: Record<string, unknown>): Promise<RoomState>;
  action(action: Action): void;
  leave(): void;
  close(): void;
  onState: (state: RoomState) => void;
  onStatus: (status: Status, error?: string) => void;
}

/* ================================================================== */
/* WebSocket transport — used when a long-lived Node server is present */
/* ================================================================== */
class WsTransport implements Transport {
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
        if (this.closed) return;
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

  private request(t: 'create' | 'join', payload: Record<string, unknown>): Promise<RoomState> {
    this.lastRequest = { t, payload };
    return this.connect().then(
      () =>
        new Promise<RoomState>((resolve, reject) => {
          this.pending = resolve;
          this.reject = reject;
          this.send({ t, ...payload });
          window.setTimeout(() => {
            if (this.pending === resolve) {
              this.pending = null;
              this.reject = null;
              reject(new Error('The mission server did not respond.'));
            }
          }, 9000);
        }),
    );
  }

  create(payload: Record<string, unknown>) {
    return this.request('create', payload);
  }
  join(payload: Record<string, unknown>) {
    return this.request('join', payload);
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

/* ================================================================== */
/* HTTP transport — works on serverless, where sockets cannot be held  */
/* ================================================================== */
const POLL_MS = 1200;

class HttpTransport implements Transport {
  private code: string | null = null;
  private playerId = '';
  private playerName = '';
  private timer: number | null = null;
  private closed = false;
  private revision = -1;
  private failures = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private polling = false;

  onState: (state: RoomState) => void = () => {};
  onStatus: (status: Status, error?: string) => void = () => {};

  private async post(msg: Record<string, unknown>): Promise<any> {
    const res = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(msg),
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      /* non-JSON error page */
    }
    if (!res.ok) throw new Error(data?.error || `Mission server returned ${res.status}.`);
    return data;
  }

  /**
   * Deduplicate on the store's monotonic `version`, not `state.revision`:
   * some actions (e.g. renaming a crew member) intentionally leave the design
   * revision alone, and keying off revision would silently drop those updates.
   */
  private accept(state: RoomState, version?: number) {
    if (!state) return;
    this.code = state.code;
    const key = version ?? state.revision;
    if (key !== this.revision) {
      this.revision = key;
      this.onState(state);
    }
  }

  private startPolling() {
    if (this.timer != null || this.closed) return;
    const tick = async () => {
      this.timer = null;
      if (this.closed || !this.code || this.polling) return;
      this.polling = true;
      try {
        const data = await this.post({ t: 'poll', code: this.code, playerId: this.playerId });
        this.failures = 0;
        this.onStatus('online');
        this.accept(data.state as RoomState, data.version);
      } catch (e) {
        this.failures++;
        if (this.failures >= 3) {
          this.onStatus('error', 'Connection to mission control lost. Retrying…');
        }
        if (this.failures === 1) this.onStatus('online', (e as Error).message);
      } finally {
        this.polling = false;
        if (!this.closed) {
          this.timer = window.setTimeout(tick, Math.min(POLL_MS * Math.max(1, this.failures), 6000));
        }
      }
    };
    this.timer = window.setTimeout(tick, POLL_MS);
  }

  private async begin(t: 'create' | 'join', payload: Record<string, unknown>): Promise<RoomState> {
    this.onStatus('connecting');
    this.playerId = String(payload.playerId ?? '');
    this.playerName = String(payload.playerName ?? '');
    try {
      const data = await this.post({ t, ...payload });
      this.onStatus('online');
      this.accept(data.state as RoomState, data.version);
      this.startPolling();
      return data.state as RoomState;
    } catch (e) {
      this.onStatus('error', (e as Error).message);
      throw e;
    }
  }

  create(payload: Record<string, unknown>) {
    return this.begin('create', payload);
  }
  join(payload: Record<string, unknown>) {
    return this.begin('join', payload);
  }

  action(action: Action) {
    if (!this.code) return;
    // Serialise so two quick clicks cannot arrive out of order.
    this.chain = this.chain
      .then(() =>
        this.post({ t: 'action', code: this.code, playerId: this.playerId, action }),
      )
      .then((data: any) => {
        this.failures = 0;
        if (data.accepted === false) {
          this.onStatus('online', 'Change not applied. Check that your crew role owns this area, then try again.');
          return;
        }
        this.accept(data.state as RoomState, data.version);
      })
      .catch((e: Error) => this.onStatus('online', e.message));
  }

  leave() {
    const code = this.code;
    this.code = null;
    if (this.timer != null) clearTimeout(this.timer);
    this.timer = null;
    if (code) {
      void this.post({ t: 'leave', code, playerId: this.playerId }).catch(() => {});
    }
  }

  close() {
    this.closed = true;
    if (this.timer != null) clearTimeout(this.timer);
    this.timer = null;
    this.onStatus('offline');
  }
}

/* ================================================================== */
/* Facade — picks a transport once, then delegates                     */
/* ================================================================== */

let cachedKind: 'ws' | 'http' | null = null;

/**
 * Serverless hosts (Vercel) cannot hold a WebSocket open, so the server
 * advertises which transports it supports. `?transport=http` forces the
 * serverless path, which is how it is exercised in tests.
 */
async function pickTransport(): Promise<'ws' | 'http'> {
  try {
    const forced = new URLSearchParams(location.search).get('transport');
    if (forced === 'http') return 'http';
    if (forced === 'ws') return 'ws';
  } catch {
    /* ignore */
  }
  if (cachedKind) return cachedKind;
  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const data = await res.json();
      const list: string[] = Array.isArray(data.transports) ? data.transports : [];
      cachedKind = list.includes('ws') ? 'ws' : 'http';
      return cachedKind;
    }
  } catch {
    /* fall through */
  }
  cachedKind = 'ws';
  return cachedKind;
}

/** Test helper: forget the negotiated transport. */
export function resetTransportCache() {
  cachedKind = null;
}

/**
 * Team-room client. Uses a WebSocket when the host supports it and falls back
 * to HTTP polling on serverless. All URLs are relative, so it works through the
 * preview proxy, a Vercel domain, or localhost with no configuration.
 */
export class NetClient implements Transport {
  private impl: Transport | null = null;
  private closed = false;

  onState: (state: RoomState) => void = () => {};
  onStatus: (status: Status, error?: string) => void = () => {};

  private async ready(): Promise<Transport> {
    if (this.impl) return this.impl;
    const kind = await pickTransport();
    if (this.closed) throw new Error('Client closed.');
    const impl: Transport = kind === 'http' ? new HttpTransport() : new WsTransport();
    impl.onState = (s) => this.onState(s);
    impl.onStatus = (st, err) => this.onStatus(st, err);
    this.impl = impl;
    return impl;
  }

  async create(payload: Record<string, unknown>): Promise<RoomState> {
    return (await this.ready()).create(payload);
  }
  async join(payload: Record<string, unknown>): Promise<RoomState> {
    return (await this.ready()).join(payload);
  }
  action(action: Action) {
    void this.ready().then((impl) => impl.action(action)).catch(() => {});
  }
  leave() {
    this.impl?.leave();
  }
  close() {
    this.closed = true;
    this.impl?.close();
    this.impl = null;
    this.onStatus('offline');
  }
}