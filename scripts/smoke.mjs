/**
 * Headless smoke test: mounts the real React app in jsdom and drives a complete
 * mission — scenario select, all seven phases, launch, anomalies, debrief.
 * Run with: node scripts/smoke.mjs
 */
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outFile = path.join(root, '.data/smoke-app.mjs');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

/* ---------- DOM environment ---------- */
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:3000/',
  pretendToBeVisual: true,
});
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
global.location = window.location;
global.HTMLElement = window.HTMLElement;
global.HTMLInputElement = window.HTMLInputElement;
global.HTMLTextAreaElement = window.HTMLTextAreaElement;
global.Node = window.Node;
global.Element = window.Element;
global.SVGElement = window.SVGElement;
global.SVGSVGElement = window.SVGSVGElement;
global.DOMRect = window.DOMRect;
global.Image = window.Image;
global.CSS = window.CSS ?? { supports: () => false };
global.CustomEvent = window.CustomEvent;
global.MutationObserver = window.MutationObserver;
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
window.ResizeObserver = global.ResizeObserver;

global.Event = window.Event;
global.MouseEvent = window.MouseEvent;
global.KeyboardEvent = window.KeyboardEvent;
global.getComputedStyle = window.getComputedStyle.bind(window);
global.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
window.requestAnimationFrame = global.requestAnimationFrame;
window.cancelAnimationFrame = global.cancelAnimationFrame;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
global.matchMedia = window.matchMedia;
window.HTMLCanvasElement.prototype.getContext = () => ({
  setTransform() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, save() {}, restore() {},
  set fillStyle(_v) {}, get fillStyle() { return ''; },
});
window.scrollTo = () => {};
window.Element.prototype.scrollTo = () => {};
global.localStorage = window.localStorage;
// Real WebSocket + fetch against the running server so team play is genuinely exercised.
const { default: NodeWebSocket } = await import('ws');
global.WebSocket = NodeWebSocket;
window.WebSocket = NodeWebSocket;
const realFetch = global.fetch;
global.fetch = async (url, init) => {
  const abs = String(url).startsWith('http') ? String(url) : `http://127.0.0.1:3000${String(url)}`;
  try { return await realFetch(abs, init); } catch { return { ok: false, json: async () => ({}) }; }
};
window.fetch = global.fetch;
global.IS_REACT_ACT_ENVIRONMENT = true;

const errors = [];
const origError = console.error;
console.error = (...args) => {
  const msg = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
  if (/not wrapped in act|ReactDOMTestUtils|defaultProps/.test(msg)) return;
  errors.push(msg);
  origError('  [console.error]', msg.slice(0, 300));
};

/* ---------- bundle the app ---------- */
fs.writeFileSync(
  path.join(root, '.data/smoke-entry.tsx'),
  `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App';
import { useApp } from '../src/state/store';
export function mount(el: HTMLElement) { const r = createRoot(el); r.render(React.createElement(App)); return r; }
export { useApp };
`,
);
await build({
  entryPoints: [path.join(root, '.data/smoke-entry.tsx')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  outfile: outFile,
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'error',
});

const { mount, useApp } = await import(`file://${outFile}`);

/* ---------- helpers ---------- */
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const txt = () => document.body.textContent || '';
function findButton(label, { exact = false } = {}) {
  const btns = [...document.querySelectorAll('button')];
  return btns.find((b) => {
    const t = (b.textContent || '').trim();
    return exact ? t === label : t.includes(label);
  });
}
async function click(label, opts) {
  const b = findButton(label, opts);
  if (!b) throw new Error(`button not found: "${label}"`);
  if (b.disabled) throw new Error(`button disabled: "${label}"`);
  b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait();
  return b;
}
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  console.log(`  ✓ ${msg}`);
}
const state = () => useApp.getState();

