import type { Derived, Design, SimState, SimLogEntry, ScienceCategory } from './types';
import { emptyCategoryRecord, clamp, STAFFING_COST } from './derive';
import { orbitById, launcherById } from './orbits';
import { partById, networkById } from './hardware';
import { difficultyConfig, scenarioById } from './scenarios';
import { EVENTS, eventById } from './events';

/** Deterministic PRNG so every team member sees exactly the same mission. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CRUISE_MONTHS: Record<string, number> = {
  leo: 0,
  meo: 0,
  geo: 1,
  heo: 0,
  lunar: 1,
  deep: 3,
  mars: 7,
};

export function createSim(design: Design, derived: Derived, seed = Date.now() % 2147483647): SimState {
  const orbit = orbitById(design.orbitId);
  const cruise = orbit ? CRUISE_MONTHS[orbit.klass] ?? 0 : 0;
  const totalMonths = design.ops.lifetimeYears * 12 + cruise;
  return {
    seed,
    month: 0,
    totalMonths,
    status: 'launching',
    health: 100,
    reserveM: derived.costReserveM,
    spentM: derived.costBuildM + derived.costLaunchM + derived.costTestingM,
    scienceBank: emptyCategoryRecord(),
    dataReturnedGB: 0,
    dataLostGB: 0,
    backlogGB: 0,
    log: [
      { month: 0, kind: 'info', text: `Mission ${design.missionName || 'Unnamed'} approved. Spacecraft rolled out to the pad.` },
    ],
    history: [],
    pendingEvent: null,
    pastEvents: [],
    launchOutcome: null,
    failureReason: null,
    anomalies: 0,
    decisionsMade: 0,
    goodDecisions: 0,
    cruiseMonths: cruise,
    milestones: [],
  };
}

interface Tags {
  [tag: string]: boolean;
}

function eventTags(design: Design, derived: Derived, sim: SimState, teamSize: number): Tags {
  const orbit = orbitById(design.orbitId);
  const adcs = partById(design.bus.adcs);
  const cpu = partById(design.bus.computer);
  const comms = partById(design.bus.comms);
  const prop = partById(design.bus.propulsion);
  const late = sim.month > sim.totalMonths * 0.45;
  return {
    always: true,
    wheels: Boolean(adcs && ['adcs-wheels', 'adcs-star', 'adcs-cmg'].includes(adcs.id)),
    cheapCpu: (cpu?.radTolerance ?? 1) < 0.6 || (orbit?.radiation ?? 0) > 0.6,
    eclipse: (orbit?.eclipseHours ?? 0) > 0.1,
    late,
    leo: orbit?.klass === 'leo',
    mars: orbit?.klass === 'mars',
    laser: comms?.id === 'com-laser',
    hasProp: (prop?.deltaV ?? 0) > 0,
    hasPayload: design.instruments.length > 0,
    multiPayload: design.instruments.length >= 2,
    cryo: partById(design.bus.thermal)?.id === 'therm-cryo',
    solar: !partById(design.bus.array)?.sunIndependent,
    dataOverflow: derived.returnedFraction < 0.92,
    weakLink: derived.linkMbps < 3 || (orbit ? orbit.klass === 'deep' || orbit.klass === 'mars' : false),
    highDrag: (orbit?.decay ?? 0) > 0.3,
    insertion: Boolean(orbit && ['lunar', 'mars', 'deep', 'geo'].includes(orbit.klass)),
    team: teamSize > 1,
    lowReserve: sim.reserveM < 4,
  };
}

function pickEvent(design: Design, derived: Derived, sim: SimState, teamSize: number, rand: () => number) {
  const tags = eventTags(design, derived, sim, teamSize);
  const recent = new Set(sim.pastEvents.slice(-4).map((e) => e.defId));
  const pool = EVENTS.filter((e) => e.when.every((t) => tags[t]) && !recent.has(e.id));
  if (!pool.length) return null;
  const total = pool.reduce((s, e) => s + e.weight, 0);
  let roll = rand() * total;
  for (const e of pool) {
    roll -= e.weight;
    if (roll <= 0) return e;
  }
  return pool[pool.length - 1];
}

export interface AdvanceResult {
  sim: SimState;
  justFailed: boolean;
  justCompleted: boolean;
}

const push = (sim: SimState, entry: SimLogEntry) => {
  sim.log = [...sim.log, entry].slice(-260);
};

/** Effective ongoing multiplier from all previously chosen long-term responses. */
function standingFactor(sim: SimState): number {
  let f = 1;
  for (const ev of sim.pastEvents) {
    if (!ev.chosenOption) continue;
    const def = eventById(ev.defId);
    const opt = def?.options.find((o) => o.id === ev.chosenOption);
    if (opt && opt.downtimeMonths >= 99) f *= opt.scienceFactor;
  }
  return clamp(f, 0.12, 2.5);
}

