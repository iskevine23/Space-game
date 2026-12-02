/**
 * Mission Control server.
 *  - serves the built client
 *  - runs authoritative team rooms over WebSocket (up to 4 players)
 *  - keeps a shared leaderboard on disk
 *
 * Solo play never touches this server: the browser runs the identical game core.
 */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import {
  createRoom,
  joinRoom,
  leaveRoom,
  applyAction,
  makeRoomCode,
  systemMessage,
  dailyChallenge,
  challengeFromCode,
} from './game.bundle.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = path.join(ROOT, '.data');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

/* ------------------------------------------------------------------ */
/* Leaderboard persistence                                             */
/* ------------------------------------------------------------------ */
fs.mkdirSync(DATA_DIR, { recursive: true });
let leaderboard = [];
try {
  leaderboard = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
  if (!Array.isArray(leaderboard)) leaderboard = [];
} catch {
  leaderboard = [];
}
let saveTimer = null;
function persistLeaderboard() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(LB_FILE, JSON.stringify(leaderboard.slice(0, 400), null, 1), () => {});
  }, 400);
}

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */
/** @type {Map<string, {state: any, sockets: Map<string, any>, touched: number}>} */
const rooms = new Map();

function newCode() {
  let code = makeRoomCode();
  let guard = 0;
  while (rooms.has(code) && guard++ < 50) code = makeRoomCode();
  return code;
}

function broadcast(code) {
  const room = rooms.get(code);
  if (!room) return;
  const payload = JSON.stringify({ t: 'state', state: room.state });
  for (const ws of room.sockets.values()) {
    if (ws.readyState === 1) ws.send(payload);
  }
}

function touch(code) {
  const room = rooms.get(code);
  if (room) room.touched = Date.now();
}

setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 60 * 6;
  for (const [code, room] of rooms) {
    if (room.touched < cutoff && room.sockets.size === 0) rooms.delete(code);
  }
}, 1000 * 60 * 10).unref?.();

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */
const app = express();
app.use(express.json({ limit: '256kb' }));
app.disable('x-powered-by');

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.sockets.size, 0) });
});

app.get('/api/leaderboard', (req, res) => {
  const { scenario, difficulty, challenge } = req.query;
  let list = leaderboard;
  if (scenario) list = list.filter((e) => e.scenarioId === scenario);
  if (difficulty) list = list.filter((e) => e.difficulty === difficulty);
  if (challenge) list = list.filter((e) => e.challengeCode === String(challenge).toUpperCase());
  res.json({ entries: list.slice(0, 50) });
});

/* ---- competitive challenges ----------------------------------------
   Challenge codes are self-describing (scenario + difficulty + seed), so
   playing one needs no server state; only the scores are stored.        */
app.get('/api/challenge/daily', (_req, res) => {
  const challenge = dailyChallenge();
  res.json({ challenge, entries: entriesForChallenge(challenge.code) });
});

app.get('/api/challenge/:code', (req, res) => {
  const challenge = challengeFromCode(String(req.params.code));
  if (!challenge) return res.status(400).json({ error: 'That challenge code is not valid.' });
  res.json({ challenge, entries: entriesForChallenge(challenge.code) });
});

function entriesForChallenge(code) {
  return leaderboard
    .filter((e) => e.challengeCode === code)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, 50);
}

app.post('/api/leaderboard', (req, res) => {
  const e = req.body;
  if (!e || typeof e.score !== 'number' || !e.missionName || !e.scenarioId) {
    return res.status(400).json({ error: 'invalid entry' });
  }
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    missionName: String(e.missionName).slice(0, 40),
    scenarioId: String(e.scenarioId).slice(0, 32),
    scenarioName: String(e.scenarioName ?? '').slice(0, 60),
    difficulty: ['cadet', 'engineer', 'director'].includes(e.difficulty) ? e.difficulty : 'engineer',
    score: Math.max(0, Math.min(100, Math.round(e.score))),
    grade: String(e.grade ?? '').slice(0, 2),
    teamSize: Math.max(1, Math.min(4, Number(e.teamSize) || 1)),
    crew: Array.isArray(e.crew) ? e.crew.slice(0, 4).map((c) => String(c).slice(0, 24)) : [],
    sandbox: Boolean(e.sandbox),
    challengeCode: e.challengeCode ? String(e.challengeCode).toUpperCase().slice(0, 16) : undefined,
    at: Date.now(),
  };
  leaderboard = [entry, ...leaderboard].sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 400);
  persistLeaderboard();
  res.json({ ok: true, entry, rank: leaderboard.findIndex((x) => x.id === entry.id) + 1 });
});

