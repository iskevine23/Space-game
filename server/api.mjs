/**
 * Mission Control HTTP API — runtime-agnostic.
 *
 * Every handler is a plain async function returning { status, body }, so the
 * identical logic serves from Express (server/index.mjs) and from Vercel
 * serverless functions (api/*.mjs). Nothing here touches Node-only APIs.
 *
 * Team play has two transports:
 *   - WebSocket  : low latency, used when a long-lived Node server exists
 *   - HTTP poll  : used on serverless, where sockets cannot be held open
 * Both drive the same authoritative reducer from src/core/room.ts.
 */
import {
  createRoom,
  joinRoom,
  leaveRoom,
  applyAction,
  makeRoomCode,
  dailyChallenge,
  challengeFromCode,
} from './game.bundle.mjs';
import * as store from './store.mjs';

/** A crew member is considered gone after this long without a poll. */
const PRESENCE_TIMEOUT_MS = 30_000;

const ok = (body) => ({ status: 200, body });
const bad = (message, status = 400) => ({ status, body: { error: message } });

const str = (v, n) => String(v ?? '').slice(0, n);

/* ------------------------------------------------------------------ */
/* Health                                                              */
/* ------------------------------------------------------------------ */
export async function health(query = {}) {
  const body = {
    ok: true,
    storage: store.driverName,
    durable: store.isDurable,
    // Tells the client which team transport this deployment can offer.
    transports: process.env.MC_HTTP_ONLY === '1' ? ['http'] : ['ws', 'http'],
  };
  // Opt-in connectivity check: configured is not the same as working.
  if (query.probe === '1') body.probe = await store.probe();
  return ok(body);
}

/* ------------------------------------------------------------------ */
/* Leaderboard                                                         */
/* ------------------------------------------------------------------ */
export async function getLeaderboard(query = {}) {
  const entries = await store.listScores({
    scenario: query.scenario ? str(query.scenario, 32) : undefined,
    difficulty: query.difficulty ? str(query.difficulty, 16) : undefined,
    challenge: query.challenge ? str(query.challenge, 16).toUpperCase() : undefined,
    limit: 50,
  });
  return ok({ entries, storage: store.driverName });
}

export async function postLeaderboard(e) {
  if (!e || typeof e.score !== 'number' || !e.missionName || !e.scenarioId) {
    return bad('invalid entry');
  }
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    missionName: str(e.missionName, 40),
    scenarioId: str(e.scenarioId, 32),
    scenarioName: str(e.scenarioName, 60),
    difficulty: ['cadet', 'engineer', 'director'].includes(e.difficulty) ? e.difficulty : 'engineer',
    score: Math.max(0, Math.min(100, Math.round(e.score))),
    grade: str(e.grade, 2),
    teamSize: Math.max(1, Math.min(4, Number(e.teamSize) || 1)),
    crew: Array.isArray(e.crew) ? e.crew.slice(0, 4).map((c) => str(c, 24)) : [],
    sandbox: Boolean(e.sandbox),
    ...(e.challengeCode ? { challengeCode: str(e.challengeCode, 16).toUpperCase() } : {}),
    at: Date.now(),
  };
  const { entry: saved, rank } = await store.addScore(entry);
  return ok({ ok: true, entry: saved, rank });
}

/* ------------------------------------------------------------------ */
/* Challenges                                                          */
/* ------------------------------------------------------------------ */
export async function getDailyChallenge() {
  const challenge = dailyChallenge();
  const entries = await store.listScores({ challenge: challenge.code, limit: 50 });
  return ok({ challenge, entries });
}

export async function getChallenge(code) {
  const challenge = challengeFromCode(str(code, 24));
  if (!challenge) return bad('That challenge code is not valid.');
  const entries = await store.listScores({ challenge: challenge.code, limit: 50 });
  return ok({ challenge, entries });
}

/* ------------------------------------------------------------------ */
/* Rooms — read-only preview                                           */
/* ------------------------------------------------------------------ */
export async function getRoomInfo(code) {
  const row = await store.getRoom(str(code, 8).toUpperCase());
  if (!row) return bad('Room not found', 404);
  const s = row.state;
  return ok({
    code: s.code,
    players: s.players.map((p) => ({ name: p.name, role: p.role, connected: p.connected })),
    phase: s.phase,
    scenarioId: s.design.scenarioId,
    full: s.players.filter((p) => p.connected).length >= 4,
  });
}

/* ------------------------------------------------------------------ */
/* Rooms — HTTP team transport                                         */
/* ------------------------------------------------------------------ */

/** Mark crew who stopped polling as disconnected, so seats can be reclaimed. */
function reap(state, presence, now, keepId) {
  let next = state;
  let changed = false;
  for (const p of state.players) {
    if (!p.connected || p.id === keepId) continue;
    const seen = presence[p.id] ?? 0;
    if (now - seen > PRESENCE_TIMEOUT_MS) {
      next = leaveRoom(next, p.id);
      changed = true;
    }
  }
  return { state: next, changed };
}

