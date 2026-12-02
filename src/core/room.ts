import type { Action, BusSlot, ChatMessage, Design, Phase, Player, RoleId, RoomState } from './types';
import { defaultDesign, derive, defaultMissionName, PHASE_ORDER } from './derive';
import { createSim, advance, resolveEvent } from './simulation';
import { buildReport } from './scoring';
import { ROLES, PLAYER_COLORS, scenarioById } from './scenarios';
import type { Challenge } from './challenge';
import { instrumentById, partById } from './hardware';

export const DESIGN_PHASES: Phase[] = ['brief', 'orbit', 'bus', 'payload', 'ops', 'review'];

export function makeRoomCode(rand: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) out += alphabet[Math.floor(rand() * alphabet.length)];
  return out;
}

export function makePlayer(id: string, name: string, index: number, isHost: boolean): Player {
  return {
    id,
    name,
    role: ROLES[index % ROLES.length].id,
    color: PLAYER_COLORS[index % PLAYER_COLORS.length],
    ready: false,
    connected: true,
    isHost,
    joinedAt: Date.now(),
  };
}

export function createRoom(opts: {
  code?: string;
  mode: 'solo' | 'team';
  playerId: string;
  playerName: string;
  scenarioId?: string;
  difficulty?: Design['difficulty'];
  sandbox?: boolean;
  design?: Design;
  challenge?: Challenge | null;
}): RoomState {
  const challenge = opts.challenge ?? null;
  const scenarioId = challenge?.scenarioId ?? opts.scenarioId ?? 'wildfire';
  const difficulty = challenge?.difficulty ?? opts.difficulty ?? 'cadet';
  const design = opts.design ?? defaultDesign(scenarioId, difficulty);
  if (challenge) {
    design.scenarioId = challenge.scenarioId;
    design.difficulty = challenge.difficulty;
  }
  if (!design.missionName) design.missionName = defaultMissionName(design.scenarioId);
  return {
    code: opts.code ?? makeRoomCode(),
    mode: opts.mode,
    sandbox: challenge ? false : (opts.sandbox ?? false),
    challenge,
    hostId: opts.playerId,
    players: [makePlayer(opts.playerId, opts.playerName, 0, true)],
    phase: 'brief',
    design,
    sim: null,
    chat: [],
    createdAt: Date.now(),
    revision: 1,
    lockedIn: [],
    strictRoles: opts.mode === 'team',
    report: null,
  };
}

export function joinRoom(state: RoomState, playerId: string, name: string): RoomState {
  const existing = state.players.find((p) => p.id === playerId);
  if (existing) {
    return {
      ...state,
      players: state.players.map((p) => (p.id === playerId ? { ...p, connected: true, name: name || p.name } : p)),
    };
  }
  let roster = state.players;
  if (roster.length >= 4) {
    // Reclaim the seat of the longest-disconnected crew member so a team can
    // still fill up after someone drops out.
    const gone = roster.filter((p) => !p.connected).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (!gone) return state;
    roster = roster.filter((p) => p.id !== gone.id);
  }
  const usedColors = new Set(roster.map((p) => p.color));
  const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[roster.length % 4];
  const usedRoles = new Set(roster.map((p) => p.role));
  const role = (ROLES.find((r) => !usedRoles.has(r.id))?.id ?? ROLES[roster.length % 4].id) as RoleId;
  const player: Player = {
    id: playerId,
    name,
    role,
    color,
    ready: false,
    connected: true,
    isHost: false,
    joinedAt: Date.now(),
  };
  return {
    ...state,
    players: [...roster, player],
    chat: [...state.chat, systemMessage(`${name} joined as ${ROLES.find((r) => r.id === role)?.name}.`)],
    revision: state.revision + 1,
  };
}

export function leaveRoom(state: RoomState, playerId: string): RoomState {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return state;
  let players = state.players.map((x) => (x.id === playerId ? { ...x, connected: false } : x));
  let hostId = state.hostId;
  if (state.hostId === playerId) {
    const next = players.find((x) => x.connected);
    if (next) {
      hostId = next.id;
      players = players.map((x) => (x.id === next.id ? { ...x, isHost: true } : { ...x, isHost: x.id === state.hostId ? false : x.isHost }));
    }
  }
  return {
    ...state,
    hostId,
    players,
    lockedIn: state.lockedIn.filter((r) => r !== p.role),
    chat: [...state.chat, systemMessage(`${p.name} disconnected.`)],
    revision: state.revision + 1,
  };
}

let msgCounter = 0;
export function systemMessage(text: string): ChatMessage {
  return {
    id: `sys-${Date.now()}-${msgCounter++}`,
    playerId: 'system',
    name: 'MISSION NET',
    color: '#64748b',
    text,
    at: Date.now(),
    kind: 'system',
  };
}

/** Which role owns a given design field. */
export function ownerOfBusSlot(slot: BusSlot): RoleId {
  if (slot === 'comms' || slot === 'computer') return 'flight';
  return 'engineer';
}