/* ---------- run ---------- */
console.log('\nMISSION CONTROL — headless smoke test\n');
mount(document.getElementById('root'));
await wait(120);
assert(txt().includes('MISSION'), 'home screen renders');
assert(txt().includes('Space Apps Challenge'), 'challenge context shown');
await click('Light mode');
assert(document.documentElement.dataset.theme === 'light', 'light mode toggle applies the light theme');
assert(localStorage.getItem('mission-control.theme') === 'light', 'theme preference persists in this browser');
await click('Dark mode');
assert(document.documentElement.dataset.theme === 'dark', 'dark mode toggle restores the dark theme');

// pick a scenario + start from a baseline so every phase has real content
await click('Climate Watch Observatory');
assert(state().room === null, 'still on the launch pad');
await click('Start from a reference baseline');
await wait(600);
assert(state().room !== null, 'solo mission created');
assert(state().room.design.scenarioId === 'climate', 'scenario carried into the mission');
assert(state().room.design.instruments.length === 3, 'baseline payload loaded');

// walk the phases via the header tabs
for (const [tab, marker] of [
  ['Orbit', 'Choose where you will fly'],
  ['Bus', 'Build the spacecraft bus'],
  ['Payload', 'Select the science payload'],
  ['Ops', 'Plan the ground segment'],
  ['Review', 'Flight readiness review'],
]) {
  const navBtns = [...document.querySelectorAll('nav button')];
  const b = navBtns.find((x) => (x.textContent || '').includes(tab));
  if (!b) {
    console.log('  nav buttons:', navBtns.map((x) => x.textContent));
    console.log('  body head:', txt().slice(0, 700));
    throw new Error(`phase tab missing: ${tab}`);
  }
  b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(500);
  assert(txt().includes(marker), `phase "${tab}" renders its panel`);
}

const d0 = state().room.design;
assert(d0.orbitId === 'polar-850', 'baseline orbit selected');
const derived = (await import(`file://${path.join(root, 'server/game.bundle.mjs')}`)).derive(d0, false);
assert(derived.blockers === 0, `baseline has no blocking issues (warnings: ${derived.warnings})`);

// exercise an interactive control: toggle an instrument off and on
const payloadTab = [...document.querySelectorAll('nav button')].find((x) => (x.textContent || '').includes('Payload'));
payloadTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(500);
const before = state().room.design.instruments.length;
await click('Laser Altimeter');
assert(state().room.design.instruments.length === before - 1, 'instrument toggle removes payload');
await click('Laser Altimeter');
assert(state().room.design.instruments.length === before, 'instrument toggle restores payload');

// go to review and launch
const reviewTab = [...document.querySelectorAll('nav button')].find((x) => (x.textContent || '').includes('Review'));
reviewTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(500);
await click('Launch mission');
await wait(600);
assert(state().room.phase === 'flight', 'mission enters flight phase');
assert(state().room.sim !== null, 'simulation state created');
assert(txt().includes('Primary objectives'), 'flight deck renders objectives');

// launch + fly the whole mission, resolving anomalies with the first affordable option
let guard = 0;
let events = 0;
while (guard++ < 400) {
  const s = state();
  const sim = s.room.sim;
  if (!sim || sim.status === 'complete' || sim.status === 'failed') break;
  if (sim.pendingEvent && !sim.pendingEvent.resolved) {
    const { eventById } = await import(`file://${path.join(root, 'server/game.bundle.mjs')}`);
    const def = eventById(sim.pendingEvent.defId);
    const opt = def.options.find((o) => !o.requiresReserve || sim.reserveM >= o.costM) ?? def.options[0];
    s.dispatch({ type: 'resolveEvent', optionId: opt.id });
    events++;
  } else {
    s.dispatch({ type: 'advance', months: 1 });
  }
  await wait(4);
}
await wait(700);
const final = state().room;
assert(final.sim.month > 0, `mission flew ${final.sim.month} months`);
assert(['complete', 'failed'].includes(final.sim.status), `mission reached a terminal state: ${final.sim.status}`);
assert(final.report !== null, 'mission report generated');
assert(final.phase === 'debrief', 'moved to the debrief screen');
assert(txt().includes('Score breakdown'), 'debrief renders the score breakdown');
assert(txt().includes('Why it turned out this way'), 'debrief renders post-mission analysis');
console.log(`  · anomalies handled: ${events}, score ${final.report.total}/100 (${final.report.grade}), objectives ${final.report.objectivesMet}/${final.report.objectivesTotal}`);

