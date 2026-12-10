import { create } from 'zustand';
import type { Action, Design, Difficulty, LeaderboardEntry, RoomState } from '../core/types';
import { applyAction, createRoom } from '../core/room';
import { derive } from '../core/derive';
import { localIdentity, localLeaderboard, localSaves, encodeDesign, decodeDesign } from '../core/share';
import type { SavedDesign } from '../core/share';
import { suggestBaseline, defaultMissionName } from '../core/derive';
import { scenarioById } from '../core/scenarios';
import { challengeFromCode } from '../core/challenge';
import type { Challenge } from '../core/challenge';
import { NetClient } from './net';

const ROOM_KEY = 'mission-control.solo.v1';

/** Omit that distributes over the Action union (plain Omit collapses it). */
type WithoutPlayer<T> = T extends unknown ? Omit<T, 'playerId'> : never;
export type DispatchableAction = WithoutPlayer<Action> & { playerId?: string };

export type ModalId =
  | null
  | 'help'
  | 'glossary'
  | 'leaderboard'
  | 'saves'
  | 'share'
  | 'crew'
  | 'settings'
  | 'compare';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'bad';
}

interface AppState {
  playerId: string;
  playerName: string;
  room: RoomState | null;
  net: NetClient | null;
  netStatus: 'offline' | 'connecting' | 'online' | 'error';
  netError: string | null;
  modal: ModalId;
  chatOpen: boolean;
  toasts: Toast[];
  leaderboard: LeaderboardEntry[];
  saves: SavedDesign[];
  autoRun: boolean;
  seenTutorial: boolean;
  compareDesign: Design | null;

  setIdentity: (name: string) => void;
  startSolo: (scenarioId: string, difficulty: Difficulty, sandbox: boolean, baseline: boolean) => void;
  startChallenge: (challenge: Challenge, baseline: boolean) => void;
  createChallengeTeam: (challenge: Challenge) => Promise<void>;
  enterChallengeCode: (code: string) => Challenge | null;
  challengeBoard: LeaderboardEntry[];
  refreshChallengeBoard: (code: string) => Promise<void>;
  resumeSolo: () => boolean;
  createTeam: (scenarioId: string, difficulty: Difficulty, sandbox: boolean) => Promise<void>;
  joinTeam: (code: string) => Promise<void>;
  leaveRoom: () => void;
  dispatch: (action: DispatchableAction) => void;
  setModal: (m: ModalId) => void;
  setChatOpen: (v: boolean) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  refreshLeaderboard: () => Promise<void>;
  submitScore: () => Promise<void>;
  refreshSaves: () => void;
  saveCurrent: () => void;
  loadSaved: (s: SavedDesign) => void;
  deleteSaved: (id: string) => void;
  importCode: (code: string) => boolean;
  setAutoRun: (v: boolean) => void;
  markTutorial: () => void;
  setCompare: (d: Design | null) => void;
  applyRemote: (state: RoomState) => void;
}

