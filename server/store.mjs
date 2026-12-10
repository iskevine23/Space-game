/**
 * Mission Control storage.
 *
 * Two interchangeable drivers behind one interface:
 *   - supabase : durable, shared across every visitor (used on Vercel)
 *   - file     : leaderboard on disk + rooms in memory (local dev / offline)
 *
 * The driver is chosen from the environment, so the exact same API handlers
 * run on a laptop, in the Arena preview, and in a Vercel serverless function.
 *
 * Supabase is reached over PostgREST with fetch, which keeps this module
 * dependency-free and usable in both Node and the serverless runtime.
 * Game tables live in their own `mission_control` schema, never in `public`.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = 'mission_control';
const BASE = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';

export const driverName = BASE && KEY ? 'supabase' : 'file';
export const isDurable = driverName === 'supabase';

/* ================================================================== */
/* Supabase driver                                                     */
/* ================================================================== */

async function sb(pathname, { method = 'GET', body, profile = 'Accept-Profile', extra = {} } = {}) {
  const res = await fetch(`${BASE}/rest/v1/${pathname}`, {
    method,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      [profile]: SCHEMA,
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Supabase ${method} ${pathname} → ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const rowToEntry = (r) => ({
  id: r.id,
  missionName: r.mission_name,
  scenarioId: r.scenario_id,
  scenarioName: r.scenario_name,
  difficulty: r.difficulty,
  score: r.score,
  grade: r.grade,
  teamSize: r.team_size,
  crew: r.crew ?? [],
  sandbox: r.sandbox,
  ...(r.challenge_code ? { challengeCode: r.challenge_code } : {}),
  at: Number(r.at),
});

const entryToRow = (e) => ({
  id: e.id,
  mission_name: e.missionName,
  scenario_id: e.scenarioId,
  scenario_name: e.scenarioName,
  difficulty: e.difficulty,
  score: e.score,
  grade: e.grade,
  team_size: e.teamSize,
  crew: e.crew,
  sandbox: e.sandbox,
  challenge_code: e.challengeCode ?? null,
  at: e.at,
});

async function sbListScores({ scenario, difficulty, challenge, limit = 50 }) {
  const q = new URLSearchParams();
  q.set('select', '*');
  if (scenario) q.set('scenario_id', `eq.${scenario}`);
  if (difficulty) q.set('difficulty', `eq.${difficulty}`);
  if (challenge) q.set('challenge_code', `eq.${challenge}`);
  // Challenge standings break ties by who got there first; the global board
  // shows the most recent flight first.
  q.set('order', challenge ? 'score.desc,at.asc' : 'score.desc,at.desc');
  q.set('limit', String(limit));
  const rows = await sb(`scores?${q}`);
  return (rows ?? []).map(rowToEntry);
}

async function sbAddScore(entry) {
  const rows = await sb('scores', {
    method: 'POST',
    body: entryToRow(entry),
    profile: 'Content-Profile',
    extra: { Prefer: 'return=representation' },
  });
  const all = await sb('scores?select=id,score,at&order=score.desc,at.desc&limit=400');
  const rank = (all ?? []).findIndex((r) => r.id === entry.id) + 1;
  return { entry: rows?.[0] ? rowToEntry(rows[0]) : entry, rank: rank || 1 };
}

async function sbGetRoom(code) {
  const rows = await sb(`rooms?code=eq.${encodeURIComponent(code)}&select=*`);
  const r = rows?.[0];
  if (!r) return null;
  return { state: r.state, presence: r.presence ?? {}, version: Number(r.version) };
}

async function sbCreateRoom(code, state, presence) {
  await sb('rooms', {
    method: 'POST',
    body: { code, state, presence, version: 1 },
    profile: 'Content-Profile',
  });
  return { state, presence, version: 1 };
}

/** Compare-and-swap: the version guard makes concurrent crew edits safe. */
async function sbCasRoom(code, version, state, presence) {
  const rows = await sb(`rooms?code=eq.${encodeURIComponent(code)}&version=eq.${version}`, {
    method: 'PATCH',
    body: { state, presence, version: version + 1, updated_at: new Date().toISOString() },
    profile: 'Content-Profile',
    extra: { Prefer: 'return=representation' },
  });
  return Array.isArray(rows) && rows.length > 0;
}

/* ================================================================== */
/* File / memory driver                                                */
/* ================================================================== */

const DATA_DIR = process.env.MC_DATA_DIR || path.join(process.cwd(), '.data');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');

let memScores = null;
const memRooms = new Map();

function fileScores() {
  if (memScores) return memScores;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const parsed = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    memScores = Array.isArray(parsed) ? parsed : [];
  } catch {
    memScores = [];
  }
  return memScores;
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFile(LB_FILE, JSON.stringify(fileScores().slice(0, 400), null, 1), () => {});
    } catch {
      /* read-only filesystem — memory still serves this process */
    }
  }, 300);
}

