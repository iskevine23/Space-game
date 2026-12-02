/**
 * Mission Control server (long-lived Node host).
 *  - serves the built client
 *  - runs authoritative team rooms over WebSocket, with an HTTP fallback
 *  - shared leaderboard via server/store.mjs (Supabase when configured)
 *
 * HTTP routes delegate to server/api.mjs — the same handlers Vercel runs — so
 * behaviour is identical wherever the game is deployed. WebSocket is a latency
 * optimisation on top: both transports read and write the same room store.
 *
 * Solo play never touches this server: the browser runs the identical game core.
 */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { route, roomCommand } from './api.mjs';
import { driverName, isDurable, pruneRooms } from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

/* ------------------------------------------------------------------ */
/* HTTP — shared handlers                                              */
/* ------------------------------------------------------------------ */
const app = express();
app.use(express.json({ limit: '256kb' }));
app.disable('x-powered-by');

app.all('/api/*', async (req, res) => {
  try {
    const { status, body } = await route(req.method, req.path, req.query, req.body ?? {});
    res.status(status).json(body);
  } catch (err) {
    console.error('[api]', err);
    res.status(500).json({ error: 'Mission control hit an unexpected error. Please try again.' });
  }
});

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h', etag: true }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) =>
    res.status(200).send('<pre>Mission Control: client not built yet. Run `npm run build`.</pre>'),
  );
}

const server = http.createServer(app);

/* ------------------------------------------------------------------ */
/* WebSocket — same room store, pushed instead of polled               */
/* ------------------------------------------------------------------ */
const wss = new WebSocketServer({ server, path: '/ws' });

/** code -> Map<playerId, ws> */
const subscribers = new Map();

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(code, state) {
  const subs = subscribers.get(code);
  if (!subs || !state) return;
  const payload = JSON.stringify({ t: 'state', state });
  for (const ws of subs.values()) if (ws.readyState === 1) ws.send(payload);
}

function unsubscribe(code, playerId, ws) {
  const subs = subscribers.get(code);
  if (!subs) return;
  if (subs.get(playerId) === ws) subs.delete(playerId);
  if (subs.size === 0) subscribers.delete(code);
}

wss.on('connection', (ws) => {
  ws.meta = { code: null, playerId: null };
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return send(ws, { t: 'error', message: 'Malformed message' });
    }

    try {
      if (msg.t === 'ping') return send(ws, { t: 'pong', at: Date.now() });

      // Leave is scoped to the socket's own room, never a client-supplied code.
      if (msg.t === 'leave') {
        const { code, playerId } = ws.meta;
        if (code) {
          const res = await roomCommand({ t: 'leave', code, playerId });
          unsubscribe(code, playerId, ws);
          broadcast(code, res.body?.state);
        }
        ws.meta = { code: null, playerId: null };
        return;
      }

      const scoped =
        msg.t === 'action' || msg.t === 'sync' || msg.t === 'poll'
          ? { ...msg, code: ws.meta.code, playerId: ws.meta.playerId }
          : msg;

      if (!scoped.playerId) return send(ws, { t: 'error', message: 'playerId is required' });

      const result = await roomCommand(scoped);
      if (result.status !== 200) {
        return send(ws, { t: 'error', message: result.body?.error ?? 'Request failed' });
      }

      if (result.body.t === 'joined') {
        ws.meta = { code: result.body.code, playerId: result.body.playerId };
        if (!subscribers.has(result.body.code)) subscribers.set(result.body.code, new Map());
        subscribers.get(result.body.code).set(result.body.playerId, ws);
        send(ws, result.body);
        broadcast(result.body.code, result.body.state);
      } else {
        send(ws, result.body);
        if (ws.meta.code) broadcast(ws.meta.code, result.body.state);
      }
    } catch (err) {
      console.error('[ws] handler error', err);
      send(ws, { t: 'error', message: 'Server could not apply that action.' });
    }
  });

  ws.on('close', async () => {
    const { code, playerId } = ws.meta;
    if (!code) return;
    unsubscribe(code, playerId, ws);
    try {
      const res = await roomCommand({ t: 'leave', code, playerId });
      broadcast(code, res.body?.state);
    } catch (err) {
      console.error('[ws] close error', err);
    }
  });
});

// Liveness probe, and keep WebSocket crew marked present so the HTTP
// reaper (which times out silent pollers) never drops a live socket.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
    const { code, playerId } = ws.meta ?? {};
    if (code && playerId) {
      roomCommand({ t: 'poll', code, playerId }).catch(() => {});
    }
  }
}, 20000).unref?.();

setInterval(() => void pruneRooms(), 1000 * 60 * 10).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`\n  MISSION CONTROL`);
  console.log(`  ▸ http://${HOST}:${PORT}  (team rooms + leaderboard + client)`);
  console.log(`  ▸ transports: websocket + http poll`);
  console.log(`  ▸ storage: ${driverName}${isDurable ? ' (durable)' : ' (local file)'}`);
  console.log(`  ▸ client build: ${fs.existsSync(DIST) ? 'found' : 'MISSING — run npm run build'}\n`);
});