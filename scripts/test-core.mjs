/**
 * Core rules test: runs every scenario at every difficulty across many seeds and
 * asserts the invariants that make the game fair and readable.
 * Run with: node scripts/test-core.mjs
 */
import {
  SCENARIOS, DIFFICULTIES, suggestBaseline, defaultDesign, derive, autoFly, buildReport,
  createRoom, applyAction, joinRoom, allReady, encodeDesign, decodeDesign, INSTRUMENTS,
  BUS_PARTS, ORBITS, LAUNCHERS, EVENTS, instrumentEffects,
} from '../server/game.bundle.mjs';

let pass = 0;
const failures = [];
function check(cond, msg) {
  if (cond) pass++;
  else failures.push(msg);
}
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

console.log('\nMISSION CONTROL — core rules test\n');

/* ---------- 1. catalogue sanity ---------- */
for (const p of BUS_PARTS) {
  check(finite(p.massKg) && p.massKg >= 0, `part ${p.id} mass valid`);
  check(finite(p.costM) && p.costM >= 0, `part ${p.id} cost valid`);
  check(p.quality > 0 && p.quality <= 1, `part ${p.id} quality in range`);
}
for (const i of INSTRUMENTS) {
  check(i.science > 0 && i.dataGB >= 0 && i.duty > 0 && i.duty <= 1, `instrument ${i.id} stats valid`);
}
for (const o of ORBITS) {
  check(o.capacityFactor > 0 && o.capacityFactor <= 1, `orbit ${o.id} capacity factor valid`);
  check(o.sunlight > 0 && o.sunlight <= 1, `orbit ${o.id} sunlight valid`);
}
for (const e of EVENTS) {
  check(e.options.length >= 2, `event ${e.id} offers a real choice`);
  check(e.options.every((o) => finite(o.wisdom) && o.wisdom >= 0 && o.wisdom <= 1), `event ${e.id} wisdom in range`);
  check(e.options.some((o) => o.wisdom >= 0.8), `event ${e.id} has a sound option`);
}
console.log(`  catalogues: ${BUS_PARTS.length} parts, ${INSTRUMENTS.length} instruments, ${ORBITS.length} orbits, ${LAUNCHERS.length} launchers, ${EVENTS.length} events`);

/* ---------- 2. empty design must not produce NaN and must block launch ---------- */
for (const sc of SCENARIOS) {
  const d = defaultDesign(sc.id, 'engineer');
  const dv = derive(d, false);
  for (const [k, v] of Object.entries(dv)) {
    if (typeof v === 'number') check(finite(v), `${sc.id} empty design ${k} is finite`);
  }
  check(!dv.ready && dv.blockers > 0, `${sc.id} empty design blocks launch (${dv.blockers} blockers)`);
}

/* ---------- 3. every scenario × difficulty across seeds ---------- */
const summary = [];
for (const sc of SCENARIOS) {
  for (const diff of DIFFICULTIES) {
    const d = suggestBaseline(sc.id, diff.id);
    const dv = derive(d, false);
    let complete = 0, failed = 0, scoreSum = 0, metSum = 0, anomalies = 0;
    const N = 15;
    for (let s = 1; s <= N; s++) {
      const sim = autoFly(d, dv, s * 104729, 1);
      const room = createRoom({ mode: 'solo', playerId: 'p', playerName: 'T', design: d, code: 'TEST' });
      const rep = buildReport({ ...room, sim }, dv);
      check(finite(rep.total) && rep.total >= 0 && rep.total <= 100, `${sc.id}/${diff.id} score in 0..100`);
      check(rep.lines.every((l) => finite(l.points) && l.points >= -0.01 && l.points <= l.max + 0.01), `${sc.id}/${diff.id} score lines within max`);
      check(Object.values(sim.scienceBank).every(finite), `${sc.id}/${diff.id} science bank finite`);
      check(sim.health >= 0 && sim.health <= 100, `${sc.id}/${diff.id} health in range`);
      check(sim.month <= sim.totalMonths + 1, `${sc.id}/${diff.id} never overruns the clock`);
      check(rep.lessons.length > 0 && rep.strengths.length > 0, `${sc.id}/${diff.id} debrief always explains itself`);
      if (sim.status === 'complete') complete++; else failed++;
      scoreSum += rep.total;
      metSum += rep.objectivesMet / rep.objectivesTotal;
      anomalies += sim.anomalies;
    }
    summary.push({
      scenario: sc.id, difficulty: diff.id, blockers: dv.blockers,
      complete: `${complete}/${N}`, avgScore: Math.round(scoreSum / N),
      objRate: `${Math.round((metSum / N) * 100)}%`, anomalies: (anomalies / N).toFixed(1),
    });
    // Cadet baselines should always be launchable; expert may be unaffordable by design.
    if (diff.id !== 'director') check(dv.blockers === 0, `${sc.id}/${diff.id} baseline is launchable`);
  }
}
console.log('\n  scenario × difficulty matrix (reference baseline, conservative auto-pilot):');
console.table(summary);

