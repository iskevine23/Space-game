import type {
  CheckResult,
  Derived,
  Design,
  Difficulty,
  Instrument,
  ScienceCategory,
} from './types';
import { orbitById, launcherById } from './orbits';
import { partById, instrumentById, networkById, BUS_SLOTS } from './hardware';
import { scenarioById, difficultyConfig } from './scenarios';

export const SCIENCE_CATEGORIES: ScienceCategory[] = [
  'imaging',
  'spectroscopy',
  'atmosphere',
  'particles',
  'fields',
  'radar',
  'gravity',
  'astro',
  'relay',
];

export const emptyCategoryRecord = (): Record<ScienceCategory, number> =>
  SCIENCE_CATEGORIES.reduce((acc, c) => ({ ...acc, [c]: 0 }), {} as Record<ScienceCategory, number>);

/** One-way insertion delta-v the spacecraft must supply itself, m/s. */
const INSERTION_DV: Record<string, number> = {
  leo: 0,
  meo: 0,
  geo: 250,
  heo: 120,
  lunar: 350,
  deep: 40,
  mars: 700,
};

/** Sunlight strength relative to Earth orbit. */
export const sunStrength = (klass: string) => (klass === 'mars' ? 0.43 : 1);

export const STAFFING_COST: Record<string, number> = {
  lean: 2.5,
  standard: 6,
  'round-the-clock': 13,
};

export const STAFFING_RELIABILITY: Record<string, number> = {
  lean: -0.05,
  standard: 0,
  'round-the-clock': 0.05,
};

export const DATA_POLICY = {
  raw: { factor: 1, science: 1, label: 'Send everything', teach: 'Maximum fidelity, maximum downlink demand.' },
  balanced: { factor: 0.72, science: 0.97, label: 'Compress & filter', teach: 'Mild compression with a tiny science penalty.' },
  curated: { factor: 0.48, science: 0.88, label: 'Curate hard', teach: 'Only the best observations come home. Big bandwidth savings, real science loss.' },
} as const;

export function defaultDesign(scenarioId: string, difficulty: Difficulty): Design {
  return {
    scenarioId,
    difficulty,
    missionName: '',
    orbitId: null,
    launcherId: null,
    bus: {
      structure: null,
      array: null,
      battery: null,
      adcs: null,
      computer: null,
      comms: null,
      propulsion: null,
      thermal: null,
    },
    instruments: [],
    ops: {
      network: 'net-single',
      staffing: 'standard',
      testingPct: 5,
      reservePct: 6,
      dataPolicy: 'balanced',
      lifetimeYears: 3,
    },
  };
}

export interface InstrumentEffect {
  inst: Instrument;
  pointingFactor: number;
  cryoFactor: number;
  classFactor: number;
  boomFactor: number;
  orbitFit: number;
  effectiveScience: number;
  effectiveData: number;
  issues: string[];
}

/** How well a single instrument actually works in the current design. */
export function instrumentEffects(design: Design): InstrumentEffect[] {
  const orbit = orbitById(design.orbitId);
  const adcs = partById(design.bus.adcs);
  const thermal = partById(design.bus.thermal);
  const structure = partById(design.bus.structure);
  const pointing = adcs?.pointingDeg ?? 99;

  return design.instruments
    .map((id) => instrumentById(id))
    .filter((i): i is Instrument => Boolean(i))
    .map((inst) => {
      const issues: string[] = [];
      let pointingFactor = 1;
      if (inst.needsPointingDeg != null) {
        if (pointing > inst.needsPointingDeg) {
          pointingFactor = Math.max(0.03, Math.pow(inst.needsPointingDeg / pointing, 0.75));
          issues.push(
            `Needs ${inst.needsPointingDeg}° pointing but the spacecraft holds ${pointing}°. Images smear during the exposure.`,
          );
        }
      }
      let cryoFactor = 1;
      if (inst.needsCryo && thermal?.id !== 'therm-cryo') {
        cryoFactor = 0.08;
        issues.push('This detector must be cryogenically cooled. Without a cryocooler its own heat swamps the signal.');
      }
      let classFactor = 1;
      if (inst.onlyClasses && orbit && !inst.onlyClasses.includes(orbit.klass)) {
        classFactor = 0.05;
        issues.push(`This instrument only works from ${inst.onlyClasses.join(', ')} orbits.`);
      }
      let boomFactor = 1;
      if (inst.needsBoom && (!structure || structure.tier < 2)) {
        boomFactor = 0.5;
        issues.push('A magnetometer needs a deployable boom, which requires a standard or larger structure.');
      }
      const orbitFit = orbit ? orbit.fit[inst.category] ?? 0.65 : 0.65;
      const duty = inst.duty;
      const effectiveScience = inst.science * duty * orbitFit * pointingFactor * cryoFactor * classFactor * boomFactor;
      const effectiveData = inst.dataGB * duty * (orbit ? Math.max(0.25, orbit.coverage) : 0.5);
      return { inst, pointingFactor, cryoFactor, classFactor, boomFactor, orbitFit, effectiveScience, effectiveData, issues };
    });
}

