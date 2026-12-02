import type { Derived, Design, MissionReport, RoomState, ScienceCategory, ScoreLine, SimState } from './types';
import { scenarioById } from './scenarios';
import { clamp } from './derive';
import { CATEGORY_META } from './hardware';
import { orbitById } from './orbits';
import { eventById } from './events';

export function buildReport(state: RoomState, derived: Derived): MissionReport {
  const design = state.design;
  const sim = state.sim!;
  const scenario = scenarioById(design.scenarioId);
  const orbit = orbitById(design.orbitId);
  const cats = Object.keys(scenario.targets) as ScienceCategory[];

  const objectiveResults = cats.map((c) => {
    const target = scenario.targets[c] ?? 0;
    const achieved = sim.scienceBank[c] ?? 0;
    const pct = target > 0 ? achieved / target : 1;
    return { category: c, target, achieved, pct, met: pct >= 1 };
  });
  const objectivesMet = objectiveResults.filter((o) => o.met).length;

  /* ---- 1. objectives (35) ---- */
  const objectiveCredit = objectiveResults.reduce((s, o) => s + Math.min(1, o.pct), 0) / Math.max(1, cats.length);
  const objectivePoints = objectiveCredit * 35;

  /* ---- 2. science return (20) ---- */
  const targetSum = cats.reduce((s, c) => s + (scenario.targets[c] ?? 0), 0);
  const achievedSum = objectiveResults.reduce((s, o) => s + o.achieved, 0);
  const scienceRatio = targetSum > 0 ? achievedSum / (targetSum * 1.5) : 0;
  const sciencePoints = clamp(scienceRatio, 0, 1) * 20;

  /* ---- 3. resource efficiency (15) ---- */
  const budgetEff = clamp(derived.budgetLeftM / (derived.budgetM * 0.18), 0, 1);
  const massEff = clamp(derived.massMarginPct / 0.28, 0, 1);
  const powerEff = clamp(derived.powerMarginPct / 0.3, 0, 1);
  const dataEff = clamp(derived.returnedFraction, 0, 1);
  const efficiencyPoints = (budgetEff * 0.3 + massEff * 0.25 + powerEff * 0.2 + dataEff * 0.25) * 15;

  /* ---- 4. survival (15) ---- */
  const lifeFraction = clamp((sim.month - sim.cruiseMonths) / Math.max(1, design.ops.lifetimeYears * 12), 0, 1);
  const healthFraction = sim.health / 100;
  const launchCredit = sim.launchOutcome === 'success' ? 1 : sim.launchOutcome === 'partial' ? 0.6 : 0;
  const survivalPoints = (lifeFraction * 0.55 + healthFraction * 0.3 + launchCredit * 0.15) * 15;

  /* ---- 5. decision quality (10) ---- */
  const decisionQuality = sim.decisionsMade > 0 ? sim.goodDecisions / sim.decisionsMade : 0.7;
  const decisionPoints = decisionQuality * 10;

  /* ---- 6. teamwork / coherence (5) ---- */
  const isTeam = state.players.length > 1;
  let cohesion: number;
  if (isTeam) {
    const rolesUsed = new Set(state.players.map((p) => p.role)).size;
    const participation = clamp(rolesUsed / Math.min(4, state.players.length), 0, 1);
    const chatActivity = clamp(state.chat.filter((m) => m.kind === 'chat').length / (6 * state.players.length), 0, 1);
    const sharedDecisions = clamp(sim.decisionsMade / Math.max(1, sim.anomalies), 0, 1);
    cohesion = participation * 0.45 + chatActivity * 0.25 + sharedDecisions * 0.3;
  } else {
    const penalty = derived.warnings * 0.08 + derived.blockers * 0.25;
    cohesion = clamp(1 - penalty, 0, 1);
  }
  const cohesionPoints = cohesion * 5;

  const rawTotal = objectivePoints + sciencePoints + efficiencyPoints + survivalPoints + decisionPoints + cohesionPoints;
  const failed = sim.status === 'failed';
  const total = Math.round(failed ? Math.min(rawTotal * 0.55, 44) : rawTotal);

  const lines: ScoreLine[] = [
    {
      id: 'objectives',
      label: 'Mission objectives',
      points: round1(objectivePoints),
      max: 35,
      detail: `${objectivesMet} of ${cats.length} primary objectives fully achieved.`,
    },
    {
      id: 'science',
      label: 'Science return',
      points: round1(sciencePoints),
      max: 20,
      detail: `${Math.round(achievedSum).toLocaleString()} science points returned against a ${Math.round(targetSum).toLocaleString()} point requirement.`,
    },
    {
      id: 'efficiency',
      label: 'Resource efficiency',
      points: round1(efficiencyPoints),
      max: 15,
      detail: `Budget ${Math.round(budgetEff * 100)}%, mass margin ${Math.round(massEff * 100)}%, power margin ${Math.round(powerEff * 100)}%, data returned ${Math.round(dataEff * 100)}%.`,
    },
    {
      id: 'survival',
      label: 'Survival & reliability',
      points: round1(survivalPoints),
      max: 15,
      detail: `${Math.round(lifeFraction * 100)}% of planned lifetime flown, final health ${Math.round(sim.health)}%.`,
    },
    {
      id: 'decisions',
      label: 'In-flight decisions',
      points: round1(decisionPoints),
      max: 10,
      detail: `${sim.decisionsMade} anomalies handled, average judgement ${Math.round(decisionQuality * 100)}%.`,
    },
    {
      id: 'cohesion',
      label: isTeam ? 'Team coordination' : 'Design coherence',
      points: round1(cohesionPoints),
      max: 5,
      detail: isTeam
        ? `${new Set(state.players.map((p) => p.role)).size} roles engaged, ${state.chat.filter((m) => m.kind === 'chat').length} coordination messages.`
        : `${derived.warnings} open warnings at launch.`,
    },
  ];

  /* ---- badges ---- */
  const badges: MissionReport['badges'] = [];
  const badge = (id: string, name: string, detail: string, icon: string) => badges.push({ id, name, detail, icon });
  if (objectivesMet === cats.length && !failed) badge('all-objectives', 'Mission Complete', 'Every primary objective achieved.', '🎯');
  if (objectiveResults.every((o) => o.pct >= 1.5) && !failed) badge('overachiever', 'Overachiever', 'Returned 150% of every science requirement.', '🚀');
  if (derived.massMarginPct >= 0.25) badge('featherweight', 'Featherweight', 'Flew with more than 25% mass margin.', '🪶');
  if (derived.powerMarginPct >= 0.3) badge('power-broker', 'Power Broker', 'Kept a 30% end-of-life power margin.', '⚡');
  if (derived.budgetLeftM >= derived.budgetM * 0.12 && !failed) badge('shoestring', 'Under Budget', 'Delivered the mission with 12% of funding unspent.', '💰');
  if (derived.returnedFraction >= 0.999 && derived.dataGenGB > 20) badge('downlink', 'Nothing Left Behind', 'Every byte generated made it home.', '📡');
  if (sim.health >= 85 && !failed) badge('pristine', 'Pristine Spacecraft', 'Ended the mission above 85% health.', '🛡️');
  if (sim.anomalies === 0 && sim.month > 12) badge('quiet', 'Quiet Skies', 'Flew more than a year without a single anomaly.', '🍀');
  if (sim.decisionsMade >= 3 && decisionQuality >= 0.85) badge('cool-head', 'Cool Head', 'Handled three or more anomalies with excellent judgement.', '🧠');
  if (orbit && ['mars', 'deep'].includes(orbit.klass) && !failed) badge('deep-space', 'Deep Space Veteran', 'Operated successfully beyond the Moon.', '🌌');
  if (isTeam && cohesion >= 0.75) badge('crew', 'One Crew', 'Excellent coordination across the flight team.', '🤝');
  if (design.difficulty === 'director' && !failed) badge('hard-mode', 'Flight Director', 'Survived expert difficulty.', '🎖️');
  if (failed && sim.anomalies > 0) badge('lessons', 'Lessons Learned', 'The mission ended early — the debrief explains why.', '📓');

  /* ---- narrative ---- */
  const grade = gradeFor(total, failed);
  const title = titleFor(total, failed, objectivesMet, cats.length);
  const summary = failed
    ? `${design.missionName || 'The mission'} was lost in month ${sim.month}. ${sim.failureReason ?? ''}`
    : `${design.missionName || 'The mission'} completed ${Math.round(lifeFraction * 100)}% of its planned ${design.ops.lifetimeYears}-year life in ${orbit?.short ?? 'orbit'}, returning ${Math.round(achievedSum).toLocaleString()} science points and achieving ${objectivesMet} of ${cats.length} primary objectives.`;

  /* ---- lessons & strengths ---- */
  const lessons: string[] = [];
  const strengths: string[] = [];
  const lostFraction = sim.dataLostGB / Math.max(1, sim.dataLostGB + sim.dataReturnedGB);
  if (lostFraction > 0.15)
    lessons.push(
      `${Math.round(lostFraction * 100)}% of the data your instruments produced never reached the ground (${Math.round(sim.dataLostGB).toLocaleString()} GB). A bigger antenna, more ground stations, or more onboard processing would have converted that directly into science.`,
    );
  if (derived.massMarginPct < 0.1 && derived.massMarginPct >= 0)
    lessons.push('You launched with almost no mass margin. Real programmes keep 10–20% because hardware always grows during development.');
  if (derived.powerMarginPct < 0.15)
    lessons.push('Power margin was thin. Solar arrays degrade every year, so a design that only just closes on day one will not close at end of life.');
  if (!derived.batteryOk && derived.batteryNeedWh > 0)
    lessons.push('The battery could not cover the longest eclipse at full load. Load shedding during eclipse protects the battery and the mission.');
  if (derived.deltaVHave < derived.deltaVNeed)
    lessons.push('The delta-v budget was short. Station keeping is a recurring cost — multiply it by the full mission lifetime, not one year.');
  if (sim.health < 50 && !failed)
    lessons.push(`Spacecraft health ended at ${Math.round(sim.health)}%. Radiation-tolerant parts, more pre-launch testing, and conservative anomaly responses all buy health.`);
  if (decisionQuality < 0.6 && sim.decisionsMade > 0)
    lessons.push('Several anomaly responses traded long-term survival for short-term science. Safe mode is boring, and it is usually right.');
  if (objectiveResults.some((o) => !o.met))
    lessons.push(
      `Unmet objectives: ${objectiveResults.filter((o) => !o.met).map((o) => `${CATEGORY_META[o.category].label} (${Math.round(o.pct * 100)}%)`).join(', ')}. Check that each objective has an instrument that actually works in your chosen orbit.`,
    );
  if (derived.budgetLeftM < 0) lessons.push('The design was over budget at approval. Operations costs scale with lifetime — a longer mission is not free.');
  if (failed && sim.launchOutcome === 'failure')
    lessons.push('The launcher failed. New or cheap vehicles have lower statistical reliability; sometimes the expensive rocket is the cheap choice.');
  if (!lessons.length) lessons.push('No structural weaknesses detected. Try a harder difficulty, a tighter scenario, or a leaner budget to find the edges of this design.');

  if (derived.massMarginPct >= 0.2) strengths.push(`Healthy mass margin of ${Math.round(derived.massMarginPct * 100)}% gave the programme room to absorb growth.`);
  if (derived.powerMarginPct >= 0.2) strengths.push(`Power closed with ${Math.round(derived.powerMarginPct * 100)}% margin at end of life.`);
  if (derived.returnedFraction >= 0.95) strengths.push('The link budget matched the payload: essentially all generated data was returned.');
  if (derived.reliability >= 0.85) strengths.push(`Estimated reliability of ${Math.round(derived.reliability * 100)}% — a well-qualified, environmentally tolerant design.`);
  if (objectivesMet === cats.length) strengths.push('Every primary science objective was met, which is the definition of mission success.');
  if (decisionQuality >= 0.8 && sim.decisionsMade > 0) strengths.push('Anomaly responses consistently favoured spacecraft survival over short-term output.');
  if (!strengths.length) strengths.push('The mission flew and returned data — that alone is an achievement worth building on.');

  return {
    total,
    grade,
    title,
    lines,
    badges,
    objectiveResults,
    objectivesMet,
    objectivesTotal: cats.length,
    summary,
    lessons,
    strengths,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function gradeFor(total: number, failed: boolean): string {
  if (failed) return total >= 35 ? 'D' : 'F';
  if (total >= 92) return 'S';
  if (total >= 82) return 'A';
  if (total >= 70) return 'B';
  if (total >= 58) return 'C';
  if (total >= 45) return 'D';
  return 'E';
}

function titleFor(total: number, failed: boolean, met: number, count: number): string {
  if (failed) return 'Mission Lost';
  if (met === count && total >= 92) return 'Textbook Mission';
  if (met === count) return 'Mission Accomplished';
  if (met >= count - 1) return 'Partial Success';
  if (total >= 58) return 'Science Returned, Objectives Missed';
  return 'Mission Underperformed';
}

/** Live progress against objectives, used during flight. */
export function objectiveProgress(sim: SimState, design: Design) {
  const scenario = scenarioById(design.scenarioId);
  return (Object.keys(scenario.targets) as ScienceCategory[]).map((c) => {
    const target = scenario.targets[c] ?? 0;
    const achieved = sim.scienceBank[c] ?? 0;
    return { category: c, target, achieved, pct: target > 0 ? achieved / target : 1 };
  });
}

export function describeEvent(id: string) {
  return eventById(id);
}