/** Temporary multiplier from a response that is still playing out. */
function temporaryFactor(sim: SimState): { factor: number; remaining: number } {
  for (let i = sim.pastEvents.length - 1; i >= 0; i--) {
    const ev = sim.pastEvents[i];
    if (!ev.chosenOption) continue;
    const def = eventById(ev.defId);
    const opt = def?.options.find((o) => o.id === ev.chosenOption);
    if (!opt || opt.downtimeMonths >= 99) continue;
    const elapsed = sim.month - ev.month;
    if (elapsed < opt.downtimeMonths) {
      return { factor: opt.scienceFactor, remaining: opt.downtimeMonths - elapsed };
    }
  }
  return { factor: 1, remaining: 0 };
}

export function advance(design: Design, derived: Derived, input: SimState, teamSize: number, months = 1): AdvanceResult {
  const sim: SimState = {
    ...input,
    scienceBank: { ...input.scienceBank },
    log: [...input.log],
    history: [...input.history],
    pastEvents: [...input.pastEvents],
    milestones: [...input.milestones],
  };
  const rand = mulberry32(sim.seed + sim.month * 7919 + 13);
  const diff = difficultyConfig(design.difficulty);
  const scenario = scenarioById(design.scenarioId);
  const orbit = orbitById(design.orbitId);
  const launcher = launcherById(design.launcherId);
  let justFailed = false;
  let justCompleted = false;

  /* ---------------- launch ---------------- */
  if (sim.status === 'launching') {
    const roll = rand();
    const p = derived.launchSuccess;
    if (roll > p) {
      if (roll > p + (1 - p) * 0.55) {
        sim.launchOutcome = 'failure';
        sim.status = 'failed';
        sim.failureReason = `${launcher?.name ?? 'The launcher'} failed at T+${Math.floor(rand() * 180 + 60)} s. The spacecraft was lost.`;
        push(sim, { month: 0, kind: 'failure', text: sim.failureReason });
        return { sim, justFailed: true, justCompleted: false };
      }
      sim.launchOutcome = 'partial';
      sim.health = 78;
      push(sim, {
        month: 0,
        kind: 'event',
        text: 'Upper stage underperformed. The spacecraft was released into a lower orbit and must spend propellant to recover.',
      });
    } else {
      sim.launchOutcome = 'success';
      push(sim, { month: 0, kind: 'milestone', text: `Lift-off! ${launcher?.name} delivered ${design.missionName || 'the spacecraft'} to its target orbit. Spacecraft separated and acquired.` });
      sim.milestones.push('launch');
    }
    sim.status = sim.cruiseMonths > 0 ? 'cruise' : 'operating';
    if (sim.status === 'operating') {
      push(sim, { month: 0, kind: 'milestone', text: 'Commissioning complete. Science operations begin.' });
      sim.milestones.push('commissioning');
    } else {
      push(sim, { month: 0, kind: 'info', text: `Cruise phase begins — ${sim.cruiseMonths} months to ${orbit?.short}.` });
    }
    sim.history.push({ month: 0, science: 0, health: sim.health, power: derived.powerMarginW, data: 0 });
    return { sim, justFailed, justCompleted };
  }

  for (let step = 0; step < months; step++) {
    if (sim.status === 'failed' || sim.status === 'complete') break;
    if (sim.pendingEvent && !sim.pendingEvent.resolved) break;

    sim.month += 1;
    const inCruise = sim.month <= sim.cruiseMonths;
    const opsCost =
      (networkById(design.ops.network).costPerYearM + STAFFING_COST[design.ops.staffing] + (orbit && ['deep', 'mars'].includes(orbit.klass) ? 6 : 2)) / 12;
    sim.spentM += opsCost;

    /* health drift */
    const wear = (1 - derived.reliability) * 1.15 + (orbit?.radiation ?? 0.2) * 0.32;
    sim.health = clamp(sim.health - wear * diff.severityFactor, 0, 100);

    if (inCruise) {
      push(sim, { month: sim.month, kind: 'info', text: `Cruise month ${sim.month}/${sim.cruiseMonths}. Trajectory correction manoeuvres and instrument checkouts.` });
      sim.history.push({ month: sim.month, science: 0, health: sim.health, power: derived.powerMarginW, data: 0 });
      if (sim.month === sim.cruiseMonths) {
        // orbit insertion — a must-work burn
        const insertionRisk = clamp(
          0.94 + (derived.deltaVHave - derived.deltaVNeed) / 4000 + (derived.reliability - 0.8) * 0.25,
          0.55,
          0.995,
        );
        if (rand() > insertionRisk) {
          sim.status = 'failed';
          sim.failureReason = `Orbit insertion burn failed at ${orbit?.short}. The spacecraft flew past its target and cannot return.`;
          push(sim, { month: sim.month, kind: 'failure', text: sim.failureReason });
          justFailed = true;
          break;
        }
        sim.status = 'operating';
        sim.milestones.push('insertion');
        push(sim, { month: sim.month, kind: 'milestone', text: `Orbit insertion successful. ${design.missionName || 'The spacecraft'} is captured at ${orbit?.short}. Science operations begin.` });
      }
      continue;
    }

    /* science accumulation */
    const temp = temporaryFactor(sim);
    const standing = standingFactor(sim);
    const healthFactor = clamp(0.35 + 0.65 * (sim.health / 100), 0.1, 1);
    const monthScience = derived.sciencePerDay * 30 * healthFactor * standing * temp.factor;
    const cats = Object.keys(derived.scienceByCategory) as ScienceCategory[];
    const totalRate = derived.sciencePerDay || 1;
    for (const c of cats) {
      const share = derived.scienceByCategory[c] / totalRate;
      sim.scienceBank[c] += monthScience * share;
    }
    const returned = derived.downlinkGB * 30 * healthFactor;
    const generated = derived.dataGenGB * 30;
    sim.dataReturnedGB += Math.min(returned, generated);
    sim.dataLostGB += Math.max(0, generated - returned);
    sim.backlogGB = Math.max(0, sim.backlogGB + generated - returned);

    sim.history.push({
      month: sim.month,
      science: Object.values(sim.scienceBank).reduce((a, b) => a + b, 0),
      health: sim.health,
      power: derived.powerMarginW,
      data: returned,
    });

    /* milestones */
    const opsMonth = sim.month - sim.cruiseMonths;
    if (opsMonth === 6 && !sim.milestones.includes('first-results')) {
      sim.milestones.push('first-results');
      push(sim, { month: sim.month, kind: 'milestone', text: 'First six months of science data validated and released to the community.' });
    }
    if (opsMonth === 12 && !sim.milestones.includes('year-one')) {
      sim.milestones.push('year-one');
      push(sim, { month: sim.month, kind: 'milestone', text: 'One full year of operations complete. Mission extended into its prime science phase.' });
    }
    const metCount = cats.filter((c) => {
      const t = scenario.targets[c];
      return t != null && sim.scienceBank[c] >= t;
    }).length;
    const totalTargets = Object.keys(scenario.targets).length;
    if (metCount === totalTargets && !sim.milestones.includes('objectives')) {
      sim.milestones.push('objectives');
      push(sim, { month: sim.month, kind: 'milestone', text: '🎯 All primary science objectives achieved. Everything from here is bonus science.' });
    }

    /* failure checks */
    if (sim.health <= 0) {
      sim.status = 'failed';
      sim.failureReason = 'Spacecraft health reached zero. Critical subsystem failure ended the mission.';
      push(sim, { month: sim.month, kind: 'failure', text: sim.failureReason });
      justFailed = true;
      break;
    }
    if (sim.reserveM < -8) {
      sim.status = 'failed';
      sim.failureReason = 'Operations funding exhausted. The mission could no longer be staffed and was shut down.';
      push(sim, { month: sim.month, kind: 'failure', text: sim.failureReason });
      justFailed = true;
      break;
    }

    /* anomalies */
    const baseRate = 0.16 * diff.eventRate * (1.35 - derived.reliability);
    const riskBonus = sim.pastEvents.reduce((s, ev) => {
      const o = eventById(ev.defId)?.options.find((x) => x.id === ev.chosenOption);
      return s + (o?.riskDelta ?? 0);
    }, 0);
    const rate = clamp(baseRate + riskBonus * 0.5, 0.02, 0.65);
    if (!sim.pendingEvent && rand() < rate) {
      const def = pickEvent(design, derived, sim, teamSize, rand);
      if (def) {
        sim.pendingEvent = { defId: def.id, month: sim.month, resolved: false };
        sim.anomalies += 1;
        push(sim, { month: sim.month, kind: 'event', text: `${def.severity === 'critical' ? '🔴' : def.severity === 'warning' ? '🟠' : '🔵'} ${def.title}` });
      }
    }

    if (sim.month >= sim.totalMonths && !sim.pendingEvent) {
      sim.status = 'complete';
      push(sim, { month: sim.month, kind: 'milestone', text: `End of mission after ${design.ops.lifetimeYears} years of operations. Spacecraft passivated and archived.` });
      justCompleted = true;
      break;
    }
    if (sim.pendingEvent && !sim.pendingEvent.resolved) break;
  }

  if (sim.month >= sim.totalMonths && !sim.pendingEvent && sim.status !== 'failed') {
    sim.status = 'complete';
    justCompleted = true;
  }

  return { sim, justFailed, justCompleted };
}