export function canEdit(state: RoomState, playerId: string, area: 'mission' | 'orbit' | BusSlot | 'instruments' | 'ops' | 'lifetime' | 'dataPolicy'): boolean {
  if (state.mode === 'solo' || !state.strictRoles) return true;
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;
  if (area === 'mission') return true;
  if (area === 'orbit' || area === 'lifetime') return player.role === 'architect';
  if (area === 'instruments' || area === 'dataPolicy') return player.role === 'science';
  if (area === 'ops') return player.role === 'flight';
  return ownerOfBusSlot(area) === player.role;
}

export function ownerLabel(area: Parameters<typeof canEdit>[2]): string {
  if (area === 'orbit' || area === 'lifetime') return 'Mission Architect';
  if (area === 'instruments' || area === 'dataPolicy') return 'Science Lead';
  if (area === 'ops') return 'Flight Director';
  if (area === 'mission') return 'anyone';
  const role = ownerOfBusSlot(area as BusSlot);
  return ROLES.find((r) => r.id === role)?.name ?? 'team';
}

function invalidate(state: RoomState): RoomState {
  return { ...state, revision: state.revision + 1, lockedIn: [], report: null };
}

export function applyAction(state: RoomState, action: Action): RoomState {
  const player = state.players.find((p) => p.id === action.playerId);
  if (!player) return state;
  const isHost = state.hostId === action.playerId;
  const flying = state.phase === 'flight' || state.phase === 'debrief';

  switch (action.type) {
    case 'setName':
      return { ...state, players: state.players.map((p) => (p.id === player.id ? { ...p, name: action.name.slice(0, 24) || p.name } : p)) };

    case 'setRole': {
      const taken = state.players.find((p) => p.role === action.role && p.id !== player.id);
      let players = state.players.map((p) => {
        if (p.id === player.id) return { ...p, role: action.role, ready: false };
        if (taken && p.id === taken.id) return { ...p, role: player.role, ready: false };
        return p;
      });
      return {
        ...state,
        players,
        lockedIn: [],
        chat: [...state.chat, systemMessage(`${player.name} is now ${ROLES.find((r) => r.id === action.role)?.name}.`)],
        revision: state.revision + 1,
      };
    }

    case 'setStrictRoles':
      if (!isHost) return state;
      return { ...state, strictRoles: action.value, revision: state.revision + 1 };

    case 'patchDesign': {
      if (flying) return state;
      const patch = { ...action.patch };
      if (state.challenge && (patch.scenarioId !== undefined || patch.difficulty !== undefined)) return state;
      if (patch.orbitId !== undefined && !canEdit(state, player.id, 'orbit')) return state;
      if (patch.launcherId !== undefined && !canEdit(state, player.id, 'orbit')) return state;
      if (patch.scenarioId !== undefined && !canEdit(state, player.id, 'orbit')) return state;
      if (patch.difficulty !== undefined && !canEdit(state, player.id, 'orbit')) return state;
      if (patch.bus !== undefined) {
        for (const slot of Object.keys(patch.bus) as BusSlot[]) {
          if (!canEdit(state, player.id, slot)) return state;
        }
      }
      if (patch.instruments !== undefined && !canEdit(state, player.id, 'instruments')) return state;
      if (patch.ops !== undefined) {
        const opsKeys = Object.keys(patch.ops);
        for (const k of opsKeys) {
          const area = k === 'lifetimeYears' ? 'lifetime' : k === 'dataPolicy' ? 'dataPolicy' : 'ops';
          if (!canEdit(state, player.id, area)) return state;
        }
      }
      let design: Design = { ...state.design, ...patch };
      if (patch.bus) design.bus = { ...state.design.bus, ...patch.bus };
      if (patch.ops) design.ops = { ...state.design.ops, ...patch.ops };
      if (patch.scenarioId && patch.scenarioId !== state.design.scenarioId) {
        const sc = scenarioById(patch.scenarioId);
        design = {
          ...design,
          instruments: [],
          orbitId: null,
          launcherId: null,
          ops: { ...design.ops, lifetimeYears: Math.max(sc.minLifetimeYears, Math.min(sc.maxLifetimeYears, 3)) },
        };
      }
      return invalidate({ ...state, design });
    }

    case 'setBus': {
      if (flying || !canEdit(state, player.id, action.slot)) return state;
      const bus = { ...state.design.bus, [action.slot]: action.partId };
      // Optical link requires precise pointing — clear it if the pointing goes away.
      if (action.slot === 'adcs') {
        const comms = partById(bus.comms);
        if (comms?.requires && !comms.requires.includes(action.partId ?? '')) bus.comms = null;
      }
      return invalidate({ ...state, design: { ...state.design, bus } });
    }

    case 'toggleInstrument': {
      if (flying || !canEdit(state, player.id, 'instruments')) return state;
      if (!instrumentById(action.instrumentId)) return state;
      const has = state.design.instruments.includes(action.instrumentId);
      const instruments = has
        ? state.design.instruments.filter((i) => i !== action.instrumentId)
        : [...state.design.instruments, action.instrumentId];
      return invalidate({ ...state, design: { ...state.design, instruments } });
    }

    case 'setOps': {
      if (flying) return state;
      for (const k of Object.keys(action.patch)) {
        const area = k === 'lifetimeYears' ? 'lifetime' : k === 'dataPolicy' ? 'dataPolicy' : 'ops';
        if (!canEdit(state, player.id, area)) return state;
      }
      return invalidate({ ...state, design: { ...state.design, ops: { ...state.design.ops, ...action.patch } } });
    }

    case 'setPhase': {
      if (action.phase === 'flight' || action.phase === 'debrief') return state;
      return { ...state, phase: action.phase, revision: state.revision + 1 };
    }

    case 'lockIn': {
      const lockedIn = action.value
        ? Array.from(new Set([...state.lockedIn, player.role]))
        : state.lockedIn.filter((r) => r !== player.role);
      return {
        ...state,
        lockedIn,
        players: state.players.map((p) => (p.id === player.id ? { ...p, ready: action.value } : p)),
        chat: action.value ? [...state.chat, systemMessage(`${player.name} signed off the design.`)] : state.chat,
        revision: state.revision + 1,
      };
    }

    case 'chat': {
      const text = action.text.trim().slice(0, 400);
      if (!text) return state;
      const msg: ChatMessage = {
        id: `${player.id}-${Date.now()}-${msgCounter++}`,
        playerId: player.id,
        name: player.name,
        color: player.color,
        text,
        at: Date.now(),
        kind: 'chat',
      };
      return { ...state, chat: [...state.chat, msg].slice(-160), revision: state.revision + 1 };
    }

    case 'startMission': {
      if (!isHost && state.mode === 'team') return state;
      const derived = derive(state.design, state.sandbox);
      if (!derived.ready) return state;
      const sim = createSim(state.design, derived, state.challenge ? state.challenge.seed : undefined);
      return {
        ...state,
        phase: 'flight',
        sim,
        report: null,
        chat: [...state.chat, systemMessage('🚀 Launch approved. Mission is live.')],
        revision: state.revision + 1,
      };
    }

    case 'advance': {
      if (!state.sim || state.sim.status === 'complete' || state.sim.status === 'failed') return state;
      if (state.mode === 'team' && !isHost && player.role !== 'flight') return state;
      const derived = derive(state.design, state.sandbox);
      const { sim } = advance(state.design, derived, state.sim, state.players.filter((p) => p.connected).length, action.months ?? 1);
      const finished = sim.status === 'complete' || sim.status === 'failed';
      return {
        ...state,
        sim,
        phase: finished ? 'debrief' : state.phase,
        report: finished ? buildReport({ ...state, sim }, derived) : state.report,
        revision: state.revision + 1,
      };
    }

    case 'resolveEvent': {
      if (!state.sim?.pendingEvent) return state;
      if (state.mode === 'team' && !isHost && player.role !== 'flight') return state;
      const derived = derive(state.design, state.sandbox);
      const sim = resolveEvent(state.design, derived, state.sim, action.optionId, state.players.length);
      const finished = sim.status === 'complete' || sim.status === 'failed';
      return {
        ...state,
        sim,
        phase: finished ? 'debrief' : state.phase,
        report: finished ? buildReport({ ...state, sim }, derived) : state.report,
        revision: state.revision + 1,
      };
    }

    case 'restart': {
      if (!isHost && state.mode === 'team') return state;
      const derived = derive(state.design, state.sandbox);
      return {
        ...state,
        phase: 'flight',
        sim: createSim(state.design, derived, state.challenge ? state.challenge.seed : undefined),
        report: null,
        chat: [
          ...state.chat,
          systemMessage(
            state.challenge
              ? 'Mission reset. Challenge seed is fixed, so conditions are identical.'
              : 'Mission reset. Flying the same design again with a new random seed.',
          ),
        ],
        revision: state.revision + 1,
      };
    }

    case 'newDesign': {
      if (!isHost && state.mode === 'team') return state;
      return {
        ...invalidate(state),
        phase: 'review',
        sim: null,
        report: null,
        chat: [...state.chat, systemMessage('Returned to the design bench. Adjust the mission and fly again.')],
      };
    }

    case 'loadDesign': {
      if (!isHost && state.mode === 'team') return state;
      const loaded = { ...action.design };
      if (state.challenge) {
        loaded.scenarioId = state.challenge.scenarioId;
        loaded.difficulty = state.challenge.difficulty;
      }
      return {
        ...invalidate(state),
        design: loaded,
        phase: 'review',
        sim: null,
        report: null,
        chat: [...state.chat, systemMessage(`Loaded design "${action.design.missionName}".`)],
      };
    }

    default:
      return state;
  }
}

export function nextPhase(phase: Phase): Phase {
  const i = DESIGN_PHASES.indexOf(phase);
  return DESIGN_PHASES[Math.min(DESIGN_PHASES.length - 1, i + 1)] ?? 'review';
}

export function allReady(state: RoomState): boolean {
  const active = state.players.filter((p) => p.connected);
  if (state.mode === 'solo') return true;
  return active.every((p) => state.lockedIn.includes(p.role));
}

export { PHASE_ORDER };
