/**
 * HTTP team-transport tests.
 *
 * Vercel cannot hold WebSockets open, so team play there runs over HTTP polling.
 * These checks exercise that path against a real server: role enforcement,
 * presence, seat reclaim, host migration and concurrent-edit safety.
 *
 * Usage: node scripts/test-http.mjs [baseUrl]
 */
const BASE = process.argv[2] || process.env.MC_TEST_URL || 'http://127.0.0.1:3000';

let pass = 0;
let fail = 0;
const CI = Boolean(process.env.GITHUB_ACTIONS);

function ok(cond, label) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}`);
  } else {
    fail++;
    console.log(`  ✗ ${label}`);
    // Surface failures as GitHub annotations so they are readable from the
    // checks API even when raw log download is unavailable.
    if (CI) console.log(`::error title=HTTP suite::FAILED: ${label}`);
  }
}

// An unexpected throw would otherwise vanish into an opaque exit code.
process.on('uncaughtException', (e) => {
  console.log(`  ✗ unexpected error: ${e?.message}`);
  if (CI) console.log(`::error title=HTTP suite::CRASH: ${e?.stack?.slice(0, 600)}`);
  process.exit(1);
});
process.on('unhandledRejection', (e) => {
  console.log(`  ✗ unhandled rejection: ${e?.message ?? e}`);
  if (CI) console.log(`::error title=HTTP suite::REJECTION: ${String(e?.stack ?? e).slice(0, 600)}`);
  process.exit(1);
});

async function post(msg) {
  const res = await fetch(`${BASE}/api/room`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(msg),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* ignore */
  }
  return { status: res.status, body };
}

const act = (code, playerId, action) => post({ t: 'action', code, playerId, action });
const poll = (code, playerId) => post({ t: 'poll', code, playerId });
const uid = () => Math.random().toString(36).slice(2, 8);

console.log(`\nHTTP team transport → ${BASE}\n`);

/* ---- health advertises a usable transport ------------------------- */
const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
ok(health.ok === true, 'health responds');
ok(Array.isArray(health.transports) && health.transports.includes('http'), 'HTTP transport advertised');
console.log(`    storage driver: ${health.storage}`);

/* ---- create / join / roles ---------------------------------------- */
const arch = `a-${uid()}`;
const eng = `e-${uid()}`;
const created = await post({ t: 'create', playerId: arch, playerName: 'Ada' });
ok(created.status === 200 && created.body.state.players.length === 1, 'room created');
const code = created.body.code;
ok(/^[A-Z2-9]{5}$/.test(code), `room code is well formed (${code})`);
ok(created.body.state.strictRoles === true, 'team rooms enforce role ownership');

const joined = await post({ t: 'join', code, playerId: eng, playerName: 'Bo' });
ok(joined.body.state.players.length === 2, 'second crew member joined');
ok(joined.body.state.players.find((p) => p.id === eng).role === 'engineer', 'distinct role assigned');
ok(joined.body.state.chat.some((m) => /joined as/.test(m.text)), 'join announced in chat');

/* ---- role ownership ----------------------------------------------- */
const own = await act(code, eng, { type: 'setBus', slot: 'structure', partId: 'struct-alu' });
ok(own.body.state.design.bus.structure === 'struct-alu', 'engineer edits own bus slot');

const denied = await act(code, eng, { type: 'patchDesign', patch: { orbitId: 'sso-600' } });
ok(denied.body.state.design.orbitId !== 'sso-600', 'engineer cannot change the architect\'s orbit');
ok(denied.body.accepted === false, 'server explicitly reports a role-blocked edit');

const allowed = await act(code, arch, { type: 'patchDesign', patch: { orbitId: 'sso-600' } });
ok(allowed.body.state.design.orbitId === 'sso-600', 'architect sets the orbit');

const seen = await poll(code, eng);
ok(seen.body.state.design.orbitId === 'sso-600', 'poll delivers another crew member\'s edit');

/* ---- the revision-dedup regression -------------------------------- */
// setName deliberately does not bump design.revision. The transport must
// dedup on the store version instead, or renames would never reach the crew.
const beforeRename = await poll(code, arch);
const renamed = await act(code, eng, { type: 'setName', name: 'Renamed' });
ok(renamed.body.state.players.find((p) => p.id === eng).name === 'Renamed', 'crew rename applied');
ok(
  renamed.body.version > beforeRename.body.version,
  'store version advances even when design revision does not',
);
ok(
  renamed.body.state.revision === beforeRename.body.state.revision,
  'design revision unchanged by rename (why version is the dedup key)',
);

/* ---- chat ---------------------------------------------------------- */
const chat = await act(code, eng, { type: 'chat', text: 'power budget looks tight' });
ok(chat.body.state.chat.some((m) => m.text === 'power budget looks tight'), 'chat relayed to the room');

/* ---- capacity ------------------------------------------------------ */
await post({ t: 'join', code, playerId: `c-${uid()}`, playerName: 'Cy' });
await post({ t: 'join', code, playerId: `d-${uid()}`, playerName: 'Di' });
const fifth = await post({ t: 'join', code, playerId: `f-${uid()}`, playerName: 'Fi' });
ok(fifth.status === 400 && /full/i.test(fifth.body.error), 'fifth crew member refused');

/* ---- unknown room -------------------------------------------------- */
const missing = await poll('ZZZZZ', arch);
ok(missing.status === 404, 'unknown room returns 404');

/* ---- concurrent edits must not lose writes ------------------------- */
const cCode = (await post({ t: 'create', playerId: `h-${uid()}`, playerName: 'Host' })).body.code;
const p1 = `p1-${uid()}`;
const p2 = `p2-${uid()}`;
await post({ t: 'join', code: cCode, playerId: p1, playerName: 'One' });
await post({ t: 'join', code: cCode, playerId: p2, playerName: 'Two' });
const host = (await poll(cCode, p1)).body.state.hostId;

// Both write at once. The architect owns orbit+lifetime; the engineer owns
// structure. Two independent CAS retries should preserve BOTH changes.
const architect = (await poll(cCode, p1)).body.state.players.find((p) => p.role === 'architect').id;
const engineer = (await poll(cCode, p1)).body.state.players.find((p) => p.role === 'engineer').id;
await Promise.all([
  act(cCode, architect, { type: 'patchDesign', patch: { orbitId: 'polar-850' } }),
  act(cCode, engineer, { type: 'setBus', slot: 'structure', partId: 'struct-comp' }),
]);
const after = (await poll(cCode, host)).body.state;
ok(after.design.orbitId === 'polar-850', 'concurrent write A survived');
ok(after.design.bus.structure === 'struct-comp', 'concurrent write B survived');

/* ---- leave, host migration, seat reclaim --------------------------- */
const left = await post({ t: 'leave', code, playerId: arch });
ok(left.body.state.players.find((p) => p.id === arch).connected === false, 'leave marks crew disconnected');
ok(left.body.state.hostId !== arch, 'host migrated to a remaining crew member');

const reclaim = await post({ t: 'join', code, playerId: `n-${uid()}`, playerName: 'New' });
ok(reclaim.status === 200, 'a disconnected seat can be reclaimed when the crew is full');
ok(reclaim.body.state.players.length <= 4, 'roster never exceeds four');

/* ---- rejoin restores presence -------------------------------------- */
const back = await post({ t: 'join', code, playerId: eng, playerName: 'Bo' });
ok(back.body.state.players.find((p) => p.id === eng).connected === true, 'returning crew marked connected');
ok(back.body.state.players.length === reclaim.body.state.players.length, 'rejoin does not duplicate the seat');

/* ---- leaderboard --------------------------------------------------- */
const entry = {
  missionName: `HTTP Test ${uid()}`,
  scenarioId: 'wildfire',
  scenarioName: 'Wildfire Rapid Response',
  difficulty: 'cadet',
  score: 88,
  grade: 'A',
  teamSize: 2,
  crew: ['Ada', 'Bo'],
  sandbox: false,
};
const posted = await fetch(`${BASE}/api/leaderboard`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(entry),
}).then((r) => r.json());
ok(posted.ok === true && posted.entry.score === 88, 'score accepted');
ok(typeof posted.rank === 'number' && posted.rank >= 1, `rank returned (${posted.rank})`);

const board = await fetch(`${BASE}/api/leaderboard`).then((r) => r.json());
ok(board.entries.some((e) => e.id === posted.entry.id), 'score appears on the board');

const clamped = await fetch(`${BASE}/api/leaderboard`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...entry, score: 999 }),
}).then((r) => r.json());
ok(clamped.entry.score === 100, 'out-of-range score clamped to 100');

const rejected = await fetch(`${BASE}/api/leaderboard`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ score: 'nope' }),
});
ok(rejected.status === 400, 'malformed entry rejected');

/* ---- challenge endpoints ------------------------------------------- */
const daily = await fetch(`${BASE}/api/challenge/daily`).then((r) => r.json());
ok(/^D\d{6}$/.test(daily.challenge.code), `daily challenge resolves (${daily.challenge.code})`);

const cTag = `chal-${uid()}`;
await fetch(`${BASE}/api/leaderboard`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...entry, missionName: cTag, score: 71, challengeCode: daily.challenge.code }),
});
await fetch(`${BASE}/api/leaderboard`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...entry, missionName: `${cTag}-hi`, score: 95, challengeCode: daily.challenge.code }),
});
const cBoard = await fetch(`${BASE}/api/leaderboard?challenge=${daily.challenge.code}`).then((r) => r.json());
ok(cBoard.entries.every((e) => e.challengeCode === daily.challenge.code), 'challenge board is filtered');
ok(cBoard.entries[0].score >= cBoard.entries[cBoard.entries.length - 1].score, 'challenge board ranked by score');
ok(cBoard.entries.some((e) => e.missionName === cTag), 'tagged score present on challenge board');

const badCode = await fetch(`${BASE}/api/challenge/D261399`);
ok(badCode.status === 400, 'impossible challenge date rejected');

console.log(`\n${fail === 0 ? '✅ PASS' : '❌ FAIL'} — ${pass} passed, ${fail} failed\n`);
if (CI) console.log(`::notice title=HTTP suite::${pass} passed, ${fail} failed against ${BASE}`);
process.exit(fail === 0 ? 0 : 1);