/* ---------- 4. trade-offs actually bite ---------- */
const base = suggestBaseline('wildfire', 'engineer');
const withRadar = { ...base, instruments: [...base.instruments, 'sar'] };
const a = derive(base, false), b = derive(withRadar, false);
check(b.massKg > a.massKg, 'adding radar increases mass');
check(b.powerLoadW > a.powerLoadW, 'adding radar increases power draw');
check(b.costTotalM > a.costTotalM, 'adding radar increases cost');
check(b.dataGenGB > a.dataGenGB, 'adding radar increases data volume');
check(b.sciencePerDay > a.sciencePerDay, 'adding radar increases science');

const geo = derive({ ...base, orbitId: 'geo', launcherId: 'vulcan-m' }, false);
const leo = derive({ ...base, orbitId: 'sso-600', launcherId: 'vulcan-m' }, false);
check(geo.capacityKg < leo.capacityKg, 'GEO delivers less payload than LEO on the same rocket');
check(geo.linkMbps < leo.linkMbps, 'GEO link is weaker than LEO with the same antenna');
check(geo.coverage < leo.coverage, 'GEO covers less of the planet than a polar LEO');

const mars = derive({ ...base, orbitId: 'mars', launcherId: 'titan-h' }, false);
check(mars.powerGenW < leo.powerGenW, 'solar power at Mars is lower than at Earth');
check(mars.linkMbps < leo.linkMbps / 10, 'interplanetary link is dramatically weaker');

const noPointing = derive({ ...base, bus: { ...base.bus, adcs: 'adcs-mag' }, instruments: ['hires-cam'] }, false);
const eff = instrumentEffects({ ...base, bus: { ...base.bus, adcs: 'adcs-mag' }, instruments: ['hires-cam'] })[0];
check(eff.pointingFactor < 0.2, 'a high-resolution imager is nearly useless without fine pointing');

const noCryo = instrumentEffects({ ...base, instruments: ['telescope'], orbitId: 'l2' })[0];
check(noCryo.cryoFactor < 0.2, 'an infrared telescope needs a cryocooler');

const cheapCpu = derive({ ...base, bus: { ...base.bus, computer: 'cpu-basic' }, ops: { ...base.ops, testingPct: 0 } }, false);
const goodCpu = derive({ ...base, bus: { ...base.bus, computer: 'cpu-rad' }, ops: { ...base.ops, testingPct: 15 } }, false);
check(goodCpu.reliability > cheapCpu.reliability, 'rad-hard parts and testing raise reliability');

/* ---------- 5. failure paths are reachable ---------- */
let launchFailures = 0, insertionFailures = 0, healthFailures = 0;
for (let s = 1; s <= 300; s++) {
  const d = suggestBaseline('mars-relay', 'director');
  const dv = derive(d, false);
  const sim = autoFly(d, dv, s * 7919, 1);
  if (sim.launchOutcome === 'failure') launchFailures++;
  if (sim.failureReason?.includes('insertion')) insertionFailures++;
  if (sim.failureReason?.includes('health')) healthFailures++;
}
check(launchFailures > 0, `launch failure is reachable (${launchFailures}/300 on expert)`);
console.log(`  failure paths: ${launchFailures} launch losses, ${insertionFailures} insertion losses, ${healthFailures} health losses out of 300 expert Mars flights`);