// re-fly and return to the bench
await click('Back to the design bench');
await wait(600);
assert(state().room.phase === 'review', 'returned to the design bench');
assert(state().room.sim === null, 'simulation cleared for redesign');

// modals
state().setModal('glossary');
await wait(120);
assert(txt().includes('Concept glossary'), 'glossary modal opens');
state().setModal('help');
await wait(120);
assert(txt().includes('How to play Mission Control'), 'help modal opens');
state().setModal('leaderboard');
await wait(120);
assert(txt().includes('Mission board'), 'leaderboard modal opens');
state().setModal('share');
await wait(120);
assert(txt().includes('Design code'), 'share modal opens');
state().setModal(null);
await wait(80);

// exit back home
state().leaveRoom();
await wait(600);
assert(state().room === null, 'exit returns to the launch pad');

/* ---------- team multiplayer through the real server ---------- */
console.log('\n  — team mode —');
state().setIdentity('Ada');
await state().createTeam('lunar-ice', 'engineer', false);
await wait(400);
const team = state().room;
assert(team !== null && team.mode === 'team', 'team room created over WebSocket');
assert(/^[A-Z0-9]{5}$/.test(team.code), `room code issued: ${team.code}`);
assert(state().netStatus === 'online', 'socket reports online');
await wait(400);
assert(txt().includes(team.code), 'room code shown in the crew panel');

// second player joins with a raw socket
const peer = new NodeWebSocket('ws://127.0.0.1:3000/ws');
await new Promise((res, rej) => { peer.on('open', res); peer.on('error', rej); });
peer.send(JSON.stringify({ t: 'join', code: team.code, playerId: 'peer-1', playerName: 'Grace' }));
await wait(500);
assert(state().room.players.length === 2, 'second player appears in the host UI');
assert(new Set(state().room.players.map((p) => p.role)).size === 2, 'roles auto-assigned without collision');

// peer (engineer) edits the bus -> host UI updates live
peer.send(JSON.stringify({ t: 'action', action: { type: 'setBus', slot: 'structure', partId: 'struct-comp' } }));
await wait(400);
assert(state().room.design.bus.structure === 'struct-comp', 'remote bus edit propagates to the host UI');

// peer tries to change the orbit (architect area) -> rejected
peer.send(JSON.stringify({ t: 'action', action: { type: 'patchDesign', patch: { orbitId: 'geo' } } }));
await wait(350);
assert(state().room.design.orbitId === null, 'role ownership enforced across the network');

// chat round-trip
peer.send(JSON.stringify({ t: 'action', action: { type: 'chat', text: 'Composite bus fitted — 26 kg saved' } }));
await wait(350);
assert(state().room.chat.some((m) => m.text.includes('26 kg saved')), 'crew chat propagates');
assert(txt().includes('26 kg saved'), 'chat message rendered in the UI');

// sign-off invalidation
state().dispatch({ type: 'lockIn', value: true });
await wait(300);
assert(state().room.lockedIn.includes('architect'), 'host sign-off recorded');
peer.send(JSON.stringify({ t: 'action', action: { type: 'setBus', slot: 'array', partId: 'array-large' } }));
await wait(350);
assert(state().room.lockedIn.length === 0, 'remote edit clears every sign-off');

peer.close();
await wait(400);
assert(state().room.players.find((p) => p.id === 'peer-1')?.connected === false, 'disconnect is reflected in the crew list');
state().leaveRoom();
await wait(400);
assert(state().room === null && state().netStatus === 'offline', 'leaving closes the socket and returns home');

