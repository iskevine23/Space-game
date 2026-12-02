import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy, RotateCcw, Wrench, Share2, Save, Upload, Award, Lightbulb, ThumbsUp,
  Target, BarChart3, Users, Home as HomeIcon,
} from 'lucide-react';
import { useApp, useDerived } from '../state/store';
import { scenarioById, difficultyConfig } from '../core/scenarios';
import { orbitById, launcherById } from '../core/orbits';
import { CATEGORY_META } from '../core/hardware';
import { Panel, SectionTitle, Chip, Meter, Ring, Sparkline, InfoTip } from '../ui/primitives';
import { OrbitDiagram } from '../ui/OrbitDiagram';
import { SpacecraftView } from '../ui/SpacecraftView';
import { formatMoney } from '../core/derive';
import { ChallengeBoard } from '../ui/ChallengePanel';

const GRADE_COLOR: Record<string, string> = {
  S: '#fbbf24', A: '#34d399', B: '#38bdf8', C: '#a78bfa', D: '#fb923c', E: '#f87171', F: '#f87171',
};

export function Debrief() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const setModal = useApp((s) => s.setModal);
  const submitScore = useApp((s) => s.submitScore);
  const saveCurrent = useApp((s) => s.saveCurrent);
  const leaveRoom = useApp((s) => s.leaveRoom);
  const playerId = useApp((s) => s.playerId);
  const d = useDerived();
  const submitted = useRef(false);
  // Keep the last good snapshot so the exit animation never renders against cleared state.
  const snapshot = useRef<{ room: NonNullable<typeof room>; report: NonNullable<NonNullable<typeof room>['report']>; sim: NonNullable<NonNullable<typeof room>['sim']>; d: NonNullable<typeof d> } | null>(null);
  if (room?.report && room.sim && d) snapshot.current = { room, report: room.report, sim: room.sim, d };
  const isHost = room?.hostId === playerId;
  const sandbox = room?.sandbox ?? false;

  useEffect(() => {
    if (submitted.current || !room?.report) return;
    submitted.current = true;
    if (isHost && !sandbox) void submitScore();
  }, [isHost, sandbox, submitScore, room?.report]);

  const snap = snapshot.current;
  if (!snap) return null;
  const { room: roomS, report, sim, d: dS } = snap;
  const scenario = scenarioById(roomS.design.scenarioId);
  const diff = difficultyConfig(roomS.design.difficulty);
  const orbit = orbitById(roomS.design.orbitId);
  const launcher = launcherById(roomS.design.launcherId);

  const gradeColor = GRADE_COLOR[report.grade] ?? '#38bdf8';
  const failed = sim.status === 'failed';

  return (
    <div className="relative z-10 h-full flex flex-col">
      <header className="flex-none px-3 sm:px-4 py-2.5 flex items-center gap-3 border-b border-[#16223a] bg-[#070b16]/85 backdrop-blur-md">
        <Trophy size={16} style={{ color: gradeColor }} />
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-bold text-slate-100 leading-tight truncate">Mission debrief</div>
          <div className="text-[10px] text-slate-500 leading-tight truncate">
            {roomS.design.missionName} · {scenario.name}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-none">
          <button className="btn btn-sm" onClick={saveCurrent}>
            <Save size={13} /> <span className="hidden sm:inline">Save design</span>
          </button>
          <button className="btn btn-sm" onClick={() => setModal('share')}>
            <Share2 size={13} /> <span className="hidden sm:inline">Share</span>
          </button>
          <button className="btn btn-sm" onClick={() => setModal('leaderboard')}>
            <Trophy size={13} /> <span className="hidden sm:inline">Board</span>
          </button>
        </div>
      </header>

      <div className="scroll flex-1 min-h-0 p-3 sm:p-4 space-y-4">
        {/* ---------- hero ---------- */}
        <Panel className="p-5" glow>
          <div className="grid lg:grid-cols-[auto_1fr_auto] gap-6 items-center">
            <div className="flex justify-center">
              <Ring value={report.total} max={100} size={168} stroke={12} color={gradeColor}>
                <motion.span
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.3, type: 'spring', stiffness: 180 }}
                  className="tele text-[42px] leading-none"
                  style={{ color: gradeColor }}
                >
                  {report.grade}
                </motion.span>
                <span className="tele text-[15px] text-slate-300 mt-1">{report.total}/100</span>
                <span className="label mt-1">mission score</span>
              </Ring>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[24px] font-bold text-slate-50 tracking-tight">{report.title}</h1>
                <Chip color={diff.color}>{diff.name}</Chip>
                {roomS.sandbox && <Chip color="#34d399">sandbox</Chip>}
                {roomS.challenge && <Chip color="#fbbf24">🏆 challenge {roomS.challenge.code}</Chip>}
                {roomS.players.length > 1 && <Chip color="#a78bfa"><Users size={10} /> {roomS.players.length} crew</Chip>}
              </div>
              <p className="text-[13px] text-slate-300 mt-2 leading-relaxed max-w-2xl">{report.summary}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <Chip color="#38bdf8">{orbit?.short}</Chip>
                <Chip color="#fbbf24">{launcher?.name}</Chip>
                <Chip color="#a3e635">{formatMoney(dS.costTotalM)} of {formatMoney(dS.budgetM)}</Chip>
                <Chip color="#a78bfa">{Math.round(Object.values(sim.scienceBank).reduce((a, b) => a + b, 0)).toLocaleString()} science pts</Chip>
                <Chip color={report.objectivesMet === report.objectivesTotal ? '#34d399' : '#fbbf24'}>
                  {report.objectivesMet}/{report.objectivesTotal} objectives
                </Chip>
                <Chip color="#22d3ee">{sim.month} months flown</Chip>
              </div>
              {failed && sim.failureReason && (
                <div className="panel-flat p-3 mt-3 border-rose-500/40">
                  <div className="label text-rose-400 mb-1">Cause of loss</div>
                  <p className="text-[12px] text-rose-200 leading-relaxed">{sim.failureReason}</p>
                </div>
              )}
            </div>

            <div className="flex lg:flex-col items-center gap-3 justify-center">
              <div className="panel-flat p-2 flex flex-col items-center">
                <SpacecraftView design={roomS.design} size={132} animate={false} />
                <span className="label">as flown</span>
              </div>
              <div className="panel-flat p-2 flex flex-col items-center">
                <OrbitDiagram orbit={orbit ?? null} size={132} compact showLink={false} />
                <span className="label">{orbit?.short}</span>
              </div>
            </div>
          </div>
        </Panel>

        {/* ---------- score breakdown ---------- */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel className="p-4">
            <SectionTitle
              title="Score breakdown"
              sub="Success is not one number. It is objectives, science, efficiency, survival, judgement and teamwork."
              icon={<BarChart3 size={14} className="text-sky-400" />}
            />
            <div className="space-y-3">
              {report.lines.map((l, i) => (
                <motion.div
                  key={l.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.06 }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[12.5px] font-semibold text-slate-200">{l.label}</span>
                    <span className="tele text-[13px] text-slate-100">
                      {l.points}
                      <span className="text-slate-500 text-[11px]"> / {l.max}</span>
                    </span>
                  </div>
                  <Meter value={l.points} max={l.max} color={l.points / l.max > 0.75 ? '#34d399' : l.points / l.max > 0.45 ? '#38bdf8' : '#fbbf24'} height={6} />
                  <div className="text-[11px] text-slate-500 mt-1 leading-snug">{l.detail}</div>
                </motion.div>
              ))}
            </div>
          </Panel>

          <Panel className="p-4">
            <SectionTitle
              title="Objective results"
              sub="What the mission actually delivered against what it promised."
              icon={<Target size={14} className="text-violet-400" />}
            />
            <div className="space-y-3">
              {report.objectiveResults.map((o) => {
                const meta = CATEGORY_META[o.category];
                return (
                  <div key={o.category} className="panel-flat p-3">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-2 h-2 rounded-full flex-none" style={{ background: meta.color }} />
                      <span className="text-[12.5px] font-semibold" style={{ color: meta.color }}>{meta.label}</span>
                      <InfoTip text={meta.teach} />
                      <span className="flex-1" />
                      <Chip color={o.met ? '#34d399' : '#fbbf24'}>{o.met ? 'met' : `${(o.pct * 100).toFixed(0)}%`}</Chip>
                    </div>
                    <Meter value={Math.min(1, o.pct)} color={o.met ? '#34d399' : meta.color} height={7} />
                    <div className="flex justify-between text-[11px] text-slate-500 mt-1.5">
                      <span className="mono">{Math.round(o.achieved).toLocaleString()} pts delivered</span>
                      <span className="mono">target {o.target.toLocaleString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 pt-3 border-t border-[#1e2b45]">
              <div className="label mb-1">Science accumulated over the mission</div>
              <Sparkline points={sim.history.map((h) => h.science)} color="#a78bfa" height={70} />
            </div>
          </Panel>
        </div>

        {/* ---------- badges ---------- */}
        {report.badges.length > 0 && (
          <Panel className="p-4">
            <SectionTitle title="Mission patches" sub="Earned achievements from this flight." icon={<Award size={14} className="text-amber-400" />} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5">
              {report.badges.map((b, i) => (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.2 + i * 0.07, type: 'spring', stiffness: 200 }}
                  className="panel-flat p-3 flex items-start gap-2.5"
                >
                  <span className="text-[22px] leading-none flex-none">{b.icon}</span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-slate-100">{b.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{b.detail}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </Panel>
        )}

        {/* ---------- analysis ---------- */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel className="p-4">
            <SectionTitle
              title="Why it turned out this way"
              sub="Post-mission analysis — the part that actually teaches mission design."
              icon={<Lightbulb size={14} className="text-amber-400" />}
            />
            <div className="space-y-2">
              {report.lessons.map((l, i) => (
                <div key={i} className="panel-flat p-3 border-amber-500/20">
                  <p className="text-[12px] text-slate-300 leading-relaxed">{l}</p>
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="p-4">
            <SectionTitle title="What you got right" sub="Keep these habits in the next design." icon={<ThumbsUp size={14} className="text-emerald-400" />} />
            <div className="space-y-2">
              {report.strengths.map((l, i) => (
                <div key={i} className="panel-flat p-3 border-emerald-500/20">
                  <p className="text-[12px] text-slate-300 leading-relaxed">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 panel-flat p-3">
              <div className="label mb-2">Flight statistics</div>
              <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                {[
                  ['Months flown', `${sim.month} / ${sim.totalMonths}`],
                  ['Final health', `${sim.health.toFixed(0)}%`],
                  ['Anomalies', `${sim.anomalies}`],
                  ['Decisions made', `${sim.decisionsMade}`],
                  ['Data returned', `${Math.round(sim.dataReturnedGB).toLocaleString()} GB`],
                  ['Data lost', `${Math.round(sim.dataLostGB).toLocaleString()} GB`],
                  ['Reserve left', formatMoney(sim.reserveM)],
                  ['Total spent', formatMoney(sim.spentM)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-500">{k}</span>
                    <span className="tele text-slate-200">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* ---------- challenge standings ---------- */}
        {roomS.challenge && (
          <Panel className="p-4">
            <ChallengeBoard code={roomS.challenge.code} />
            <p className="text-[11.5px] text-slate-500 mt-3 leading-relaxed">
              Everyone on this board flew {roomS.challenge.code}: the same objective, budget and random seed. Re-flying
              keeps the seed fixed, so improvements come from your engineering rather than from luck.
            </p>
          </Panel>
        )}

        {/* ---------- next actions ---------- */}
        <Panel className="p-4">
          <SectionTitle title="Fly again" sub="The best way to learn the trade-offs is to change one thing and re-fly the same mission." />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => dispatch({ type: 'restart' })}>
              <RotateCcw size={14} /> Re-fly this exact design
            </button>
            <button className="btn btn-go" onClick={() => dispatch({ type: 'newDesign' })}>
              <Wrench size={14} /> Back to the design bench
            </button>
            <button className="btn" onClick={() => setModal('compare')}>
              <BarChart3 size={14} /> Compare with another design
            </button>
            <button className="btn" onClick={() => setModal('saves')}>
              <Upload size={14} /> Load from hangar
            </button>
            <button className="btn" onClick={leaveRoom}>
              <HomeIcon size={14} /> New mission
            </button>
          </div>
          <p className="text-[11.5px] text-slate-500 mt-3 leading-relaxed">
            {roomS.challenge
              ? `This is challenge ${roomS.challenge.code}, so re-flying keeps the same seed — conditions are identical and only your design changes.`
              : 'Re-flying uses a new random seed, so the anomalies will differ — that is the point. A robust design succeeds across many different missions, not just one lucky flight.'}
          </p>
        </Panel>
        <div className="h-4" />
      </div>
    </div>
  );
}
