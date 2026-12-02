import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  Copy, Check, Trash2, Upload, Download, Trophy, Users, Search, Rocket, Wrench,
  FlaskConical, Radio, Target, LogOut, Save, GitCompare, Wand2, AlertTriangle,
} from 'lucide-react';
import { useApp } from '../state/store';
import { Modal, Panel, Chip, Segmented, Empty } from './primitives';
import { SCENARIOS, DIFFICULTIES, ROLES, scenarioById, difficultyConfig } from '../core/scenarios';
import { derive, autoFly, buildReport, encodeDesign, decodeDesign, suggestBaseline, formatMoney, formatRate } from '../core';
import { createRoom } from '../core/room';
import { CreateChallenge, ChallengeBoard } from './ChallengePanel';
import { dailyChallenge } from '../core/challenge';

export function Modals() {
  const modal = useApp((s) => s.modal);
  const setModal = useApp((s) => s.setModal);
  const close = () => setModal(null);
  return (
    <>
      <HelpModal open={modal === 'help'} onClose={close} />
      <GlossaryModal open={modal === 'glossary'} onClose={close} />
      <LeaderboardModal open={modal === 'leaderboard'} onClose={close} />
      <SavesModal open={modal === 'saves'} onClose={close} />
      <ShareModal open={modal === 'share'} onClose={close} />
      <SettingsModal open={modal === 'settings'} onClose={close} />
      <CompareModal open={modal === 'compare'} onClose={close} />
    </>
  );
}

