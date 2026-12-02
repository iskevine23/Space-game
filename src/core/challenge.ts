import type { Difficulty, LeaderboardEntry } from './types';
import { SCENARIOS, DIFFICULTIES, scenarioById, difficultyConfig } from './scenarios';

/**
 * Competitive challenges: the same objective, the same budget and the same
 * random seed for everybody, so the only difference between two scores is the
 * engineering. Challenge codes are self-describing — no server round trip is
 * needed to play one, only to post a score.
 */
export interface Challenge {
  code: string;
  name: string;
  scenarioId: string;
  difficulty: Difficulty;
  seed: number;
  daily: boolean;
  /** UTC day key for daily challenges, e.g. 2026-12-02. */
  dayKey?: string;
}

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647;
}

export function dayKeyUTC(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** The same challenge for every player in the world on a given UTC day. */
export function dailyChallenge(date = new Date()): Challenge {
  const dayKey = dayKeyUTC(date);
  const compact = dayKey.slice(2).replace(/-/g, ''); // YYMMDD
  const h = hashString(`mission-control-daily-${dayKey}`);
  const scenario = SCENARIOS[h % SCENARIOS.length];
  // Rotate difficulty so the week covers all three levels.
  const difficulty = DIFFICULTIES[(Math.floor(h / 7) % DIFFICULTIES.length + DIFFICULTIES.length) % DIFFICULTIES.length];
  return {
    code: `D${compact}`,
    name: `Daily Challenge · ${dayKey}`,
    scenarioId: scenario.id,
    difficulty: difficulty.id,
    seed: h,
    daily: true,
    dayKey,
  };
}

/** A custom challenge anyone can run from the code alone. */
export function makeChallenge(scenarioId: string, difficulty: Difficulty, seed?: number): Challenge {
  const si = Math.max(0, SCENARIOS.findIndex((s) => s.id === scenarioId));
  const di = Math.max(0, DIFFICULTIES.findIndex((d) => d.id === difficulty));
  const s = (seed ?? Math.floor(Math.random() * 2147483646) + 1) >>> 0 || 1;
  const code = `C${ALPHABET[si]}${ALPHABET[di]}-${s.toString(36).toUpperCase()}`;
  return {
    code,
    name: `${scenarioById(scenarioId).name} · seed ${s.toString(36).toUpperCase()}`,
    scenarioId: SCENARIOS[si].id,
    difficulty: DIFFICULTIES[di].id,
    seed: s,
    daily: false,
  };
}

export function challengeFromCode(raw: string): Challenge | null {
  const code = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!code) return null;

  const daily = /^D(\d{6})$/.exec(code);
  if (daily) {
    const [yy, mm, dd] = [daily[1].slice(0, 2), daily[1].slice(2, 4), daily[1].slice(4, 6)];
    const iso = `20${yy}-${mm}-${dd}`;
    const date = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(date.getTime()) || dayKeyUTC(date) !== iso) return null;
    return dailyChallenge(date);
  }

  const custom = /^C([0-9A-Z])([0-9A-Z])-([0-9A-Z]{1,7})$/.exec(code);
  if (custom) {
    const si = ALPHABET.indexOf(custom[1]);
    const di = ALPHABET.indexOf(custom[2]);
    if (si < 0 || si >= SCENARIOS.length || di < 0 || di >= DIFFICULTIES.length) return null;
    const seed = parseInt(custom[3], 36);
    if (!Number.isFinite(seed) || seed <= 0 || seed > 2147483647) return null;
    return makeChallenge(SCENARIOS[si].id, DIFFICULTIES[di].id, seed);
  }

  return null;
}

export function challengeSummary(c: Challenge): string {
  const sc = scenarioById(c.scenarioId);
  const diff = difficultyConfig(c.difficulty);
  return `${c.daily ? 'Daily challenge' : 'Challenge'} ${c.code} — ${sc.name} on ${diff.name}, seed ${c.seed}. Same objective, same budget, same anomalies for everyone.`;
}

export function rankInChallenge(entries: LeaderboardEntry[], code: string, entryId: string): number {
  const list = entries.filter((e) => e.challengeCode === code).sort((a, b) => b.score - a.score || a.at - b.at);
  const i = list.findIndex((e) => e.id === entryId);
  return i < 0 ? 0 : i + 1;
}
