import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Rocket, Users, FlaskConical, Trophy, BookOpen, ArrowRight, Play, LogIn, Sparkles,
  Gauge, Orbit as OrbitIcon, Radio, Wand2, Loader2, AlertTriangle,
} from 'lucide-react';
import { useApp } from '../state/store';
import { SCENARIOS, DIFFICULTIES, scenarioById } from '../core/scenarios';
import { ORBITS } from '../core/orbits';
import { Panel, Chip, Segmented, SectionTitle, InfoTip } from '../ui/primitives';
import { OrbitDiagram } from '../ui/OrbitDiagram';
import { ChallengeCard } from '../ui/ChallengePanel';
import { SpacecraftView } from '../ui/SpacecraftView';
import { suggestBaseline, formatMoney } from '../core/derive';
import { difficultyConfig } from '../core/scenarios';
import type { Difficulty } from '../core/types';

type Mode = 'solo' | 'team' | 'sandbox';

export function Home() {
  const playerName = useApp((s) => s.playerName);
  const setIdentity = useApp((s) => s.setIdentity);
  const startSolo = useApp((s) => s.startSolo);
  const createTeam = useApp((s) => s.createTeam);
  const joinTeam = useApp((s) => s.joinTeam);
  const resumeSolo = useApp((s) => s.resumeSolo);
  const setModal = useApp((s) => s.setModal);
  const netStatus = useApp((s) => s.netStatus);
  const toast = useApp((s) => s.toast);
  const refreshLeaderboard = useApp((s) => s.refreshLeaderboard);
  const leaderboard = useApp((s) => s.leaderboard);

  const [mode, setMode] = useState<Mode>('solo');
  const [scenarioId, setScenarioId] = useState('wildfire');
  const [difficulty, setDifficulty] = useState<Difficulty>('cadet');
  const [name, setName] = useState(playerName);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSave, setHasSave] = useState(false);
  const [joinMode, setJoinMode] = useState(false);

  useEffect(() => {
    try {
      setHasSave(Boolean(localStorage.getItem('mission-control.solo.v1')));
    } catch {
      /* ignore */
    }
    const params = new URLSearchParams(location.search);
    const room = params.get('room');
    if (room) {
      setCode(room.toUpperCase());
      setMode('team');
      setJoinMode(true);
    }
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  const scenario = scenarioById(scenarioId);
  const diff = difficultyConfig(difficulty);
  const demoDesign = suggestBaseline(scenarioId, difficulty);
  const previewOrbit = ORBITS.find((o) => o.id === demoDesign.orbitId) ?? ORBITS[1];

  const commitName = () => {
    const clean = name.trim() || 'Commander';
    setName(clean);
    setIdentity(clean);
    return clean;
  };

  const launchSolo = (baseline: boolean) => {
    commitName();
    startSolo(scenarioId, difficulty, mode === 'sandbox', baseline);
  };

  const doTeam = async () => {
    setError(null);
    commitName();
    setBusy(true);
    try {
      if (joinMode) {
        if (code.trim().length < 4) throw new Error('Enter the five-character room code.');
        await joinTeam(code);
      } else {
        await createTeam(scenarioId, difficulty, mode === 'sandbox');
      }
    } catch (e) {
      setError((e as Error).message);
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative z-10 h-full scroll">
      <div className="max-w-[1240px] mx-auto px-4 py-6 sm:py-10">
        {/* ---------- hero ---------- */}
        <div className="grid lg:grid-cols-[1.15fr_1fr] gap-8 items-center">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <Chip color="#38bdf8">2026 NASA Space Apps Challenge</Chip>
              <Chip color="#fbbf24">Games · Intermediate · Beginner/Youth</Chip>
            </div>
            <h1 className="text-[40px] sm:text-[54px] leading-[0.95] font-bold tracking-tight text-slate-50">
              MISSION
              <br />
              <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                CONTROL
              </span>
            </h1>
            <p className="text-[15px] text-slate-300 mt-4 leading-relaxed max-w-xl">
              Design a complete space mission — objective, orbit, rocket, spacecraft, instruments and ground network —
              then fly it month by month against real engineering constraints. Every choice spends something you cannot
              get back.
            </p>
            <div className="flex flex-wrap gap-2 mt-5">
              {[
                [<OrbitIcon size={12} />, '10 orbits'],
                [<Rocket size={12} />, '5 launch vehicles'],
                [<Gauge size={12} />, '30 bus components'],
                [<FlaskConical size={12} />, '20 instruments'],
                [<Radio size={12} />, '22 in-flight events'],
                [<Users size={12} />, 'teams of up to 4'],
              ].map(([icon, label], i) => (
                <span key={i} className="chip">
                  <span className="text-sky-400">{icon}</span>
                  {label}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mt-6">
              <button className="btn" onClick={() => setModal('help')}>
                <BookOpen size={14} /> How to play
              </button>
              <button className="btn" onClick={() => setModal('glossary')}>
                <Sparkles size={14} /> Concept glossary
              </button>
              <button className="btn" onClick={() => setModal('leaderboard')}>
                <Trophy size={14} /> Mission board
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="relative"
          >
            <Panel className="p-4 overflow-hidden" glow>
              <div className="flex items-center justify-between mb-2">
                <span className="label">Live preview · {scenario.name}</span>
                <Chip color={scenario.accent}>{scenario.emoji}</Chip>
              </div>
              <div className="grid grid-cols-2 gap-2 items-center">
                <div className="flex justify-center">
                  <OrbitDiagram orbit={previewOrbit} size={210} />
                </div>
                <div className="flex justify-center">
                  <SpacecraftView design={demoDesign} size={200} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                {[
                  ['Budget', formatMoney(scenario.budgetM * diff.budgetFactor), '#a3e635'],
                  ['Lifetime', `${scenario.minLifetimeYears}+ yr`, '#22d3ee'],
                  ['Orbit', previewOrbit.short, '#38bdf8'],
                ].map(([k, v, c]) => (
                  <div key={k} className="panel-flat p-2 text-center">
                    <div className="label text-[8.5px]">{k}</div>
                    <div className="tele text-[12px] mt-0.5" style={{ color: c }}>{v}</div>
                  </div>
                ))}
              </div>
            </Panel>
          </motion.div>
        </div>

        {/* ---------- resume ---------- */}
        {hasSave && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-8">
            <Panel className="p-3.5 border-sky-500/35 flex flex-wrap items-center gap-3">
              <Play size={15} className="text-sky-400" />
              <span className="text-[12.5px] text-slate-300 flex-1 min-w-[200px]">
                You have a mission in progress on this device.
              </span>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (!resumeSolo()) toast('Could not restore the saved mission.', 'bad');
                }}
              >
                Resume mission <ArrowRight size={13} />
              </button>
            </Panel>
          </motion.div>
        )}

        {/* ---------- competitive challenge ---------- */}
        <div className="mt-8">
          <ChallengeCard />
        </div>

        {/* ---------- setup ---------- */}
        <div className="mt-8 grid lg:grid-cols-[1fr_360px] gap-4">
          <Panel className="p-4" glow>
            <SectionTitle title="Start a mission" sub="Pick how you want to play, then choose the objective you will chase." />

            <div className="grid sm:grid-cols-3 gap-2.5">
              {([
                ['solo', 'Solo mission', 'Design and fly the whole mission yourself.', <Rocket size={16} />],
                ['team', 'Team mission', 'Up to four people, four roles, one shared spacecraft.', <Users size={16} />],
                ['sandbox', 'Sandbox', 'Unlimited budget. Physics still applies.', <FlaskConical size={16} />],
              ] as const).map(([id, title, desc, icon]) => (
                <button key={id} className="select-card" data-active={mode === id} onClick={() => setMode(id)}>
                  <span className="text-sky-400">{icon}</span>
                  <div className="text-[13px] font-semibold text-slate-100 mt-2">{title}</div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{desc}</p>
                </button>
              ))}
            </div>

            <div className="mt-4">
              <div className="flex items-center gap-1.5 mb-2">
                <span className="label">Your name</span>
                <InfoTip text="Shown to your crew and on the mission board. Stored only in this browser." />
              </div>
              <input
                type="text"
                value={name}
                maxLength={24}
                placeholder="Commander"
                onChange={(e) => setName(e.target.value)}
                onBlur={commitName}
              />
            </div>

            {mode !== 'team' || !joinMode ? (
              <>
                <div className="mt-4">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="label">Mission scenario</span>
                    <InfoTip text="Each scenario has its own objectives, budget, required orbit family and minimum lifetime. Wildfire is the gentlest place to start." />
                  </div>
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {SCENARIOS.map((s) => (
                      <button
                        key={s.id}
                        className="select-card"
                        data-active={scenarioId === s.id}
                        onClick={() => setScenarioId(s.id)}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[18px]">{s.emoji}</span>
                          <span className="text-[12.5px] font-semibold text-slate-100 leading-tight">{s.name}</span>
                        </div>
                        <div className="text-[10.5px] mt-1" style={{ color: s.accent }}>{s.tagline}</div>
                        <div className="text-[10px] text-slate-500 mt-1.5">{s.difficultyNote}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="label">Difficulty</span>
                    <InfoTip text="Cadet gives a generous budget and gentle anomalies. Flight Director cuts the budget and makes space hostile." />
                  </div>
                  <Segmented
                    value={difficulty}
                    onChange={setDifficulty}
                    options={DIFFICULTIES.map((x) => ({ id: x.id, label: x.name, hint: x.tagline }))}
                  />
                  <p className="text-[11.5px] text-slate-400 mt-2 leading-relaxed">{diff.teach}</p>
                </div>
              </>
            ) : null}

            {mode === 'team' && (
              <div className="mt-4 panel-flat p-3">
                <Segmented
                  value={joinMode ? 'join' : 'create'}
                  onChange={(v) => setJoinMode(v === 'join')}
                  options={[
                    { id: 'create', label: 'Create a room' },
                    { id: 'join', label: 'Join with a code' },
                  ]}
                />
                {joinMode ? (
                  <div className="mt-3">
                    <div className="label mb-2">Room code</div>
                    <input
                      type="text"
                      value={code}
                      maxLength={5}
                      placeholder="ABC12"
                      className="mono text-[20px] tracking-[0.3em] text-center uppercase"
                      onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      onKeyDown={(e) => e.key === 'Enter' && doTeam()}
                    />
                    <p className="text-[11px] text-slate-500 mt-2">
                      Ask the host for their five-character code, or open the invite link they shared.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11.5px] text-slate-400 mt-3 leading-relaxed">
                    You will get a five-character code and an invite link. Teammates open the link, pick a role, and edit
                    the same mission live. Each role owns part of the design, so you have to negotiate.
                  </p>
                )}
                {error && (
                  <div className="flex items-start gap-2 text-[11.5px] text-rose-300 mt-3">
                    <AlertTriangle size={13} className="flex-none mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 mt-5">
              {mode === 'team' ? (
                <button className="btn btn-go" onClick={doTeam} disabled={busy}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : joinMode ? <LogIn size={15} /> : <Users size={15} />}
                  {busy ? 'Connecting…' : joinMode ? 'Join mission' : 'Create team mission'}
                </button>
              ) : (
                <>
                  <button className="btn btn-go" onClick={() => launchSolo(false)}>
                    <Rocket size={15} /> Start designing
                  </button>
                  <button className="btn" onClick={() => launchSolo(true)}>
                    <Wand2 size={14} /> Start from a reference baseline
                  </button>
                </>
              )}
              {netStatus === 'connecting' && <span className="text-[11.5px] text-slate-500 self-center">Opening a socket to mission control…</span>}
            </div>
            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              New to this? Start from a reference baseline: a complete, working mission you can take apart and improve.
              Every number has a “?” explaining the engineering behind it.
            </p>
          </Panel>

          <div className="space-y-4">
            <Panel className="p-4">
              <SectionTitle title="The trade-off loop" sub="What makes this a game about engineering, not clicking." />
              <div className="space-y-2.5">
                {[
                  ['1', 'A better instrument returns more science…', '#a78bfa'],
                  ['2', '…but it needs more mass, power, money and bandwidth.', '#fbbf24'],
                  ['3', 'More mass needs a bigger rocket or a lower orbit.', '#38bdf8'],
                  ['4', 'A lower orbit changes coverage, drag and lifetime.', '#34d399'],
                  ['5', 'Which changes whether you meet the objective at all.', '#f472b6'],
                ].map(([n, text, color]) => (
                  <div key={n} className="flex gap-2.5 items-start">
                    <span
                      className="w-5 h-5 rounded-md grid place-items-center text-[10px] font-bold flex-none"
                      style={{ background: `${color}1f`, color, border: `1px solid ${color}55` }}
                    >
                      {n}
                    </span>
                    <span className="text-[12px] text-slate-300 leading-snug">{text}</span>
                  </div>
                ))}
              </div>
              <div className="panel-flat p-2.5 mt-3 border-sky-500/25">
                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  There is no single correct answer. Two completely different spacecraft can both meet the same
                  objective — that is what the debrief and the comparison tool are for.
                </p>
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionTitle
                title="Mission board"
                sub="Top scores from this server."
                right={
                  <button className="btn btn-xs" onClick={() => setModal('leaderboard')}>
                    View all
                  </button>
                }
              />
              {leaderboard.length === 0 ? (
                <p className="text-[11.5px] text-slate-500 leading-relaxed">
                  No missions logged yet. Fly one and your score will appear here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.slice(0, 5).map((e, i) => (
                    <div key={e.id} className="flex items-center gap-2 panel-flat px-2.5 py-1.5">
                      <span className="tele text-[11px] text-slate-500 w-4">{i + 1}</span>
                      <span className="text-[12px] text-slate-200 truncate flex-1">{e.missionName}</span>
                      {e.teamSize > 1 && <Users size={10} className="text-violet-400 flex-none" />}
                      <span className="tele text-[12px] text-sky-300 flex-none">{e.score}</span>
                      <span className="tele text-[11px] text-amber-300 flex-none w-3">{e.grade}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>

        <footer className="mt-10 pt-5 border-t border-[#16223a] text-center">
          <p className="text-[11.5px] text-slate-500 leading-relaxed max-w-2xl mx-auto">
            Built for the 2026 NASA Space Apps Challenge · Space Mission Design Game. Numbers are simplified for play but
            keep the real relationships between mass, power, budget, data, delta-v and risk. Not an official NASA product.
          </p>
        </footer>
      </div>
    </div>
  );
}