/* ================================================================== */
function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const markTutorial = useApp((s) => s.markTutorial);
  const [tab, setTab] = useState<'start' | 'resources' | 'team' | 'scoring'>('start');
  return (
    <Modal
      open={open}
      onClose={() => {
        markTutorial();
        onClose();
      }}
      title="How to play Mission Control"
      sub="A complete space mission in seven decisions — then fly it."
      width="max-w-4xl"
    >
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { id: 'start', label: 'Getting started' },
          { id: 'resources', label: 'The resources' },
          { id: 'team', label: 'Team roles' },
          { id: 'scoring', label: 'Scoring' },
        ]}
      />
      <div className="mt-4 space-y-3">
        {tab === 'start' && (
          <>
            <P>
              You are building a real mission concept. Work through the seven phases in order — each one narrows what is
              possible in the next. The resource strip at the top always shows whether your mission still closes.
            </P>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {[
                [<Target size={14} />, '1 · Brief', 'Choose the objective. It defines the science categories you must deliver, the minimum lifetime and the budget.'],
                [<Rocket size={14} />, '2–3 · Orbit & launch', 'Where you fly decides coverage, power, radiation and link distance. The launcher decides how many kilograms get there.'],
                [<Wrench size={14} />, '4 · Bus', 'Structure, power, battery, pointing, computer, radio, propulsion, thermal. This is the mass that is not science.'],
                [<FlaskConical size={14} />, '5 · Payload', 'Pick instruments that actually work in your orbit with your pointing and cooling. Watch the effectiveness bar.'],
                [<Radio size={14} />, '6 · Operations', 'Ground network, staffing, testing, reserve, lifetime and data policy. This is where the link budget is won or lost.'],
                [<Check size={14} />, '7 · Review & fly', 'Fix every blocking check, then launch. Fly month by month, handle anomalies, and read the debrief.'],
              ].map(([icon, title, text], i) => (
                <div key={i} className="panel-flat p-3">
                  <div className="flex items-center gap-2 text-sky-300">
                    {icon}
                    <span className="text-[12.5px] font-semibold text-slate-100">{title}</span>
                  </div>
                  <p className="text-[11.5px] text-slate-400 mt-1.5 leading-relaxed">{text}</p>
                </div>
              ))}
            </div>
            <Panel flat className="p-3 border-amber-500/25">
              <div className="flex items-center gap-2 mb-1">
                <Wand2 size={13} className="text-amber-400" />
                <span className="text-[12.5px] font-semibold text-amber-200">If you are new to this</span>
              </div>
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Use <b>Start from a reference baseline</b> on the home screen, or <b>Suggest baseline</b> in the review
                phase. You get a complete working mission. Then change one thing at a time and watch what breaks — that
                is the fastest way to learn the trade-offs.
              </p>
            </Panel>
            <P>
              Every number in the interface has a small <span className="info-dot inline-flex align-middle">?</span> next
              to it. Click it for a plain-language explanation of the engineering behind the number.
            </P>
          </>
        )}

        {tab === 'resources' && (
          <>
            <P> Six resources have to close at the same time. Improving one usually costs another.</P>
            {[
              ['Budget', 'Build + launch + (operations × years) + testing + reserve. Unspent budget improves your efficiency score, but starving testing raises risk.', '#a3e635'],
              ['Mass', 'Launcher capacity to LEO × the orbit factor. GEO keeps ~40%, the Moon ~30%, Mars ~20%. Keep 10–20% margin.', '#38bdf8'],
              ['Power', 'Array output × sunlight fraction × distance factor × degradation must exceed bus load plus each instrument × its duty cycle. Batteries must cover the longest eclipse.', '#fbbf24'],
              ['Data', 'Instruments generate all day; you transmit only during ground contacts. Rate falls with distance squared. Whatever does not fit is overwritten and lost.', '#a78bfa'],
              ['Delta-v', 'One insertion burn plus station keeping × years. Without enough, the orbit decays or the insertion fails.', '#fb923c'],
              ['Time & risk', 'Development months, operational years, and the reliability you buy with better parts and more testing.', '#22d3ee'],
            ].map(([name, text, color]) => (
              <div key={name} className="panel-flat p-3">
                <div className="text-[12.5px] font-semibold mb-1" style={{ color }}>{name}</div>
                <p className="text-[11.5px] text-slate-300 leading-relaxed">{text}</p>
              </div>
            ))}
          </>
        )}

        {tab === 'team' && (
          <>
            <P>
              Create a team room and share the five-character code or invite link. Up to four people edit the same
              mission live. In strict mode each area can only be changed by its owner, so you must talk to each other.
            </P>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {ROLES.map((r) => (
                <div key={r.id} className="panel-flat p-3" style={{ borderColor: `${r.color}44` }}>
                  <div className="text-[12.5px] font-semibold" style={{ color: r.color }}>{r.name}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{r.owns}</div>
                  <p className="text-[11.5px] text-slate-300 mt-1.5 leading-relaxed">{r.teach}</p>
                </div>
              ))}
            </div>
            <Panel flat className="p-3 border-violet-500/25">
              <p className="text-[11.5px] text-slate-300 leading-relaxed">
                Everyone must sign off the design before launch (the host can override). During flight the Flight
                Director — or the host — runs the clock and makes the anomaly calls. Use the crew channel to argue for
                your priorities: coordination is worth up to 5 points of the final score, and some in-flight events are
                literally about negotiating between teams.
              </p>
            </Panel>
          </>
        )}

        {tab === 'scoring' && (
          <>
            <P>The mission score is out of 100 and rewards six different things:</P>
            {[
              ['Mission objectives', 35, 'Fraction of each science target delivered. This is the definition of success.'],
              ['Science return', 20, 'Total science against 150% of the requirement — rewards over-delivering.'],
              ['Resource efficiency', 15, 'Unspent budget, mass margin, power margin and the fraction of data returned.'],
              ['Survival & reliability', 15, 'Lifetime flown, final spacecraft health, and a clean launch.'],
              ['In-flight decisions', 10, 'How sound your anomaly responses were, judged against engineering practice.'],
              ['Team coordination / design coherence', 5, 'Roles engaged and communication in team play; open warnings in solo.'],
            ].map(([label, max, text]) => (
              <div key={label as string} className="panel-flat p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[12.5px] font-semibold text-slate-100">{label}</span>
                  <Chip color="#38bdf8">{max} pts</Chip>
                </div>
                <p className="text-[11.5px] text-slate-400 leading-relaxed">{text}</p>
              </div>
            ))}
            <P>
              Grades: S ≥ 92, A ≥ 82, B ≥ 70, C ≥ 58, D ≥ 45, otherwise E. A lost mission is capped at 44 points — but the
              debrief still explains exactly what went wrong, which is the point.
            </P>
          </>
        )}
      </div>
    </Modal>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] text-slate-300 leading-relaxed">{children}</p>;
}