/* ---------- 6. role ownership + sign-off ---------- */
let room = createRoom({ mode: 'team', playerId: 'h', playerName: 'Host', code: 'TEAM1' });
room = joinRoom(room, 'e', 'Engineer');
room = joinRoom(room, 's', 'Scientist');
room = joinRoom(room, 'f', 'Flight');
check(room.players.length === 4, 'team fills to four');
check(new Set(room.players.map((p) => p.role)).size === 4, 'four distinct roles assigned');
const overflow = joinRoom(room, 'x', 'Fifth');
check(overflow.players.length === 4, 'a fifth player is refused while all four are connected');
const dropped = { ...room, players: room.players.map((p, i) => (i === 3 ? { ...p, connected: false } : p)) };
const reclaimed = joinRoom(dropped, 'x', 'Replacement');
check(reclaimed.players.length === 4 && reclaimed.players.some((p) => p.id === 'x'), 'a disconnected seat can be reclaimed by a new crew member');
check(new Set(reclaimed.players.map((p) => p.role)).size === 4, 'the replacement inherits a free role');

const engineer = room.players.find((p) => p.role === 'engineer');
const before = room.design.orbitId;
const rejected = applyAction(room, { type: 'patchDesign', playerId: engineer.id, patch: { orbitId: 'geo' } });
check(rejected.design.orbitId === before, 'engineer cannot change the orbit in strict mode');
const accepted = applyAction(room, { type: 'setBus', playerId: engineer.id, slot: 'structure', partId: 'struct-comp' });
check(accepted.design.bus.structure === 'struct-comp', 'engineer can change the structure');
const openRoom = applyAction(room, { type: 'setStrictRoles', playerId: 'h', value: false });
const nowAllowed = applyAction(openRoom, { type: 'patchDesign', playerId: engineer.id, patch: { orbitId: 'geo' } });
check(nowAllowed.design.orbitId === 'geo', 'open editing lets anyone change anything');

check(!allReady(room), 'team is not ready before sign-off');
let signed = room;
for (const p of room.players) signed = applyAction(signed, { type: 'lockIn', playerId: p.id, value: true });
check(allReady(signed), 'team is ready once every role signs off');
const edited = applyAction(signed, { type: 'setBus', playerId: engineer.id, slot: 'array', partId: 'array-large' });
check(edited.lockedIn.length === 0, 'editing the design invalidates all sign-offs');

const notHostLaunch = applyAction(room, { type: 'startMission', playerId: engineer.id });
check(notHostLaunch.phase !== 'flight', 'a non-host cannot launch a team mission');

/* ---------- 7. share codes round-trip ---------- */
for (const sc of SCENARIOS) {
  const d = suggestBaseline(sc.id, 'cadet');
  d.missionName = 'Tëst 🚀 Mission';
  const code = encodeDesign(d);
  const back = decodeDesign(code);
  check(back !== null, `${sc.id} design code decodes`);
  check(JSON.stringify(back) === JSON.stringify(d), `${sc.id} design code round-trips exactly (unicode safe)`);
}
check(decodeDesign('not-a-code') === null, 'invalid design code is rejected safely');

/* ---------- 8. sandbox ---------- */
const sandboxD = suggestBaseline('cosmic', 'director');
const sandboxDv = derive(sandboxD, true);
check(sandboxDv.budgetM > 10000, 'sandbox removes the budget constraint');
check(sandboxDv.blockers === 0 || sandboxDv.checks.filter((c) => c.id === 'budget').every((c) => c.status === 'pass'), 'sandbox never fails on budget');

/* ---------- report ---------- */
console.log(`\n  ${pass} assertions passed, ${failures.length} failed`);
if (failures.length) {
  console.log('\n  FAILURES:');
  failures.slice(0, 30).forEach((f) => console.log('   ✗', f));
  process.exit(1);
}
console.log('\n✅ PASS\n');
