import type { Design, LeaderboardEntry, RoomState } from './types';
import { defaultDesign } from './derive';
import { scenarioById } from './scenarios';

const VERSION = 'MC1';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Compact, copy-pasteable mission design code. */
export function encodeDesign(design: Design): string {
  return `${VERSION}.${toBase64Url(JSON.stringify(design))}`;
}

export function decodeDesign(code: string): Design | null {
  try {
    const trimmed = code.trim();
    const payload = trimmed.startsWith(`${VERSION}.`) ? trimmed.slice(VERSION.length + 1) : trimmed;
    const parsed = JSON.parse(fromBase64Url(payload));
    if (!parsed || typeof parsed !== 'object' || !parsed.scenarioId || !parsed.bus) return null;
    const base = defaultDesign(parsed.scenarioId, parsed.difficulty ?? 'engineer');
    const design: Design = {
      ...base,
      ...parsed,
      bus: { ...base.bus, ...parsed.bus },
      ops: { ...base.ops, ...parsed.ops },
      instruments: Array.isArray(parsed.instruments) ? parsed.instruments : [],
    };
    return design;
  } catch {
    return null;
  }
}

export function designFromRoom(state: RoomState): Design {
  return JSON.parse(JSON.stringify(state.design)) as Design;
}

export function missionSummaryText(state: RoomState, score?: number, grade?: string): string {
  const s = scenarioById(state.design.scenarioId);
  const crew = state.players.map((p) => p.name).join(', ');
  return [
    `MISSION CONTROL — ${state.design.missionName || 'Unnamed mission'}`,
    `Scenario: ${s.name} (${state.design.difficulty})`,
    `Crew: ${crew}`,
    score != null ? `Score: ${score}/100 (${grade})` : '',
    `Design code: ${encodeDesign(state.design)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

const LB_KEY = 'mission-control.leaderboard.v1';
const SAVE_KEY = 'mission-control.saves.v1';
const ID_KEY = 'mission-control.player.v1';

export interface SavedDesign {
  id: string;
  name: string;
  scenarioId: string;
  at: number;
  design: Design;
  score?: number;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — ignore */
  }
}

export const localLeaderboard = {
  all(): LeaderboardEntry[] {
    return readJson<LeaderboardEntry[]>(LB_KEY, []);
  },
  add(entry: LeaderboardEntry) {
    const list = [entry, ...localLeaderboard.all()].slice(0, 60);
    writeJson(LB_KEY, list);
  },
  clear() {
    writeJson(LB_KEY, []);
  },
};

export const localSaves = {
  all(): SavedDesign[] {
    return readJson<SavedDesign[]>(SAVE_KEY, []);
  },
  add(save: SavedDesign) {
    writeJson(SAVE_KEY, [save, ...localSaves.all()].slice(0, 24));
  },
  remove(id: string) {
    writeJson(SAVE_KEY, localSaves.all().filter((s) => s.id !== id));
  },
};

export const localIdentity = {
  get(): { id: string; name: string } | null {
    return readJson<{ id: string; name: string } | null>(ID_KEY, null);
  },
  set(id: string, name: string) {
    writeJson(ID_KEY, { id, name });
  },
};