function makeId() {
  return `p-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

const stored = typeof localStorage !== 'undefined' ? localIdentity.get() : null;
let toastSeq = 1;

function persistSolo(room: RoomState | null) {
  try {
    if (room && room.mode === 'solo') localStorage.setItem(ROOM_KEY, JSON.stringify(room));
    else if (!room) localStorage.removeItem(ROOM_KEY);
  } catch {
    /* ignore */
  }
}

export const useApp = create<AppState>((set, get) => ({
  playerId: stored?.id ?? makeId(),
  playerName: stored?.name ?? '',
  room: null,
  net: null,
  netStatus: 'offline',
  netError: null,
  modal: null,
  chatOpen: false,
  toasts: [],
  leaderboard: [],
  saves: typeof localStorage !== 'undefined' ? localSaves.all() : [],
  autoRun: false,
  challengeBoard: [],
  seenTutorial: typeof localStorage !== 'undefined' ? localStorage.getItem('mission-control.tutorial') === '1' : false,
  compareDesign: null,

  setIdentity: (name) => {
    const clean = name.trim().slice(0, 24);
    set({ playerName: clean });
    localIdentity.set(get().playerId, clean);
    const room = get().room;
    if (room) get().dispatch({ type: 'setName', name: clean });
  },

  startSolo: (scenarioId, difficulty, sandbox, baseline) => {
    const { playerId, playerName } = get();
    const design = baseline
      ? suggestBaseline(scenarioId, difficulty)
      : { ...(suggestBaseline(scenarioId, difficulty) as Design) };
    if (!baseline) {
      design.orbitId = null;
      design.launcherId = null;
      design.instruments = [];
      design.bus = {
        structure: null,
        array: null,
        battery: null,
        adcs: null,
        computer: null,
        comms: null,
        propulsion: null,
        thermal: null,
      };
    }
    design.missionName = defaultMissionName(scenarioId);
    const room = createRoom({
      mode: 'solo',
      playerId,
      playerName: playerName || 'Commander',
      scenarioId,
      difficulty,
      sandbox,
      design,
    });
    set({ room, netStatus: 'offline', autoRun: false, modal: null });
    persistSolo(room);
  },

  startChallenge: (challenge, baseline) => {
    const { playerId, playerName } = get();
    const design = suggestBaseline(challenge.scenarioId, challenge.difficulty);
    if (!baseline) {
      design.orbitId = null;
      design.launcherId = null;
      design.instruments = [];
      design.bus = {
        structure: null, array: null, battery: null, adcs: null,
        computer: null, comms: null, propulsion: null, thermal: null,
      };
    }
    design.missionName = `${challenge.code} ${defaultMissionName(challenge.scenarioId)}`.slice(0, 30);
    const room = createRoom({
      mode: 'solo',
      playerId,
      playerName: playerName || 'Commander',
      challenge,
      design,
    });
    set({ room, netStatus: 'offline', autoRun: false, modal: null });
    persistSolo(room);
    void get().refreshChallengeBoard(challenge.code);
  },

  createChallengeTeam: async (challenge) => {
    const { playerId, playerName } = get();
    const net = new NetClient();
    set({ net, netStatus: 'connecting', netError: null });
    net.onState = (state) => get().applyRemote(state);
    net.onStatus = (status, error) => {
      set({ netStatus: status, netError: error ?? null });
      if (error?.startsWith('Change not applied.')) get().toast(error, 'bad');
    };
    try {
      const design = suggestBaseline(challenge.scenarioId, challenge.difficulty);
      design.orbitId = null;
      design.launcherId = null;
      design.instruments = [];
      design.bus = {
        structure: null, array: null, battery: null, adcs: null,
        computer: null, comms: null, propulsion: null, thermal: null,
      };
      const state = await net.create({
        playerId,
        playerName: playerName || 'Commander',
        challengeCode: challenge.code,
        design,
      });
      set({ room: state, modal: null, chatOpen: true, autoRun: false });
      persistSolo(null);
      void get().refreshChallengeBoard(challenge.code);
    } catch (e) {
      set({ netStatus: 'error', netError: (e as Error).message });
      net.close();
      set({ net: null });
      throw e;
    }
  },

  enterChallengeCode: (code) => {
    const c = challengeFromCode(code);
    if (!c) {
      get().toast('That challenge code is not valid. Try D261202 or a C-code from another crew.', 'bad');
      return null;
    }
    return c;
  },

  refreshChallengeBoard: async (code) => {
    try {
      const res = await fetch(`/api/challenge/${encodeURIComponent(code)}`);
      if (res.ok) {
        const data = await res.json();
        set({ challengeBoard: data.entries ?? [] });
        return;
      }
    } catch {
      /* offline — fall back to whatever local entries match */
    }
    set({ challengeBoard: localLeaderboard.all().filter((e) => e.challengeCode === code) });
  },

  resumeSolo: () => {
    try {
      const raw = localStorage.getItem(ROOM_KEY);
      if (!raw) return false;
      const room = JSON.parse(raw) as RoomState;
      if (!room?.design) return false;
      set({ room, playerId: room.hostId, autoRun: false });
      return true;
    } catch {
      return false;
    }
  },

  createTeam: async (scenarioId, difficulty, sandbox) => {
    const { playerId, playerName } = get();
    const net = new NetClient();
    set({ net, netStatus: 'connecting', netError: null });
    net.onState = (state) => get().applyRemote(state);
    net.onStatus = (status, error) => {
      set({ netStatus: status, netError: error ?? null });
      if (error?.startsWith('Change not applied.')) get().toast(error, 'bad');
    };
    try {
      const design = suggestBaseline(scenarioId, difficulty);
      design.orbitId = null;
      design.launcherId = null;
      design.instruments = [];
      design.bus = {
        structure: null, array: null, battery: null, adcs: null,
        computer: null, comms: null, propulsion: null, thermal: null,
      };
      const state = await net.create({
        playerId,
        playerName: playerName || 'Commander',
        scenarioId,
        difficulty,
        sandbox,
        design,
      });
      set({ room: state, modal: null, chatOpen: true, autoRun: false });
      persistSolo(null);
    } catch (e) {
      set({ netStatus: 'error', netError: (e as Error).message });
      net.close();
      set({ net: null });
      throw e;
    }
  },

  joinTeam: async (code) => {
    const { playerId, playerName } = get();
    const net = new NetClient();
    set({ net, netStatus: 'connecting', netError: null });
    net.onState = (state) => get().applyRemote(state);
    net.onStatus = (status, error) => {
      set({ netStatus: status, netError: error ?? null });
      if (error?.startsWith('Change not applied.')) get().toast(error, 'bad');
    };
    try {
      const state = await net.join({ code: code.toUpperCase().trim(), playerId, playerName: playerName || 'Specialist' });
      set({ room: state, modal: null, chatOpen: true, autoRun: false });
      persistSolo(null);
    } catch (e) {
      set({ netStatus: 'error', netError: (e as Error).message });
      net.close();
      set({ net: null });
      throw e;
    }
  },

  leaveRoom: () => {
    const { net, room } = get();
    if (net) {
      net.leave();
      net.close();
    }
    if (room?.mode === 'solo') persistSolo(null);
    set({ room: null, net: null, netStatus: 'offline', netError: null, autoRun: false, chatOpen: false, compareDesign: null, challengeBoard: [] });
  },

  dispatch: (action) => {
    const { room, net, playerId } = get();
    if (!room) return;
    const full = { ...action, playerId: action.playerId ?? playerId } as Action;
    if (room.mode === 'team' && net) {
      net.action(full);
      return;
    }
    const next = applyAction(room, full);
    set({ room: next });
    persistSolo(next);
    if (next.phase === 'debrief' && next.report && !room.report) {
      set({ autoRun: false });
    }
    if (next.sim?.status === 'failed' || next.sim?.status === 'complete') set({ autoRun: false });
  },

  applyRemote: (state) => {
    // A broadcast can still be in flight after leaveRoom(); without this guard
    // it would restore the room the player just left.
    if (!get().net) return;
    const prev = get().room;
    set({ room: state });
    if (state.phase === 'debrief' || state.sim?.status === 'failed' || state.sim?.status === 'complete') {
      set({ autoRun: false });
    }
    if (prev && state.chat.length > prev.chat.length) {
      const last = state.chat[state.chat.length - 1];
      if (last.kind === 'chat' && last.playerId !== get().playerId && !get().chatOpen) {
        get().toast(`${last.name}: ${last.text.slice(0, 60)}`, 'info');
      }
    }
  },

  setModal: (m) => set({ modal: m }),
  setChatOpen: (v) => set({ chatOpen: v }),

  toast: (text, tone = 'info') => {
    const id = toastSeq++;
    set({ toasts: [...get().toasts, { id, text, tone }] });
    setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  refreshLeaderboard: async () => {
    try {
      const res = await fetch('/api/leaderboard');
      if (res.ok) {
        const data = await res.json();
        set({ leaderboard: data.entries ?? [] });
        return;
      }
    } catch {
      /* offline — fall back to local */
    }
    set({ leaderboard: localLeaderboard.all() });
  },

  submitScore: async () => {
    const { room } = get();
    if (!room?.report || !room.sim) return;
    const sc = scenarioById(room.design.scenarioId);
    const entry: LeaderboardEntry = {
      id: `${Date.now()}`,
      missionName: room.design.missionName || 'Unnamed',
      scenarioId: room.design.scenarioId,
      scenarioName: sc.name,
      difficulty: room.design.difficulty,
      score: room.report.total,
      grade: room.report.grade,
      teamSize: room.players.length,
      crew: room.players.map((p) => p.name),
      sandbox: room.sandbox,
      challengeCode: room.challenge?.code,
      at: Date.now(),
    };
    localLeaderboard.add(entry);
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (res.ok) {
        const data = await res.json();
        get().toast(
          room.challenge
            ? `Challenge ${room.challenge.code} logged to the board.`
            : `Logged to the mission board — rank #${data.rank}`,
          'good',
        );
      } else throw new Error('bad status');
    } catch {
      get().toast('Saved to your local mission board (server unreachable).', 'info');
    }
    await get().refreshLeaderboard();
    if (room.challenge) await get().refreshChallengeBoard(room.challenge.code);
  },

  refreshSaves: () => set({ saves: localSaves.all() }),

  saveCurrent: () => {
    const { room } = get();
    if (!room) return;
    const save: SavedDesign = {
      id: `${Date.now()}`,
      name: room.design.missionName || 'Unnamed mission',
      scenarioId: room.design.scenarioId,
      at: Date.now(),
      design: JSON.parse(JSON.stringify(room.design)),
      score: room.report?.total,
    };
    localSaves.add(save);
    get().refreshSaves();
    get().toast(`Saved "${save.name}" to your hangar.`, 'good');
  },

  loadSaved: (s) => {
    get().dispatch({ type: 'loadDesign', design: s.design });
    set({ modal: null });
    get().toast(`Loaded "${s.name}".`, 'good');
  },

  deleteSaved: (id) => {
    localSaves.remove(id);
    get().refreshSaves();
  },

  importCode: (code) => {
    const design = decodeDesign(code);
    if (!design) {
      get().toast('That design code could not be read.', 'bad');
      return false;
    }
    get().dispatch({ type: 'loadDesign', design });
    set({ modal: null });
    get().toast(`Imported "${design.missionName}".`, 'good');
    return true;
  },

  setAutoRun: (v) => set({ autoRun: v }),
  markTutorial: () => {
    try {
      localStorage.setItem('mission-control.tutorial', '1');
    } catch {
      /* ignore */
    }
    set({ seenTutorial: true });
  },
  setCompare: (d) => set({ compareDesign: d, modal: d ? 'compare' : null }),
}));

/** Derived engineering for the current design — recomputed on every render that needs it. */
export function useDerived() {
  const room = useApp((s) => s.room);
  if (!room) return null;
  return derive(room.design, room.sandbox);
}

export { encodeDesign, decodeDesign };