function fileListScores({ scenario, difficulty, challenge, limit = 50 }) {
  let list = fileScores();
  if (scenario) list = list.filter((e) => e.scenarioId === scenario);
  if (difficulty) list = list.filter((e) => e.difficulty === difficulty);
  if (challenge) list = list.filter((e) => e.challengeCode === challenge);
  list = [...list].sort((a, b) =>
    challenge ? b.score - a.score || a.at - b.at : b.score - a.score || b.at - a.at,
  );
  return list.slice(0, limit);
}

/* ================================================================== */
/* Public interface                                                    */
/* ================================================================== */

export async function listScores(opts = {}) {
  if (isDurable) return sbListScores(opts);
  return fileListScores(opts);
}

/**
 * Connectivity self-check for /api/health?probe=1. Reports whether the durable
 * driver can actually reach its schema, which is the difference between
 * "configured" and "working".
 */
export async function probe() {
  if (!isDurable) return { driver: driverName, reachable: true, detail: 'local file driver' };
  try {
    const rows = await sb('scores?select=id&limit=1');
    return { driver: driverName, reachable: true, detail: `read ok (${rows?.length ?? 0} rows sampled)` };
  } catch (err) {
    return { driver: driverName, reachable: false, status: err.status ?? null, detail: String(err.message).slice(0, 400) };
  }
}

export async function addScore(entry) {
  if (isDurable) return sbAddScore(entry);
  const list = fileScores();
  memScores = [entry, ...list].sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 400);
  persist();
  return { entry, rank: memScores.findIndex((e) => e.id === entry.id) + 1 };
}

export async function getRoom(code) {
  if (isDurable) return sbGetRoom(code);
  return memRooms.get(code) ?? null;
}

export async function createRoomRow(code, state, presence) {
  if (isDurable) return sbCreateRoom(code, state, presence);
  if (memRooms.has(code)) throw Object.assign(new Error('exists'), { status: 409 });
  const row = { state, presence, version: 1 };
  memRooms.set(code, row);
  return row;
}

/**
 * Read-modify-write with optimistic concurrency. `mutator` returns
 * { state, presence, dirty }; when `dirty` is false nothing is written.
 * Retries on a lost race so two crew members editing at once both land.
 */
export async function mutateRoom(code, mutator, now = Date.now()) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await getRoom(code);
    if (!row) return null;
    const next = mutator(row.state, row.presence ?? {}, now);
    if (!next) return { state: row.state, version: row.version, changed: false };
    if (!next.dirty) return { ...next, version: row.version, changed: false };

    if (isDurable) {
      const ok = await sbCasRoom(code, row.version, next.state, next.presence);
      if (ok) return { ...next, state: next.state, version: row.version + 1, changed: true };
    } else {
      const cur = memRooms.get(code);
      if (cur && cur.version === row.version) {
        memRooms.set(code, { state: next.state, presence: next.presence, version: row.version + 1 });
        return { ...next, state: next.state, version: row.version + 1, changed: true };
      }
    }
    await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
  }
  throw new Error('That room is busy — please try again.');
}

export async function pruneRooms() {
  if (isDurable) {
    try {
      await sb('rpc/prune_rooms', { method: 'POST', body: {}, profile: 'Content-Profile' });
    } catch {
      /* pruning is best-effort */
    }
    return;
  }
  const cutoff = Date.now() - 1000 * 60 * 60 * 6;
  for (const [code, row] of memRooms) {
    const seen = Math.max(0, ...Object.values(row.presence ?? {}));
    if (seen && seen < cutoff) memRooms.delete(code);
  }
}

/** Test/dev helper: wipe the file driver's state. Never touches Supabase. */
export function __resetFileDriver() {
  if (isDurable) throw new Error('refusing to reset the durable driver');
  memScores = [];
  memRooms.clear();
  try {
    fs.writeFileSync(LB_FILE, '[]');
  } catch {
    /* ignore */
  }
}