/* ---------- competitive challenge ---------- */
console.log('\n  — challenge mode —');
const core = await import(`file://${path.join(root, 'server/game.bundle.mjs')}`);
const daily = core.dailyChallenge();
assert(txt().includes('Competitive challenge'), 'challenge card shown on the launch pad');
assert(txt().includes(daily.code), `today's challenge code displayed: ${daily.code}`);

await click('Play this challenge');
await wait(600);
const croom = state().room;
assert(croom?.challenge?.code === daily.code, 'challenge mission started');
assert(croom.design.scenarioId === daily.scenarioId, 'challenge objective applied');
assert(croom.sandbox === false, 'sandbox disabled in a challenge');

// the objective is locked in the UI
const scenarioBtns = [...document.querySelectorAll('button.select-card')].filter((b) =>
  core.SCENARIOS.some((sc) => (b.textContent || '').includes(sc.name)),
);
const offObjective = scenarioBtns.filter((b) => !(b.textContent || '').includes(core.scenarioById(daily.scenarioId).name));
assert(offObjective.length > 0 && offObjective.every((b) => b.disabled), 'other scenarios are disabled during a challenge');
assert(txt().includes('objective locked'), 'locked-objective notice shown');

// fly the challenge to completion with the baseline so it is launchable
state().dispatch({ type: 'loadDesign', design: core.suggestBaseline(daily.scenarioId, daily.difficulty) });
await wait(300);
state().dispatch({ type: 'startMission' });
await wait(500);
assert(state().room.sim.seed === daily.seed, 'flight uses the fixed challenge seed');

guard = 0;
while (guard++ < 400) {
  const s = state();
  const sim = s.room?.sim;
  if (!sim || sim.status === 'complete' || sim.status === 'failed') break;
  if (sim.pendingEvent && !sim.pendingEvent.resolved) {
    const def = core.eventById(sim.pendingEvent.defId);
    const opt = def.options.find((o) => !o.requiresReserve || sim.reserveM >= o.costM) ?? def.options[0];
    s.dispatch({ type: 'resolveEvent', optionId: opt.id });
  } else {
    s.dispatch({ type: 'advance', months: 1 });
  }
  await wait(3);
}
await wait(700);
assert(state().room.phase === 'debrief', 'challenge mission reached its debrief');
assert(txt().includes(`challenge ${daily.code}`), 'debrief shows the challenge badge');
assert(txt().includes(`Challenge ${daily.code} standings`), 'debrief shows the challenge leaderboard');

// re-fly keeps the seed
const seedBefore = state().room.sim.seed;
state().dispatch({ type: 'restart' });
await wait(400);
assert(state().room.sim.seed === seedBefore, 're-flying a challenge keeps conditions identical');

// create a custom challenge code from the share dialog
state().setModal('share');
await wait(250);
assert(txt().includes('Challenge another crew'), 'challenge creation offered in the share dialog');
await click('Create challenge code');
await wait(200);
// read the code from its own element, not from concatenated page text
const codeEl = [...document.querySelectorAll('div')].find((el) =>
  /^C[0-9A-Z]{2}-[0-9A-Z]{1,7}$/.test((el.textContent || '').trim()),
);
const customCode = codeEl ? codeEl.textContent.trim() : undefined;
assert(Boolean(customCode), `custom challenge code generated: ${customCode}`);
assert(core.challengeFromCode(customCode) !== null, 'generated code is valid and self-describing');
state().setModal(null);
await wait(150);

// entering a custom code loads that exact challenge
state().leaveRoom();
await wait(500);
const loaded = state().enterChallengeCode(customCode);
assert(loaded !== null && loaded.code === customCode, 'challenge code entry parses a custom code');
assert(state().enterChallengeCode('D261399') === null, 'an invalid date code is rejected in the UI');

console.log(`\n${errors.length === 0 ? '✅ PASS' : '⚠️  PASS with console errors'} — ${errors.length} console error(s)\n`);
if (errors.length) {
  errors.slice(0, 10).forEach((e) => console.log('   -', e.slice(0, 240)));
}
process.exit(errors.length > 0 ? 1 : 0);