export function resolveEvent(
  design: Design,
  _derived: Derived,
  input: SimState,
  optionId: string,
  _teamSize: number,
): SimState {
  const sim: SimState = {
    ...input,
    log: [...input.log],
    pastEvents: [...input.pastEvents],
    scienceBank: { ...input.scienceBank },
    milestones: [...input.milestones],
    history: [...input.history],
  };
  const pending = sim.pendingEvent;
  if (!pending || pending.resolved) return sim;
  const def = eventById(pending.defId);
  const opt = def?.options.find((o) => o.id === optionId);
  if (!def || !opt) return sim;
  if (opt.requiresReserve && sim.reserveM < opt.costM) return sim;

  const diff = difficultyConfig(design.difficulty);
  sim.reserveM -= opt.costM;
  sim.health = clamp(sim.health + opt.healthDelta * (opt.healthDelta < 0 ? diff.severityFactor : 1), 0, 100);
  sim.decisionsMade += 1;
  sim.goodDecisions += opt.wisdom;
  sim.pastEvents = [...sim.pastEvents, { ...pending, resolved: true, chosenOption: opt.id }];
  sim.pendingEvent = null;
  push(sim, { month: sim.month, kind: 'decision', text: `${def.title} → ${opt.label}. ${opt.detail}` });

  if (sim.health <= 0) {
    sim.status = 'failed';
    sim.failureReason = `The response to "${def.title}" was not enough — the spacecraft was lost.`;
    push(sim, { month: sim.month, kind: 'failure', text: sim.failureReason });
  } else if (sim.month >= sim.totalMonths) {
    sim.status = 'complete';
    push(sim, { month: sim.month, kind: 'milestone', text: 'End of mission. Spacecraft passivated and archived.' });
  }
  return sim;
}

/** Fast-forward the whole mission with a neutral auto-pilot (used for comparison / AI benchmark). */
export function autoFly(design: Design, derived: Derived, seed: number, teamSize = 1): SimState {
  let sim = createSim(design, derived, seed);
  let guard = 0;
  while (sim.status !== 'complete' && sim.status !== 'failed' && guard++ < 400) {
    if (sim.pendingEvent && !sim.pendingEvent.resolved) {
      const def = eventById(sim.pendingEvent.defId);
      const affordable = def?.options.filter((o) => !o.requiresReserve || sim.reserveM >= o.costM) ?? [];
      const best = affordable.sort((a, b) => b.wisdom - a.wisdom)[0];
      if (best) sim = resolveEvent(design, derived, sim, best.id, teamSize);
      else sim = { ...sim, pendingEvent: { ...sim.pendingEvent, resolved: true } };
    } else {
      sim = advance(design, derived, sim, teamSize, 1).sim;
    }
  }
  return sim;
}