app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.get(String(req.params.code).toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json({
    code: room.state.code,
    players: room.state.players.map((p) => ({ name: p.name, role: p.role, connected: p.connected })),
    phase: room.state.phase,
    scenarioId: room.state.design.scenarioId,
    full: room.state.players.filter((p) => p.connected).length >= 4,
  });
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
/* WebSocket                                                           */
/* ------------------------------------------------------------------ */
const wss = new WebSocketServer({ server, path: '/ws' });

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

wss.on('connection', (ws) => {
  ws.meta = { code: null, playerId: null };
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return send(ws, { t: 'error', message: 'Malformed message' });
    }

    try {
      switch (msg.t) {
        case 'create': {
          const code = newCode();
          const playerId = String(msg.playerId || '').slice(0, 40) || `p-${Math.random().toString(36).slice(2, 10)}`;
          const state = createRoom({
            code,
            mode: 'team',
            playerId,
            playerName: String(msg.playerName || 'Commander').slice(0, 24),
            scenarioId: msg.scenarioId,
            difficulty: msg.difficulty,
            sandbox: Boolean(msg.sandbox),
            design: msg.design,
            challenge: msg.challengeCode ? challengeFromCode(String(msg.challengeCode)) : null,
          });
          rooms.set(code, { state, sockets: new Map([[playerId, ws]]), touched: Date.now() });
          ws.meta = { code, playerId };
          send(ws, { t: 'joined', code, playerId, state });
          break;
        }

        case 'join': {
          const code = String(msg.code || '').toUpperCase().trim();
          const room = rooms.get(code);
          if (!room) return send(ws, { t: 'error', message: `No mission room named ${code}. Check the code and try again.` });
          const playerId = String(msg.playerId || '').slice(0, 40) || `p-${Math.random().toString(36).slice(2, 10)}`;
          const connected = room.state.players.filter((p) => p.connected).length;
          const returning = room.state.players.some((p) => p.id === playerId);
          if (!returning && connected >= 4) {
            return send(ws, { t: 'error', message: 'That crew is full — a mission team holds four people.' });
          }
          room.state = joinRoom(room.state, playerId, String(msg.playerName || 'Specialist').slice(0, 24));
          room.sockets.set(playerId, ws);
          ws.meta = { code, playerId };
          touch(code);
          send(ws, { t: 'joined', code, playerId, state: room.state });
          broadcast(code);
          break;
        }

        case 'action': {
          const { code, playerId } = ws.meta;
          if (!code || !rooms.has(code)) return send(ws, { t: 'error', message: 'Not in a room' });
          const room = rooms.get(code);
          const before = room.state;
          const after = applyAction(room.state, { ...msg.action, playerId });
          if (after !== before) {
            room.state = after;
            touch(code);
            broadcast(code);
          }
          break;
        }

        case 'sync': {
          const { code } = ws.meta;
          if (code && rooms.has(code)) send(ws, { t: 'state', state: rooms.get(code).state });
          break;
        }

        case 'leave': {
          const { code, playerId } = ws.meta;
          if (code && rooms.has(code)) {
            const room = rooms.get(code);
            room.state = leaveRoom(room.state, playerId);
            room.sockets.delete(playerId);
            broadcast(code);
          }
          ws.meta = { code: null, playerId: null };
          break;
        }

        case 'ping':
          send(ws, { t: 'pong', at: Date.now() });
          break;

        default:
          send(ws, { t: 'error', message: `Unknown message type: ${msg.t}` });
      }
    } catch (err) {
      console.error('[ws] handler error', err);
      send(ws, { t: 'error', message: 'Server could not apply that action.' });
    }
  });

  ws.on('close', () => {
    const { code, playerId } = ws.meta;
    if (!code || !rooms.has(code)) return;
    const room = rooms.get(code);
    if (room.sockets.get(playerId) === ws) {
      room.sockets.delete(playerId);
      room.state = leaveRoom(room.state, playerId);
      touch(code);
      broadcast(code);
    }
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`\n  MISSION CONTROL`);
  console.log(`  ▸ http://${HOST}:${PORT}  (team rooms + leaderboard + client)`);
  console.log(`  ▸ websocket path /ws`);
  console.log(`  ▸ client build: ${fs.existsSync(DIST) ? 'found' : 'MISSING — run npm run build'}\n`);
});