export async function roomCommand(msg) {
  const t = str(msg?.t, 16);
  const playerId = str(msg?.playerId, 40);
  const now = Date.now();

  if (t === 'create') {
    if (!playerId) return bad('playerId is required');
    const challenge = msg.challengeCode ? challengeFromCode(str(msg.challengeCode, 24)) : null;
    if (msg.challengeCode && !challenge) return bad('That challenge code is not valid.');
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = makeRoomCode();
      const state = createRoom({
        code,
        mode: 'team',
        playerId,
        playerName: str(msg.playerName, 24) || 'Commander',
        scenarioId: msg.scenarioId,
        difficulty: msg.difficulty,
        sandbox: Boolean(msg.sandbox),
        design: msg.design,
        challenge,
      });
      try {
        await store.createRoomRow(code, state, { [playerId]: now });
        return ok({ t: 'joined', code, playerId, state, version: 1 });
      } catch (err) {
        if (err?.status !== 409 && !/duplicate|exists/i.test(err?.message ?? '')) throw err;
      }
    }
    return bad('Could not allocate a room code — please try again.', 503);
  }

  const code = str(msg?.code, 8).toUpperCase().trim();
  if (!code) return bad('code is required');
  if (!playerId) return bad('playerId is required');

  if (t === 'join') {
    const existing = await store.getRoom(code);
    if (!existing) return bad(`No mission room named ${code}. Check the code and try again.`, 404);
    const connected = existing.state.players.filter((p) => p.connected).length;
    const returning = existing.state.players.some((p) => p.id === playerId);
    if (!returning && connected >= 4) {
      return bad('That crew is full — a mission team holds four people.');
    }
    const res = await store.mutateRoom(code, (state, presence) => {
      const joined = joinRoom(state, playerId, str(msg.playerName, 24) || 'Specialist');
      return { state: joined, presence: { ...presence, [playerId]: now }, dirty: true };
    }, now);
    if (!res) return bad(`No mission room named ${code}. Check the code and try again.`, 404);
    return ok({ t: 'joined', code, playerId, state: res.state, version: res.version });
  }

  if (t === 'action') {
    const res = await store.mutateRoom(code, (state, presence) => {
      const reaped = reap(state, presence, now, playerId);
      const after = applyAction(reaped.state, { ...msg.action, playerId });
      const accepted = after !== reaped.state;
      const dirty = reaped.changed || accepted;
      return { state: after, presence: { ...presence, [playerId]: now }, dirty, accepted };
    }, now);
    if (!res) return bad('That room no longer exists.', 404);
    return ok({ t: 'state', state: res.state, version: res.version, accepted: res.accepted !== false });
  }

  if (t === 'poll' || t === 'sync') {
    const res = await store.mutateRoom(code, (state, presence) => {
      const seen = presence[playerId] ?? 0;
      const reaped = reap(state, presence, now, playerId);
      let next = reaped.state;
      // A returning crew member reclaiming their seat.
      const me = next.players.find((p) => p.id === playerId);
      if (me && !me.connected) {
        next = joinRoom(next, playerId, me.name);
      }
      // Only write when something actually changed, or the heartbeat is due.
      const dirty = reaped.changed || next !== state || now - seen > 10_000;
      return { state: next, presence: { ...presence, [playerId]: now }, dirty };
    }, now);
    if (!res) return bad('That room no longer exists.', 404);
    return ok({ t: 'state', state: res.state, version: res.version });
  }

  if (t === 'leave') {
    const res = await store.mutateRoom(code, (state, presence) => {
      const next = leaveRoom(state, playerId);
      const rest = { ...presence };
      delete rest[playerId];
      return { state: next, presence: rest, dirty: true };
    }, now);
    return ok({ t: 'left', state: res?.state ?? null });
  }

  return bad(`Unknown command: ${t}`);
}

/* ------------------------------------------------------------------ */
/* Router — used by the serverless catch-all                           */
/* ------------------------------------------------------------------ */
export async function route(method, pathname, query, body) {
  const p = pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  if (method === 'GET') {
    if (p === '/health') return health(query);
    if (p === '/leaderboard') return getLeaderboard(query);
    if (p === '/challenge/daily') return getDailyChallenge();
    if (p.startsWith('/challenge/')) return getChallenge(decodeURIComponent(p.slice(11)));
    if (p.startsWith('/rooms/')) return getRoomInfo(decodeURIComponent(p.slice(7)));
  }
  if (method === 'POST') {
    if (p === '/leaderboard') return postLeaderboard(body);
    if (p === '/room') return roomCommand(body);
  }
  return bad('Not found', 404);
}