export function derive(design: Design, sandbox = false): Derived {
  const scenario = scenarioById(design.scenarioId);
  const diff = difficultyConfig(design.difficulty);
  const orbit = orbitById(design.orbitId);
  const launcher = launcherById(design.launcherId);
  const parts = BUS_SLOTS.map((s) => partById(design.bus[s.slot])).filter(Boolean);
  const effects = instrumentEffects(design);
  const network = networkById(design.ops.network);

  const budgetM = sandbox ? 100000 : scenario.budgetM * diff.budgetFactor;

  /* ---------------- mass ---------------- */
  const busMassKg = parts.reduce((sum, p) => sum + (p?.massKg ?? 0), 0);
  const payloadMassKg = effects.reduce((sum, e) => sum + e.inst.massKg, 0);
  const massKg = busMassKg + payloadMassKg;
  const capacityKg = launcher && orbit ? launcher.leoCapacityKg * orbit.capacityFactor : 0;
  const massMarginPct = capacityKg > 0 ? (capacityKg - massKg) / capacityKg : -1;
  const structure = partById(design.bus.structure);
  const payloadLimitKg = structure?.payloadLimitKg ?? 0;

  /* ---------------- power ---------------- */
  const array = partById(design.bus.array);
  const strength = orbit ? sunStrength(orbit.klass) : 1;
  const rawGen = array?.genW ?? 0;
  const powerGenW = array?.sunIndependent
    ? rawGen * 0.92
    : rawGen * strength * (orbit?.sunlight ?? 0.65) * 0.9;
  const busPowerW = parts.reduce((sum, p) => sum + (p?.powerW ?? 0), 0);
  const payloadPowerW = effects.reduce((sum, e) => sum + e.inst.powerW * e.inst.duty, 0);
  const powerLoadW = busPowerW + payloadPowerW;
  const powerMarginW = powerGenW - powerLoadW;
  const powerMarginPct = powerGenW > 0 ? powerMarginW / powerGenW : -1;
  const battery = partById(design.bus.battery);
  const batteryWh = battery?.batteryWh ?? 0;
  const batteryNeedWh = powerLoadW * (orbit?.eclipseHours ?? 0.6) * 1.3;
  const batteryOk = batteryWh >= batteryNeedWh;

  /* ---------------- data & link ---------------- */
  const comms = partById(design.bus.comms);
  const computer = partById(design.bus.computer);
  const policy = DATA_POLICY[design.ops.dataPolicy];
  const processing = computer?.processing ?? 0;
  const processingUse = design.ops.dataPolicy === 'raw' ? 0.25 : 0.85;
  const dataFactor = policy.factor * (1 - processing * processingUse);
  const dataGenGB = effects.reduce((sum, e) => sum + e.effectiveData, 0) * dataFactor;

  const rangeKm = orbit?.rangeKm ?? 1500;
  const linkRange = comms?.linkRangeKm ?? 1;
  const distanceFactor = comms ? Math.min(1, Math.pow(linkRange / Math.max(rangeKm, 1), 2)) : 0;
  const linkMbps = (comms?.linkMbps ?? 0) * distanceFactor * (1 - (comms?.weatherLoss ?? 0));
  const needsDeepSpace = orbit ? orbit.klass === 'deep' || orbit.klass === 'mars' : false;
  const networkPenalty = needsDeepSpace && !network.deepSpace ? 0.08 : 1;
  const contactMinutes = Math.min(1440, (orbit?.passMinutes ?? 40) * network.contactFactor * networkPenalty);
  const downlinkGB = (linkMbps * contactMinutes * 60) / 8 / 1000;
  const dataMarginGB = downlinkGB - dataGenGB;
  const returnedFraction = dataGenGB <= 0.001 ? 1 : Math.min(1, downlinkGB / dataGenGB);

  /* ---------------- science ---------------- */
  const scienceByCategory = emptyCategoryRecord();
  for (const e of effects) {
    scienceByCategory[e.inst.category] += e.effectiveScience * returnedFraction * policy.science * diff.scienceFactor;
  }
  const sciencePerDay = Object.values(scienceByCategory).reduce((a, b) => a + b, 0);

  /* ---------------- cost ---------------- */
  const costBuildM =
    parts.reduce((s, p) => s + (p?.costM ?? 0), 0) +
    effects.reduce((s, e) => s + e.inst.costM, 0) +
    network.setupCostM;
  const costLaunchM = launcher?.costM ?? 0;
  const opsPerYear = network.costPerYearM + STAFFING_COST[design.ops.staffing] + (needsDeepSpace ? 6 : 2);
  const costOpsM = opsPerYear * design.ops.lifetimeYears;
  const costTestingM = (budgetM * design.ops.testingPct) / 100;
  const costReserveM = (budgetM * design.ops.reservePct) / 100;
  const costTotalM = costBuildM + costLaunchM + costOpsM + costTestingM + costReserveM;
  const budgetLeftM = budgetM - costTotalM;

  /* ---------------- pointing, delta-v, schedule ---------------- */
  const adcs = partById(design.bus.adcs);
  const pointingDeg = adcs?.pointingDeg ?? 99;
  const prop = partById(design.bus.propulsion);
  const deltaVHave = prop?.deltaV ?? 0;
  const insertion = orbit ? INSERTION_DV[orbit.klass] ?? 0 : 0;
  const deltaVNeed = insertion + (orbit?.stationKeeping ?? 0) * design.ops.lifetimeYears;

  const avgTier = parts.length ? parts.reduce((s, p) => s + (p?.tier ?? 1), 0) / parts.length : 1;
  const scheduleMonths =
    (launcher?.scheduleMonths ?? 0) + 12 + Math.round(effects.length * 2.5 + (avgTier - 1) * 6 + design.ops.testingPct * 0.8);

  /* ---------------- reliability ---------------- */
  const qualityAvg = parts.length ? parts.reduce((s, p) => s + (p?.quality ?? 0.7), 0) / parts.length : 0.5;
  const radTolerance =
    parts.length
      ? parts.reduce((s, p) => s + (p?.radTolerance ?? 0.6), 0) / parts.length
      : 0.5;
  const thermalQ = partById(design.bus.thermal)?.thermal ?? 0.4;
  const radPenalty = (orbit?.radiation ?? 0.3) * (1 - radTolerance) * 0.5;
  const thermalPenalty = (1 - thermalQ) * 0.12;
  const testingBonus = (design.ops.testingPct / 100) * 1.7;
  const marginPenalty =
    (massMarginPct < 0.08 ? 0.1 : 0) +
    (powerMarginPct < 0.1 ? 0.12 : 0) +
    (!batteryOk && batteryNeedWh > 0 ? 0.12 : 0) +
    (deltaVHave < deltaVNeed ? 0.08 : 0);
  const reliability = clamp(
    qualityAvg * 0.72 + 0.24 + testingBonus + STAFFING_RELIABILITY[design.ops.staffing] - radPenalty - thermalPenalty - marginPenalty,
    0.15,
    0.985,
  );
  const launchSuccess = launcher ? clamp(launcher.reliability - (massMarginPct < 0 ? 0.4 : 0), 0.05, 0.995) : 0;

  /* ---------------- objective fit ---------------- */
  const targetCats = Object.keys(scenario.targets) as ScienceCategory[];
  const covered = targetCats.filter((c) => scienceByCategory[c] > 0.01).length;
  const objectiveFit = targetCats.length ? covered / targetCats.length : 0;

  /* ---------------- checks ---------------- */
  const checks: CheckResult[] = [];
  const add = (c: CheckResult) => checks.push(c);

  const missingSlots = BUS_SLOTS.filter((s) => !design.bus[s.slot]);
  if (missingSlots.length) {
    add({
      id: 'bus-complete',
      label: 'Spacecraft complete',
      status: 'fail',
      detail: `Still to choose: ${missingSlots.map((s) => s.name).join(', ')}.`,
      teach: 'Every spacecraft needs structure, power, storage, pointing, computing, communications, thermal control and a decision about propulsion.',
      role: 'engineer',
    });
  }
  if (!orbit) {
    add({ id: 'orbit', label: 'Orbit selected', status: 'fail', detail: 'No orbit chosen yet.', teach: 'The orbit determines coverage, power, radiation, lifetime and the radio link.', role: 'architect' });
  }
  if (!launcher) {
    add({ id: 'launcher', label: 'Launch vehicle selected', status: 'fail', detail: 'No launch vehicle chosen yet.', teach: 'The launcher sets your mass ceiling and a large part of your cost.', role: 'architect' });
  }
  if (!effects.length) {
    add({ id: 'payload', label: 'Science payload', status: 'fail', detail: 'No instruments selected — the mission would return no science.', teach: 'A spacecraft without a payload is just an expensive satellite bus.', role: 'science' });
  }

  if (launcher && orbit) {
    if (launcher.lockedOrbit && launcher.lockedOrbit !== orbit.id) {
      const locked = orbitById(launcher.lockedOrbit);
      add({
        id: 'rideshare-orbit',
        label: 'Rideshare orbit restriction',
        status: 'fail',
        detail: `${launcher.name} only flies to ${locked?.short ?? launcher.lockedOrbit}.`,
        teach: 'On a rideshare you are a secondary payload: the primary customer chooses the orbit and the date.',
        role: 'architect',
      });
    }
    if (!launcher.maxClass.includes(orbit.klass)) {
      add({
        id: 'launcher-energy',
        label: 'Launch vehicle reach',
        status: 'fail',
        detail: `${launcher.name} cannot deliver anything to ${orbit.short}.`,
        teach: 'Reaching high orbits and other planets takes far more energy. Small launchers simply cannot do it.',
        role: 'architect',
      });
    }
    const status = massMarginPct < 0 ? 'fail' : massMarginPct < 0.08 ? 'warn' : 'pass';
    add({
      id: 'mass',
      label: 'Mass vs launch capacity',
      status,
      detail:
        massMarginPct < 0
          ? `Overweight by ${(massKg - capacityKg).toFixed(0)} kg. ${launcher.name} delivers ${capacityKg.toFixed(0)} kg to ${orbit.short}.`
          : `${massKg.toFixed(0)} kg of ${capacityKg.toFixed(0)} kg — ${(massMarginPct * 100).toFixed(0)}% margin.`,
      teach:
        'Launch capacity is quoted to low Earth orbit. Every higher destination multiplies it down: GEO keeps about 40%, the Moon 30%, Mars 20%. Real programmes hold at least 10–20% mass margin until the design matures.',
      role: 'architect',
    });
  }

  if (structure && payloadMassKg > payloadLimitKg) {
    add({
      id: 'payload-limit',
      label: 'Payload accommodation',
      status: 'fail',
      detail: `${payloadMassKg.toFixed(0)} kg of instruments will not fit on the ${structure.name} (limit ${payloadLimitKg} kg).`,
      teach: 'Structure is not just mass — it is volume, mounting area and load paths. Small buses cannot host large instruments.',
      role: 'engineer',
    });
  }

  if (array) {
    const status = powerMarginW < 0 ? 'fail' : powerMarginPct < 0.15 ? 'warn' : 'pass';
    add({
      id: 'power',
      label: 'Power balance',
      status,
      detail:
        powerMarginW < 0
          ? `Deficit of ${Math.abs(powerMarginW).toFixed(0)} W. Generation ${powerGenW.toFixed(0)} W, demand ${powerLoadW.toFixed(0)} W.`
          : `${powerGenW.toFixed(0)} W generated, ${powerLoadW.toFixed(0)} W used — ${(powerMarginPct * 100).toFixed(0)}% margin.`,
      teach:
        'Solar output is quoted in full sun at Earth\'s distance. Average it over the eclipse fraction, and multiply by 0.43 at Mars. Arrays also degrade a few percent per year, so size for end of life.',
      role: 'engineer',
    });
  }

  if (battery && batteryNeedWh > 0) {
    const ratio = batteryWh / batteryNeedWh;
    add({
      id: 'battery',
      label: 'Eclipse energy storage',
      status: ratio < 0.75 ? 'fail' : ratio < 1 ? 'warn' : 'pass',
      detail: `${batteryWh} Wh stored, ${batteryNeedWh.toFixed(0)} Wh needed for the ${orbit?.eclipseHours.toFixed(2) ?? '—'} h eclipse.`,
      teach: 'During eclipse the spacecraft runs entirely on battery. Needed energy = average load × eclipse hours × 1.3 for depth-of-discharge margin.',
      role: 'engineer',
    });
  }

  if (comms) {
    add({
      id: 'downlink',
      label: 'Data downlink capacity',
      status: returnedFraction < 0.5 ? 'fail' : returnedFraction < 0.9 ? 'warn' : 'pass',
      detail: `${dataGenGB.toFixed(1)} GB/day generated, ${downlinkGB.toFixed(1)} GB/day returnable — ${(returnedFraction * 100).toFixed(0)}% gets home.`,
      teach:
        'Instruments generate data continuously but you can only transmit during ground contacts. If generation exceeds downlink, science is silently overwritten onboard.',
      role: 'flight',
    });
    add({
      id: 'link',
      label: 'Radio link budget',
      status: linkMbps < 0.02 ? 'fail' : distanceFactor < 0.08 ? 'warn' : 'pass',
      detail: `${formatRate(linkMbps)} effective at ${formatDistance(rangeKm)} (antenna rated ${comms.linkMbps} Mbps at ${formatDistance(linkRange)}).`,
      teach: 'Received power falls with the square of distance. Double the distance and you get one quarter of the data rate — unless you buy a bigger antenna.',
      role: 'flight',
    });
    if (comms.requires && !comms.requires.includes(design.bus.adcs ?? '')) {
      add({
        id: 'laser-pointing',
        label: 'Optical link pointing',
        status: 'fail',
        detail: 'The laser terminal needs a star tracker or fine-guidance CMGs to hold the beam on target.',
        teach: 'A laser beam is only microradians wide. Without arcsecond pointing it simply misses the ground telescope.',
        role: 'flight',
      });
    }
  }

  if (needsDeepSpace && !network.deepSpace) {
    add({
      id: 'dsn',
      label: 'Deep space ground network',
      status: 'fail',
      detail: `${orbit?.short} is beyond the reach of commercial dishes — you need a Deep Space Network allocation.`,
      teach: 'Signals from interplanetary space are around a billionth of a billionth of a watt. Only 34–70 m cryogenic dishes can recover them.',
      role: 'flight',
    });
  }

  for (const e of effects) {
    const worst = Math.min(e.pointingFactor, e.cryoFactor, e.classFactor);
    if (worst < 0.99) {
      add({
        id: `inst-${e.inst.id}`,
        label: `${e.inst.name} performance`,
        status: worst < 0.3 ? 'fail' : 'warn',
        detail: `${(worst * 100).toFixed(0)}% effective. ${e.issues.join(' ')}`,
        teach: e.inst.teach,
        role: 'science',
      });
    } else if (e.boomFactor < 1) {
      add({
        id: `inst-${e.inst.id}`,
        label: `${e.inst.name} accommodation`,
        status: 'warn',
        detail: e.issues[0] ?? 'Needs a boom.',
        teach: e.inst.teach,
        role: 'science',
      });
    }
  }

  if (prop) {
    const shortfall = deltaVNeed - deltaVHave;
    add({
      id: 'deltav',
      label: 'Delta-v budget',
      status: shortfall > deltaVNeed * 0.35 ? 'fail' : shortfall > 0 ? 'warn' : 'pass',
      detail: `${deltaVHave} m/s available, ${deltaVNeed.toFixed(0)} m/s needed (${insertion} insertion + ${(orbit?.stationKeeping ?? 0)} × ${design.ops.lifetimeYears} yr station keeping).`,
      teach: 'Delta-v is the currency of manoeuvres. Orbit insertion is a single large spend; station keeping is a yearly subscription you cannot cancel.',
      role: 'engineer',
    });
  }

  add({
    id: 'budget',
    label: 'Budget',
    status: budgetLeftM < 0 ? 'fail' : budgetLeftM < budgetM * 0.04 ? 'warn' : 'pass',
    detail:
      budgetLeftM < 0
        ? `Over budget by $${Math.abs(budgetLeftM).toFixed(1)}M of $${budgetM.toFixed(0)}M.`
        : `$${costTotalM.toFixed(1)}M committed of $${budgetM.toFixed(0)}M — $${budgetLeftM.toFixed(1)}M unallocated.`,
    teach: 'A mission cost is build + launch + years of operations + testing + reserve. Teams routinely forget that operating a satellite for five years can cost as much as building it.',
    role: 'flight',
  });

  if (design.ops.lifetimeYears < scenario.minLifetimeYears) {
    add({
      id: 'lifetime',
      label: 'Mission lifetime',
      status: 'fail',
      detail: `The objective needs at least ${scenario.minLifetimeYears} years; you planned ${design.ops.lifetimeYears}.`,
      teach: 'Science objectives set the minimum lifetime. Climate records and deep surveys need years of continuous data.',
      role: 'architect',
    });
  }

  if (scenario.requiredClasses && orbit && !scenario.requiredClasses.includes(orbit.klass)) {
    add({
      id: 'scenario-orbit',
      label: 'Objective orbit requirement',
      status: 'fail',
      detail: `${scenario.name} must fly in: ${scenario.requiredClasses.join(', ')}.`,
      teach: 'Some science can only be done from a particular place. You cannot find lunar ice from Earth orbit.',
      role: 'architect',
    });
  }
  if (scenario.minCoverage && orbit && orbit.coverage < scenario.minCoverage) {
    add({
      id: 'coverage',
      label: 'Coverage requirement',
      status: orbit.coverage < scenario.minCoverage - 0.15 ? 'fail' : 'warn',
      detail: `${(orbit.coverage * 100).toFixed(0)}% coverage from ${orbit.short}; the objective needs ${(scenario.minCoverage * 100).toFixed(0)}%.`,
      teach: 'A geostationary satellite sees one hemisphere forever and never sees the poles. Global science needs a polar or inclined low orbit.',
      role: 'architect',
    });
  }
  if (scenario.maxRevisitHours && orbit && orbit.revisitHours > scenario.maxRevisitHours) {
    add({
      id: 'revisit',
      label: 'Revisit requirement',
      status: 'warn',
      detail: `${orbit.revisitHours} h between observations; the objective wants ≤ ${scenario.maxRevisitHours} h.`,
      teach: 'Revisit time is how long a target waits between looks. Rapid-response missions need low orbits with wide swaths.',
      role: 'architect',
    });
  }
  if (scenario.maxPointingDeg && pointingDeg > scenario.maxPointingDeg) {
    add({
      id: 'scenario-pointing',
      label: 'Pointing requirement',
      status: 'fail',
      detail: `Objective needs ${scenario.maxPointingDeg}° stability; the spacecraft holds ${pointingDeg}°.`,
      teach: 'Long-exposure astronomy needs stability far beyond what an Earth-observation satellite requires.',
      role: 'engineer',
    });
  }

  for (const c of targetCats) {
    if (scienceByCategory[c] <= 0.01) {
      add({
        id: `obj-${c}`,
        label: `Objective: ${c}`,
        status: 'fail',
        detail: `No working instrument produces ${c} science, which this objective requires.`,
        teach: 'Start from the objective and work backwards to the instruments — that is how real mission concepts are formed.',
        role: 'science',
      });
    }
  }

  if (orbit && orbit.radiation > 0.5 && radTolerance < 0.7) {
    add({
      id: 'radiation',
      label: 'Radiation tolerance',
      status: 'warn',
      detail: `${orbit.short} is a high-radiation environment and your average part tolerance is ${(radTolerance * 100).toFixed(0)}%.`,
      teach: 'In the radiation belts, commercial parts suffer single-event upsets and cumulative damage. Rad-hard parts and testing buy survival.',
      role: 'engineer',
    });
  }

  if (reliability < 0.62 && parts.length === BUS_SLOTS.length) {
    add({
      id: 'reliability',
      label: 'Mission reliability',
      status: 'warn',
      detail: `Estimated ${(reliability * 100).toFixed(0)}% chance of a healthy spacecraft. More testing or better parts would help.`,
      teach: 'Reliability comes from part quality, environmental margins and how thoroughly you tested before launch.',
      role: 'engineer',
    });
  }

  const blockers = checks.filter((c) => c.status === 'fail').length;
  const warnings = checks.filter((c) => c.status === 'warn').length;

  return {
    massKg,
    busMassKg,
    payloadMassKg,
    capacityKg,
    massMarginPct,
    powerGenW,
    powerLoadW,
    powerMarginW,
    powerMarginPct,
    batteryWh,
    batteryNeedWh,
    batteryOk,
    dataGenGB,
    downlinkGB,
    dataMarginGB,
    returnedFraction,
    linkMbps,
    contactMinutes,
    pointingDeg,
    costBuildM,
    costLaunchM,
    costOpsM,
    costTestingM,
    costReserveM,
    costTotalM,
    budgetM,
    budgetLeftM,
    sciencePerDay,
    scienceByCategory,
    reliability,
    launchSuccess,
    deltaVHave,
    deltaVNeed,
    scheduleMonths,
    coverage: orbit?.coverage ?? 0,
    revisitHours: orbit?.revisitHours ?? 999,
    checks,
    ready: blockers === 0,
    blockers,
    warnings,
    objectiveFit,
    payloadLimitKg,
  };
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function formatRate(mbps: number): string {
  if (mbps >= 1) return `${mbps.toFixed(mbps >= 10 ? 0 : 1)} Mbps`;
  if (mbps >= 0.001) return `${(mbps * 1000).toFixed(0)} kbps`;
  return `${(mbps * 1e6).toFixed(0)} bps`;
}

export function formatDistance(km: number): string {
  if (km >= 1e6) return `${(km / 1e6).toFixed(km >= 1e7 ? 0 : 1)} M km`;
  if (km >= 10000) return `${(km / 1000).toFixed(0)} 000 km`;
  return `${km.toLocaleString()} km`;
}

export function formatMoney(m: number): string {
  if (Math.abs(m) >= 1000) return `$${(m / 1000).toFixed(2)}B`;
  return `$${m.toFixed(m >= 100 ? 0 : 1)}M`;
}

/**
 * A sensible starting point, used by the "Suggest a baseline" helper so that
 * younger or first-time players can start from a working mission and then trade.
 */
export function suggestBaseline(scenarioId: string, difficulty: Difficulty): Design {
  const d = defaultDesign(scenarioId, difficulty);
  const presets: Record<string, Partial<Design>> = {
    wildfire: {
      orbitId: 'sso-600',
      launcherId: 'kestrel',
      bus: {
        ...d.bus,
        structure: 'struct-alu',
        array: 'array-small',
        battery: 'bat-med',
        adcs: 'adcs-wheels',
        computer: 'cpu-rad',
        comms: 'com-x1',
        propulsion: 'prop-cold',
        thermal: 'therm-active',
      },
      instruments: ['wide-cam', 'mw-radiometer'],
      ops: { ...d.ops, network: 'net-polar', lifetimeYears: 3, dataPolicy: 'balanced', testingPct: 6, reservePct: 7 },
    },
    climate: {
      orbitId: 'polar-850',
      launcherId: 'vulcan-m',
      bus: {
        ...d.bus,
        structure: 'struct-comp',
        array: 'array-large',
        battery: 'bat-med',
        adcs: 'adcs-star',
        computer: 'cpu-smart',
        comms: 'com-ka',
        propulsion: 'prop-hydro',
        thermal: 'therm-cryo',
      },
      instruments: ['wide-cam', 'ir-sounder', 'altimeter'],
      ops: { ...d.ops, network: 'net-global', lifetimeYears: 5, dataPolicy: 'balanced', testingPct: 8, reservePct: 8 },
    },
    'lunar-ice': {
      orbitId: 'lunar',
      launcherId: 'vulcan-m',
      bus: {
        ...d.bus,
        structure: 'struct-comp',
        array: 'array-large',
        battery: 'bat-med',
        adcs: 'adcs-star',
        computer: 'cpu-rad',
        comms: 'com-x3',
        propulsion: 'prop-hydro',
        thermal: 'therm-active',
      },
      instruments: ['neutron', 'hires-cam', 'grav-radio'],
      ops: { ...d.ops, network: 'net-dsn', lifetimeYears: 2, dataPolicy: 'balanced', testingPct: 8, reservePct: 8 },
    },
    'space-weather': {
      orbitId: 'geo',
      launcherId: 'vulcan-m',
      bus: {
        ...d.bus,
        structure: 'struct-comp',
        array: 'array-small',
        battery: 'bat-large',
        adcs: 'adcs-wheels',
        computer: 'cpu-rad',
        comms: 'com-s',
        propulsion: 'prop-hydro',
        thermal: 'therm-active',
      },
      instruments: ['plasma', 'magnetometer', 'solar-xray', 'dosimeter'],
      ops: { ...d.ops, network: 'net-global', lifetimeYears: 5, dataPolicy: 'raw', testingPct: 10, reservePct: 9 },
    },
    cosmic: {
      orbitId: 'l2',
      launcherId: 'titan-h',
      bus: {
        ...d.bus,
        structure: 'struct-large',
        array: 'array-large',
        battery: 'bat-med',
        adcs: 'adcs-cmg',
        computer: 'cpu-smart',
        comms: 'com-x3',
        propulsion: 'prop-hydro',
        thermal: 'therm-cryo',
      },
      instruments: ['telescope', 'uv-spec'],
      ops: { ...d.ops, network: 'net-dsn', lifetimeYears: 6, dataPolicy: 'balanced', testingPct: 10, reservePct: 10 },
    },
    'mars-relay': {
      orbitId: 'mars',
      launcherId: 'titan-h',
      bus: {
        ...d.bus,
        structure: 'struct-comp',
        array: 'array-ultra',
        battery: 'bat-large',
        adcs: 'adcs-star',
        computer: 'cpu-smart',
        comms: 'com-x3',
        propulsion: 'prop-big',
        thermal: 'therm-active',
      },
      instruments: ['relay', 'hires-cam', 'mw-radiometer'],
      ops: { ...d.ops, network: 'net-dsn', lifetimeYears: 5, dataPolicy: 'balanced', testingPct: 10, reservePct: 10 },
    },
  };
  const preset = presets[scenarioId];
  const merged = preset ? { ...d, ...preset, bus: { ...d.bus, ...preset.bus }, ops: { ...d.ops, ...preset.ops } } : d;
  merged.missionName = defaultMissionName(scenarioId);
  return merged;
}

const NAME_POOL = [
  'Aurora', 'Meridian', 'Vantage', 'Helios', 'Sentinel', 'Peregrine', 'Cascade', 'Lumen',
  'Halcyon', 'Northstar', 'Solstice', 'Kestrel', 'Beacon', 'Terrafirma', 'Wayfarer', 'Odyssey',
];

export function defaultMissionName(scenarioId: string): string {
  const s = scenarioById(scenarioId);
  const n = NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)];
  return `${n} ${s.emoji}`;
}

export const PHASE_ORDER: { id: import('./types').Phase; label: string; short: string; role: import('./types').RoleId }[] = [
  { id: 'brief', label: 'Mission Brief', short: 'Brief', role: 'architect' },
  { id: 'orbit', label: 'Orbit & Launch', short: 'Orbit', role: 'architect' },
  { id: 'bus', label: 'Spacecraft Bus', short: 'Bus', role: 'engineer' },
  { id: 'payload', label: 'Science Payload', short: 'Payload', role: 'science' },
  { id: 'ops', label: 'Operations Plan', short: 'Ops', role: 'flight' },
  { id: 'review', label: 'Design Review', short: 'Review', role: 'flight' },
];