/* ================================================================== */
const GLOSSARY: { term: string; def: string; group: string }[] = [
  { term: 'Delta-v (Δv)', def: 'The total change in velocity a spacecraft can perform with its propellant, measured in metres per second. Every manoeuvre spends it and it never comes back.', group: 'Propulsion' },
  { term: 'Station keeping', def: 'Small regular burns that hold an orbit against drag, gravity irregularities or third-body pull. It is a yearly cost, so multiply it by the mission lifetime.', group: 'Propulsion' },
  { term: 'Orbit insertion', def: 'The single must-work burn that captures a spacecraft into orbit around its destination. Fail it and the spacecraft flies past forever.', group: 'Propulsion' },
  { term: 'Ion / solar-electric propulsion', def: 'Very efficient engines that produce tiny thrust for months. They need a lot of electrical power while firing and cannot do a fast insertion burn.', group: 'Propulsion' },
  { term: 'Sun-synchronous orbit', def: 'A near-polar orbit whose plane rotates with the Sun, so the spacecraft crosses each latitude at the same local time. Images are always lit the same way.', group: 'Orbits' },
  { term: 'Geostationary orbit', def: 'At 35 786 km the orbital period is one day, so the satellite appears fixed over one point on the equator. Continuous contact, but it never sees the poles.', group: 'Orbits' },
  { term: 'Molniya orbit', def: 'A highly elliptical orbit that spends most of its 12-hour period near apogee over high latitudes — useful where GEO cannot see.', group: 'Orbits' },
  { term: 'Lagrange point L2', def: 'A balance point 1.5 million km beyond Earth where Sun, Earth and Moon stay behind the spacecraft. Ideal for cold, stable telescopes.', group: 'Orbits' },
  { term: 'Eclipse', def: 'The part of each orbit spent in the planet’s shadow. Solar arrays produce nothing, so the battery must carry the whole spacecraft load.', group: 'Power' },
  { term: 'Watt-hour (Wh)', def: 'Energy: one watt drawn for one hour. Battery energy must exceed load × eclipse hours, plus margin for depth of discharge.', group: 'Power' },
  { term: 'End-of-life power', def: 'Solar cells lose a few percent of output per year in radiation. A design must close at the end of the mission, not just on day one.', group: 'Power' },
  { term: 'RTG', def: 'Radioisotope thermoelectric generator: heat from decaying plutonium becomes electricity. Works without sunlight, but heavy and very expensive.', group: 'Power' },
  { term: 'Link budget', def: 'The accounting of transmitted power, antenna gain, distance loss and receiver sensitivity that determines your usable data rate.', group: 'Communications' },
  { term: 'Inverse-square loss', def: 'Received radio power falls with the square of distance. Twice as far means one quarter the signal — the central problem of deep-space missions.', group: 'Communications' },
  { term: 'High-gain antenna', def: 'A dish that concentrates radio power into a narrow beam. Doubling the diameter quadruples the gain, but it must be pointed accurately.', group: 'Communications' },
  { term: 'Optical (laser) communication', def: 'Uses light instead of radio for far higher data rates. Needs arcsecond pointing and cannot pass through cloud.', group: 'Communications' },
  { term: 'Deep Space Network', def: 'The 34 m and 70 m dishes that can recover interplanetary signals. Beyond the Moon there is no substitute.', group: 'Communications' },
  { term: 'Ground contact / pass', def: 'The window when a ground station can see the spacecraft. A single LEO station gets roughly 10 minutes, five or six times a day.', group: 'Communications' },
  { term: 'Duty cycle', def: 'The fraction of time an instrument can actually operate. A radar may only run 25% of the day because of its power demand.', group: 'Payload' },
  { term: 'Pointing accuracy', def: 'How steadily the spacecraft holds a direction, in degrees. Sharp imagers need ≤0.02°; a space telescope needs ≤0.005°.', group: 'Payload' },
  { term: 'Reaction wheels', def: 'Spinning flywheels that exchange momentum with the spacecraft to point it. The most common mechanical failure on small satellites.', group: 'Spacecraft' },
  { term: 'Star tracker', def: 'A camera that recognises star patterns to determine attitude to a few arcseconds.', group: 'Spacecraft' },
  { term: 'Radiation hardness', def: 'How well electronics survive energetic particles. Commercial parts are cheap but suffer single-event upsets and cumulative damage.', group: 'Spacecraft' },
  { term: 'Single-event upset', def: 'A particle strike that flips a memory bit, often rebooting the computer. Error-correcting memory and scrubbing software mitigate it.', group: 'Spacecraft' },
  { term: 'Van Allen belts', def: 'Regions of trapped charged particles around Earth. Medium orbits sit inside them and are extremely hostile to electronics.', group: 'Environment' },
  { term: 'South Atlantic Anomaly', def: 'A dip in Earth’s magnetic field where trapped protons reach low altitude, giving even LEO spacecraft a radiation dose.', group: 'Environment' },
  { term: 'Atmospheric drag', def: 'Residual atmosphere slows low satellites, lowering their orbit. It gets worse at solar maximum when the atmosphere expands.', group: 'Environment' },
  { term: 'Micrometeoroid', def: 'A tiny natural particle moving at kilometres per second. Impacts are routine; robust design decides whether they matter.', group: 'Environment' },
  { term: 'Mass margin', def: 'The difference between spacecraft mass and launch capacity. Programmes keep 10–20% because hardware always grows during development.', group: 'Programme' },
  { term: 'Contingency reserve', def: 'Money held back for in-flight problems. Without it, some recovery options simply are not available.', group: 'Programme' },
  { term: 'Qualification testing', def: 'Vibration, thermal-vacuum and software testing before launch. Finds faults where they are cheap to fix.', group: 'Programme' },
  { term: 'Safe mode', def: 'A minimal, robust spacecraft state that points the arrays at the Sun and waits for instructions. It loses science and saves missions.', group: 'Operations' },
];

function GlossaryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const groups = Array.from(new Set(GLOSSARY.map((g) => g.group)));
  const [group, setGroup] = useState<string>('all');
  const list = GLOSSARY.filter(
    (g) =>
      (group === 'all' || g.group === group) &&
      (q.trim() === '' || `${g.term} ${g.def}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <Modal open={open} onClose={onClose} title="Concept glossary" sub="Plain-language explanations of every idea the game uses." width="max-w-3xl">
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input type="text" value={q} placeholder="Search concepts…" onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} />
        </div>
        <select value={group} onChange={(e) => setGroup(e.target.value)} className="w-auto">
          <option value="all">All groups</option>
          {groups.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        {list.map((g) => (
          <div key={g.term} className="panel-flat p-3">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-semibold text-sky-200">{g.term}</span>
              <Chip color="#64748b">{g.group}</Chip>
            </div>
            <p className="text-[11.5px] text-slate-300 mt-1 leading-relaxed">{g.def}</p>
          </div>
        ))}
        {list.length === 0 && <Empty title="No matching concept" sub="Try a different search term." />}
      </div>
    </Modal>
  );
}

/* ================================================================== */
function LeaderboardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const leaderboard = useApp((s) => s.leaderboard);
  const refresh = useApp((s) => s.refreshLeaderboard);
  const room = useApp((s) => s.room);
  const [scenario, setScenario] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [tab, setTab] = useState<'all' | 'challenge'>('all');
  const today = useMemo(() => dailyChallenge(), []);
  const challengeCode = room?.challenge?.code ?? today.code;
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);
  const list = leaderboard.filter(
    (e) => (scenario === 'all' || e.scenarioId === scenario) && (difficulty === 'all' || e.difficulty === difficulty),
  );
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mission board"
      sub="Every completed mission flown on this server, ranked by score."
      width="max-w-3xl"
      footer={<button className="btn btn-sm" onClick={() => void refresh()}>Refresh</button>}
    >
      <div className="mb-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { id: 'all', label: 'All missions' },
            { id: 'challenge', label: room?.challenge ? `Challenge ${room.challenge.code}` : `Daily ${today.code}` },
          ]}
        />
      </div>
      {tab === 'challenge' ? (
        <ChallengeBoard code={challengeCode} />
      ) : (
      <>
      <div className="flex flex-wrap gap-2 mb-3">
        <select value={scenario} onChange={(e) => setScenario(e.target.value)} className="w-auto">
          <option value="all">All scenarios</option>
          {SCENARIOS.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-auto">
          <option value="all">All difficulties</option>
          {DIFFICULTIES.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>
      {list.length === 0 ? (
        <Empty icon={<Trophy size={26} />} title="No missions logged yet" sub="Fly a mission to completion and its score will appear here." />
      ) : (
        <div className="space-y-1.5">
          {list.map((e, i) => {
            const sc = scenarioById(e.scenarioId);
            return (
              <div key={e.id} className="panel-flat px-3 py-2.5 flex items-center gap-3">
                <span className="tele text-[13px] text-slate-500 w-6 flex-none">{i + 1}</span>
                <span className="text-[16px] flex-none">{sc.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-slate-100 truncate">{e.missionName}</div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {sc.name} · {difficultyConfig(e.difficulty).name}
                    {e.crew.length > 0 && ` · ${e.crew.join(', ')}`}
                  </div>
                </div>
                {e.sandbox && <Chip color="#34d399">sandbox</Chip>}
                {e.teamSize > 1 && (
                  <Chip color="#a78bfa"><Users size={10} /> {e.teamSize}</Chip>
                )}
                <span className="tele text-[15px] text-sky-300 flex-none w-8 text-right">{e.score}</span>
                <span className="tele text-[14px] text-amber-300 flex-none w-4 text-right">{e.grade}</span>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}
    </Modal>
  );
}

/* ================================================================== */
function SavesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saves = useApp((s) => s.saves);
  const refreshSaves = useApp((s) => s.refreshSaves);
  const loadSaved = useApp((s) => s.loadSaved);
  const deleteSaved = useApp((s) => s.deleteSaved);
  const saveCurrent = useApp((s) => s.saveCurrent);
  const importCode = useApp((s) => s.importCode);
  const room = useApp((s) => s.room);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (open) refreshSaves();
  }, [open, refreshSaves]);

  return (
    <Modal open={open} onClose={onClose} title="Design hangar" sub="Saved mission designs on this device, plus import by code." width="max-w-3xl">
      {room && (
        <button className="btn btn-primary btn-sm mb-3" onClick={saveCurrent}>
          <Save size={13} /> Save the current design
        </button>
      )}
      <div className="panel-flat p-3 mb-3">
        <div className="label mb-2">Import a design code</div>
        <div className="flex gap-2">
          <input type="text" value={code} placeholder="MC1.eyJzY2Vu…" onChange={(e) => setCode(e.target.value)} />
          <button className="btn btn-sm flex-none" disabled={!code.trim()} onClick={() => importCode(code)}>
            <Download size={13} /> Import
          </button>
        </div>
      </div>
      {saves.length === 0 ? (
        <Empty icon={<Upload size={26} />} title="Nothing saved yet" sub="Save a design from the review phase or the debrief to keep it here." />
      ) : (
        <div className="space-y-1.5">
          {saves.map((s) => {
            const sc = scenarioById(s.scenarioId);
            return (
              <div key={s.id} className="panel-flat px-3 py-2.5 flex items-center gap-3">
                <span className="text-[16px] flex-none">{sc.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-slate-100 truncate">{s.name}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {sc.name} · {new Date(s.at).toLocaleDateString()}
                    {s.score != null && ` · scored ${s.score}`}
                  </div>
                </div>
                <button className="btn btn-xs flex-none" onClick={() => loadSaved(s)} disabled={!room}>
                  Load
                </button>
                <button className="btn btn-xs flex-none" onClick={() => deleteSaved(s.id)} title="Delete">
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {!room && <p className="text-[11.5px] text-amber-300 mt-3">Start or join a mission first, then load a design into it.</p>}
    </Modal>
  );
}

/* ================================================================== */
function ShareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const room = useApp((s) => s.room);
  const toast = useApp((s) => s.toast);
  const [copied, setCopied] = useState<string | null>(null);
  if (!room) return <Modal open={open} onClose={onClose} title="Share"><Empty title="No active mission" /></Modal>;
  const code = encodeDesign(room.design);
  const invite = `${location.origin}${location.pathname}?room=${room.code}`;
  const summary = [
    `MISSION CONTROL — ${room.design.missionName}`,
    `Scenario: ${scenarioById(room.design.scenarioId).name} (${room.design.difficulty})`,
    room.report ? `Score: ${room.report.total}/100 (${room.report.grade})` : '',
    `Design code: ${code}`,
  ].filter(Boolean).join('\n');

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      toast('Copied to clipboard.', 'good');
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast('Copy failed — select the text and copy manually.', 'bad');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Share this mission" sub="Anyone can paste a design code to load an exact copy of your spacecraft." width="max-w-2xl">
      <div className="space-y-3">
        <div className="panel-flat p-3">
          <div className="label mb-2">Design code</div>
          <textarea readOnly value={code} rows={4} className="mono text-[11px]" />
          <button className="btn btn-sm mt-2" onClick={() => copy(code, 'code')}>
            {copied === 'code' ? <Check size={13} /> : <Copy size={13} />} Copy design code
          </button>
        </div>
        <div className="panel-flat p-3">
          <div className="label mb-2">Mission summary</div>
          <textarea readOnly value={summary} rows={4} className="mono text-[11px]" />
          <button className="btn btn-sm mt-2" onClick={() => copy(summary, 'summary')}>
            {copied === 'summary' ? <Check size={13} /> : <Copy size={13} />} Copy summary
          </button>
        </div>
        <CreateChallenge />
        {room.mode === 'team' && (
          <div className="panel-flat p-3 border-sky-500/30">
            <div className="label mb-2">Team invite link</div>
            <input readOnly value={invite} className="mono text-[11px]" />
            <div className="flex gap-2 mt-2">
              <button className="btn btn-sm" onClick={() => copy(invite, 'invite')}>
                {copied === 'invite' ? <Check size={13} /> : <Copy size={13} />} Copy link
              </button>
              <button className="btn btn-sm" onClick={() => copy(room.code, 'room')}>
                Copy code {room.code}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ================================================================== */
function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const setModal = useApp((s) => s.setModal);
  const leaveRoom = useApp((s) => s.leaveRoom);
  const saveCurrent = useApp((s) => s.saveCurrent);
  const playerId = useApp((s) => s.playerId);
  if (!room) return <Modal open={open} onClose={onClose} title="Mission menu"><Empty title="No active mission" /></Modal>;
  const isHost = room.hostId === playerId;
  return (
    <Modal open={open} onClose={onClose} title="Mission menu" sub={`${room.design.missionName} · ${scenarioById(room.design.scenarioId).name}`} width="max-w-xl">
      <div className="space-y-3">
        <div className="panel-flat p-3">
          <div className="label mb-2">Mission name</div>
          <input
            type="text"
            value={room.design.missionName}
            maxLength={30}
            onChange={(e) => dispatch({ type: 'patchDesign', patch: { missionName: e.target.value } })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-sm" onClick={saveCurrent}><Save size={13} /> Save design</button>
          <button className="btn btn-sm" onClick={() => setModal('saves')}><Upload size={13} /> Hangar</button>
          <button className="btn btn-sm" onClick={() => setModal('share')}><Copy size={13} /> Share</button>
          <button className="btn btn-sm" onClick={() => setModal('leaderboard')}><Trophy size={13} /> Mission board</button>
          <button className="btn btn-sm" onClick={() => setModal('help')}><FlaskConical size={13} /> How to play</button>
          <button className="btn btn-sm" onClick={() => setModal('glossary')}><Search size={13} /> Glossary</button>
        </div>
        {isHost && (
          <div className="panel-flat p-3 space-y-2">
            <div className="label">Host actions</div>
            <button
              className="btn btn-sm w-full"
              onClick={() => {
                dispatch({ type: 'loadDesign', design: suggestBaseline(room.design.scenarioId, room.design.difficulty) });
                onClose();
              }}
            >
              <Wand2 size={13} /> Replace with a reference baseline
            </button>
            {room.sim && (
              <button className="btn btn-sm w-full" onClick={() => { dispatch({ type: 'restart' }); onClose(); }}>
                <Rocket size={13} /> Re-fly the current design
              </button>
            )}
            {room.mode === 'team' && (
              <button className="btn btn-sm w-full" onClick={() => dispatch({ type: 'setStrictRoles', value: !room.strictRoles })}>
                <Users size={13} /> {room.strictRoles ? 'Switch to open editing' : 'Switch to strict role ownership'}
              </button>
            )}
          </div>
        )}
        <button className="btn btn-sm w-full border-rose-500/40 text-rose-300" onClick={() => { leaveRoom(); onClose(); }}>
          <LogOut size={13} /> Exit to launch pad
        </button>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Solo missions are saved automatically in this browser. Team rooms live on the server and stay open while
          someone is connected.
        </p>
      </div>
    </Modal>
  );
}

/* ================================================================== */
function CompareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const room = useApp((s) => s.room);
  const saves = useApp((s) => s.saves);
  const compareDesign = useApp((s) => s.compareDesign);
  const setCompare = useApp((s) => s.setCompare);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const other = compareDesign;
  const rows = useMemo(() => {
    if (!room || !other) return null;
    const a = derive(room.design, room.sandbox);
    const b = derive(other, room.sandbox);
    const simA = autoFly(room.design, a, 424242, room.players.length);
    const simB = autoFly(other, b, 424242, room.players.length);
    const base = createRoom({ mode: 'solo', playerId: 'x', playerName: 'x', design: room.design, code: 'CMP' });
    const repA = buildReport({ ...base, sim: simA, design: room.design }, a);
    const repB = buildReport({ ...base, sim: simB, design: other }, b);
    return { a, b, repA, repB };
  }, [room, other]);

  if (!room) return <Modal open={open} onClose={onClose} title="Compare designs"><Empty title="No active mission" /></Modal>;

  const metrics: [string, (d: ReturnType<typeof derive>) => string, (d: ReturnType<typeof derive>) => number][] = [
    ['Mass', (d) => `${d.massKg.toFixed(0)} kg`, (d) => d.massKg],
    ['Launch margin', (d) => `${(d.massMarginPct * 100).toFixed(0)}%`, (d) => d.massMarginPct],
    ['Power margin', (d) => `${d.powerMarginW.toFixed(0)} W`, (d) => d.powerMarginW],
    ['Data returned', (d) => `${(d.returnedFraction * 100).toFixed(0)}%`, (d) => d.returnedFraction],
    ['Link rate', (d) => formatRate(d.linkMbps), (d) => d.linkMbps],
    ['Science rate', (d) => `${d.sciencePerDay.toFixed(2)} pts/d`, (d) => d.sciencePerDay],
    ['Total cost', (d) => formatMoney(d.costTotalM), (d) => -d.costTotalM],
    ['Reliability', (d) => `${(d.reliability * 100).toFixed(0)}%`, (d) => d.reliability],
    ['Blocking issues', (d) => `${d.blockers}`, (d) => -d.blockers],
  ];

  return (
    <Modal open={open} onClose={onClose} title="Compare two designs" sub="Both are flown with the same random seed by a conservative auto-pilot, so the comparison is fair." width="max-w-3xl">
      <div className="space-y-3">
        <div className="panel-flat p-3">
          <div className="label mb-2">Choose a design to compare against</div>
          <div className="flex flex-wrap gap-2">
            {saves.slice(0, 8).map((s) => (
              <button key={s.id} className="btn btn-xs" onClick={() => setCompare(s.design)}>
                {s.name}
              </button>
            ))}
            {saves.length === 0 && <span className="text-[11.5px] text-slate-500">No saved designs yet — paste a code below.</span>}
          </div>
          <div className="flex gap-2 mt-2.5">
            <input type="text" value={code} placeholder="Paste a design code (MC1.…)" onChange={(e) => setCode(e.target.value)} />
            <button
              className="btn btn-sm flex-none"
              onClick={() => {
                const d = decodeDesign(code);
                if (!d) return setError('That code could not be read.');
                setError(null);
                setCompare(d);
              }}
            >
              <GitCompare size={13} /> Compare
            </button>
          </div>
          {error && <div className="text-[11.5px] text-rose-300 mt-2 flex items-center gap-1.5"><AlertTriangle size={12} />{error}</div>}
        </div>

        {rows && other && (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
              <div className="panel-flat p-3 text-center">
                <div className="label">Current</div>
                <div className="text-[13px] font-semibold text-slate-100 truncate">{room.design.missionName}</div>
                <div className="tele text-[26px] text-sky-300 mt-1">{rows.repA.total}</div>
                <Chip color="#38bdf8">grade {rows.repA.grade}</Chip>
              </div>
              <span className="text-slate-600 text-[13px]">vs</span>
              <div className="panel-flat p-3 text-center">
                <div className="label">Comparison</div>
                <div className="text-[13px] font-semibold text-slate-100 truncate">{other.missionName || 'Imported design'}</div>
                <div className="tele text-[26px] text-violet-300 mt-1">{rows.repB.total}</div>
                <Chip color="#a78bfa">grade {rows.repB.grade}</Chip>
              </div>
            </div>
            <div className="panel-flat overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-3 py-2 border-b border-[#1e2b45]">
                <span className="label">Metric</span>
                <span className="label text-sky-400 w-[92px] text-right">current</span>
                <span className="label text-violet-400 w-[92px] text-right">comparison</span>
              </div>
              {metrics.map(([label, fmt, num]) => {
                const av = num(rows.a);
                const bv = num(rows.b);
                const aWins = av > bv;
                const bWins = bv > av;
                return (
                  <div key={label} className="grid grid-cols-[1fr_auto_auto] gap-2 px-3 py-1.5 border-b border-[#131f36] last:border-0 items-center">
                    <span className="text-[11.5px] text-slate-400">{label}</span>
                    <span className={clsx('tele text-[11.5px] w-[92px] text-right', aWins ? 'text-emerald-300' : 'text-slate-300')}>{fmt(rows.a)}</span>
                    <span className={clsx('tele text-[11.5px] w-[92px] text-right', bWins ? 'text-emerald-300' : 'text-slate-300')}>{fmt(rows.b)}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11.5px] text-slate-500 leading-relaxed">
              Green marks the better value for that metric — not necessarily the better mission. A design can win every
              margin and still miss its objectives. Look at the score and the objective results together.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
