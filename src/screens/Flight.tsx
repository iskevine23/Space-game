import { useEffect, useMemo, useRef } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Play, Pause, FastForward, ChevronRight, Activity, HeartPulse, Wallet, Database,
  AlertOctagon, ScrollText, MessageSquare, Trophy, Rocket, Clock, Sparkles, Target,
} from 'lucide-react';
import { useApp, useDerived } from '../state/store';
import { roleMeta } from '../core/scenarios';
import { orbitById } from '../core/orbits';
import { eventById } from '../core/events';
import { CATEGORY_META } from '../core/hardware';
import { objectiveProgress } from '../core/scoring';
import { Panel, SectionTitle, Chip, Meter, Sparkline, InfoTip, Stat } from '../ui/primitives';
import { OrbitDiagram } from '../ui/OrbitDiagram';
import { CrewPanel } from '../ui/CrewPanel';
import { formatMoney } from '../core/derive';
import type { SimLogEntry } from '../core/types';

export function FlightDeck() {
  const room = useApp((s) => s.room);
  const playerId = useApp((s) => s.playerId);
  const dispatch = useApp((s) => s.dispatch);
  const autoRun = useApp((s) => s.autoRun);
  const setAutoRun = useApp((s) => s.setAutoRun);
  const chatOpen = useApp((s) => s.chatOpen);
  const setChatOpen = useApp((s) => s.setChatOpen);
  const setModal = useApp((s) => s.setModal);
  const d = useDerived();
  const logRef = useRef<HTMLDivElement>(null);
  const snapshot = useRef<{ room: NonNullable<typeof room>; sim: NonNullable<NonNullable<typeof room>['sim']>; d: NonNullable<typeof d> } | null>(null);
  if (room?.sim && d) snapshot.current = { room, sim: room.sim, d };
  const snap = snapshot.current;
  const sim = snap?.sim;
  const orbit = orbitById(room?.design.orbitId);
  const me = room?.players.find((p) => p.id === playerId);
  const canControl = !room || room.mode === 'solo' || room.hostId === playerId || me?.role === 'flight';
  const pending = sim?.pendingEvent && !sim.pendingEvent.resolved ? eventById(sim.pendingEvent.defId) : null;
  const progress = useMemo(() => (sim && room ? objectiveProgress(sim, room.design) : []), [sim, room?.design]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [sim?.log.length]);

  useEffect(() => {
    if (!autoRun || !canControl || !sim) return;
    if (pending || sim.status === 'complete' || sim.status === 'failed') {
      setAutoRun(false);
      return;
    }
    const t = setTimeout(() => dispatch({ type: 'advance', months: 1 }), 620);
    return () => clearTimeout(t);
  }, [autoRun, sim?.month, sim?.status, pending, canControl, dispatch, setAutoRun, sim]);

  if (!snap || !sim || !room) return null;
  const { d: dSnap } = snap;

  const totalScience = Object.values(sim.scienceBank).reduce((a, b) => a + b, 0);
  const opsMonth = Math.max(0, sim.month - sim.cruiseMonths);
  const yearsFlown = (opsMonth / 12).toFixed(1);
  const statusLabel =
    sim.status === 'launching' ? 'ON THE PAD'
      : sim.status === 'cruise' ? 'CRUISE PHASE'
        : sim.status === 'operating' ? 'SCIENCE OPERATIONS'
          : sim.status === 'complete' ? 'MISSION COMPLETE'
            : 'MISSION LOST';
  const statusColor =
    sim.status === 'failed' ? '#f87171' : sim.status === 'complete' ? '#34d399' : sim.status === 'operating' ? '#38bdf8' : '#fbbf24';

  return (
    <div className="relative z-10 h-full flex flex-col">
      <header className="flex-none px-3 sm:px-4 py-2.5 flex items-center gap-3 border-b border-[#16223a] bg-[#070b16]/85 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative w-8 h-8 grid place-items-center flex-none">
            <span className="absolute inset-0 rounded-full border border-sky-500/40" />
            {sim.status === 'operating' && <span className="absolute inset-0 rounded-full border border-sky-400/60 pulse-ring" />}
            <Rocket size={14} style={{ color: statusColor }} />
          </span>
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold text-slate-100 leading-tight truncate">
              {room.design.missionName || 'Unnamed mission'}
            </div>
            <div className="text-[10px] leading-tight mono" style={{ color: statusColor }}>
              {statusLabel}
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center gap-3 min-w-0">
          <div className="hidden sm:flex items-center gap-2">
            <Clock size={13} className="text-slate-500" />
            <span className="tele text-[15px] text-slate-100">
              MET {String(sim.month).padStart(3, '0')}
              <span className="text-slate-500 text-[11px]"> / {sim.totalMonths} months</span>
            </span>
          </div>
          <div className="w-full max-w-[220px] hidden md:block">
            <Meter value={sim.month} max={sim.totalMonths} color={statusColor} height={5} />
          </div>
          <Chip color="#a78bfa">{yearsFlown} yr flown</Chip>
          {room.challenge && (
            <Chip color="#fbbf24" className="hidden md:inline-flex" title={`Challenge seed ${room.challenge.seed} is fixed for every crew`}>
              🏆 {room.challenge.code}
            </Chip>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-none">
          {pending && (
            <span className="chip blink" style={{ color: '#f87171', borderColor: '#f8717166', background: '#f8717115' }}>
              <AlertOctagon size={11} /> ANOMALY
            </span>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setModal('help')} title="Help">
            <ScrollText size={15} />
          </button>
          <button
            className={clsx('btn btn-ghost btn-sm', chatOpen && 'text-sky-300')}
            onClick={() => setChatOpen(!chatOpen)}
          >
            <MessageSquare size={15} />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex">
        <main className="scroll flex-1 min-w-0 p-3 sm:p-4 space-y-4">
          {/* ---------- anomaly ---------- */}
          <AnimatePresence>
            {pending && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.25 }}
              >
                <Panel
                  className="p-4 border-rose-500/45"
                  style={{ boxShadow: '0 0 60px -30px rgba(248,113,113,0.7)' }}
                >
                  <div className="flex items-start gap-3">
                    <span className="relative flex-none w-9 h-9 grid place-items-center rounded-lg bg-rose-500/15 border border-rose-500/45">
                      <AlertOctagon size={17} className="text-rose-400" />
                      <span className="absolute inset-0 rounded-lg border border-rose-500/50 pulse-ring" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="label" style={{ color: pending.severity === 'critical' ? '#f87171' : pending.severity === 'warning' ? '#fbbf24' : '#38bdf8' }}>
                          {pending.severity} · month {sim.month}
                        </span>
                        {room.mode === 'team' && <Chip color="#a78bfa">discuss with the crew before deciding</Chip>}
                      </div>
                      <h3 className="text-[16px] font-semibold text-slate-50 mt-1">{pending.title}</h3>
                      <p className="text-[12.5px] text-slate-300 mt-1.5 leading-relaxed">{pending.narrative}</p>
                      <div className="panel-flat p-2.5 mt-2.5 border-sky-500/25">
                        <div className="label text-sky-400/90 mb-1">Engineering background</div>
                        <p className="text-[11.5px] text-slate-300 leading-relaxed">{pending.teach}</p>
                      </div>

                      <div className="grid md:grid-cols-3 gap-2.5 mt-3">
                        {pending.options.map((o) => {
                          const unaffordable = o.requiresReserve && sim.reserveM < o.costM;
                          return (
                            <button
                              key={o.id}
                              className="select-card"
                              disabled={!canControl || unaffordable}
                              onClick={() => dispatch({ type: 'resolveEvent', optionId: o.id })}
                            >
                              <div className="text-[12.5px] font-semibold text-slate-100 leading-tight">{o.label}</div>
                              <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{o.detail}</p>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {o.costM !== 0 && (
                                  <Chip color={o.costM > 0 ? '#f472b6' : '#34d399'}>
                                    {o.costM > 0 ? `−${formatMoney(o.costM)} reserve` : `+${formatMoney(-o.costM)} reserve`}
                                  </Chip>
                                )}
                                <Chip color={o.scienceFactor >= 1 ? '#34d399' : '#fbbf24'}>
                                  science ×{o.scienceFactor}
                                </Chip>
                                {o.healthDelta !== 0 && (
                                  <Chip color={o.healthDelta > 0 ? '#34d399' : '#f87171'}>
                                    health {o.healthDelta > 0 ? '+' : ''}
                                    {o.healthDelta}
                                  </Chip>
                                )}
                                {o.downtimeMonths > 0 && (
                                  <Chip color="#64748b">
                                    {o.downtimeMonths >= 99 ? 'permanent' : `${o.downtimeMonths} mo`}
                                  </Chip>
                                )}
                              </div>
                              {unaffordable && (
                                <div className="text-[10.5px] text-rose-400 mt-2">
                                  Needs {formatMoney(o.costM)} of reserve — you hold {formatMoney(Math.max(0, sim.reserveM))}.
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {!canControl && (
                        <p className="text-[11.5px] text-amber-300 mt-2.5">
                          The Flight Director (or the host) makes this call. Use the crew channel to argue your case.
                        </p>
                      )}
                    </div>
                  </div>
                </Panel>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ---------- controls ---------- */}
          <Panel className="p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                className="btn btn-primary"
                disabled={!canControl || !!pending || sim.status === 'complete' || sim.status === 'failed'}
                onClick={() => dispatch({ type: 'advance', months: 1 })}
              >
                <ChevronRight size={15} />
                {sim.status === 'launching' ? 'Launch' : 'Advance 1 month'}
              </button>
              <button
                className="btn"
                disabled={!canControl || !!pending || sim.status !== 'operating'}
                onClick={() => dispatch({ type: 'advance', months: 3 })}
              >
                <FastForward size={14} /> +3 months
              </button>
              <button
                className={clsx('btn', autoRun && 'border-sky-500/70 text-sky-300')}
                disabled={!canControl || !!pending || sim.status === 'complete' || sim.status === 'failed'}
                onClick={() => setAutoRun(!autoRun)}
              >
                {autoRun ? <Pause size={14} /> : <Play size={14} />}
                {autoRun ? 'Pause auto-fly' : 'Auto-fly'}
              </button>
              <div className="flex-1" />
              {sim.status === 'complete' || sim.status === 'failed' ? (
                <button className="btn btn-go" onClick={() => dispatch({ type: 'setPhase', phase: 'review' })}>
                  <Trophy size={14} /> View debrief
                </button>
              ) : (
                <span className="text-[11.5px] text-slate-500">
                  {pending
                    ? 'Resolve the anomaly to continue.'
                    : canControl
                      ? 'Each month accumulates science, spends operating budget, and may bring a surprise.'
                      : `${roleMeta('flight').name} controls the clock in team play.`}
                </span>
              )}
            </div>
          </Panel>

          {/* ---------- compact telemetry for narrow screens ---------- */}
          <Panel className="p-3 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="flex-none">
                <OrbitDiagram orbit={orbit ?? null} size={132} live month={sim.month} health={sim.health} compact />
              </div>
              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="label">Health</span>
                    <span className="tele text-[12px]" style={{ color: sim.health > 70 ? '#34d399' : sim.health > 40 ? '#fbbf24' : '#f87171' }}>
                      {sim.health.toFixed(0)}%
                    </span>
                  </div>
                  <Meter value={sim.health} max={100} color={sim.health > 70 ? '#34d399' : sim.health > 40 ? '#fbbf24' : '#f87171'} height={5} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="label">Reserve</span>
                    <span className="tele text-[12px] text-pink-300">{formatMoney(sim.reserveM)}</span>
                  </div>
                  <Meter value={Math.max(0, sim.reserveM)} max={Math.max(1, dSnap.costReserveM)} color="#f472b6" height={5} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Stat compact label="MET" value={sim.month} unit="mo" />
                  <Stat compact label="Data home" value={`${(dSnap.returnedFraction * 100).toFixed(0)}%`} tone="info" />
                  <Stat compact label="Anomalies" value={sim.anomalies} tone={sim.anomalies > 4 ? 'warn' : 'default'} />
                </div>
              </div>
            </div>
          </Panel>

          {/* ---------- objectives ---------- */}
          <Panel className="p-4">
            <SectionTitle
              title="Primary objectives"
              sub="Science accumulates every month. Reach 100% of each target to call the objective achieved."
              icon={<Target size={14} className="text-sky-400" />}
              right={<Chip color="#a78bfa">{Math.round(totalScience).toLocaleString()} pts total</Chip>}
            />
            <div className="space-y-3">
              {progress.map((p) => {
                const meta = CATEGORY_META[p.category];
                const done = p.pct >= 1;
                return (
                  <div key={p.category}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="w-2 h-2 rounded-full flex-none" style={{ background: meta.color }} />
                      <span className="text-[12.5px] font-semibold" style={{ color: meta.color }}>
                        {meta.label}
                      </span>
                      {done && <Chip color="#34d399">achieved</Chip>}
                      <InfoTip text={meta.teach} />
                      <span className="flex-1" />
                      <span className="tele text-[12.5px] text-slate-200">
                        {Math.round(p.achieved).toLocaleString()}
                        <span className="text-slate-500"> / {p.target.toLocaleString()}</span>
                      </span>
                      <span className="tele text-[12px] w-[46px] text-right" style={{ color: done ? '#34d399' : '#94a3b8' }}>
                        {(p.pct * 100).toFixed(0)}%
                      </span>
                    </div>
                    <Meter value={Math.min(1, p.pct)} color={done ? '#34d399' : meta.color} height={7} />
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* ---------- telemetry + log ---------- */}
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel className="p-4">
              <SectionTitle title="Telemetry" sub="Cumulative science and spacecraft health over the mission." icon={<Activity size={14} className="text-emerald-400" />} />
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="label">Science accumulated</span>
                    <span className="tele text-[12px] text-violet-300">{Math.round(totalScience).toLocaleString()} pts</span>
                  </div>
                  <Sparkline points={sim.history.map((h) => h.science)} color="#a78bfa" height={64} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="label">Spacecraft health</span>
                    <span className="tele text-[12px]" style={{ color: sim.health > 70 ? '#34d399' : sim.health > 40 ? '#fbbf24' : '#f87171' }}>
                      {sim.health.toFixed(0)}%
                    </span>
                  </div>
                  <Sparkline points={sim.history.map((h) => h.health)} color="#34d399" height={54} max={100} />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Stat compact label="Data home" value={Math.round(sim.dataReturnedGB).toLocaleString()} unit="GB" tone="info" />
                  <Stat compact label="Data lost" value={Math.round(sim.dataLostGB).toLocaleString()} unit="GB" tone={sim.dataLostGB > sim.dataReturnedGB * 0.2 ? 'bad' : 'default'} />
                  <Stat compact label="Anomalies" value={sim.anomalies} tone={sim.anomalies > 4 ? 'warn' : 'default'} />
                </div>
              </div>
            </Panel>

            <Panel className="p-4 flex flex-col">
              <SectionTitle title="Mission log" sub="Every event, decision and milestone." icon={<ScrollText size={14} className="text-sky-400" />} />
              <div ref={logRef} className="scroll flex-1 min-h-[220px] max-h-[320px] space-y-1.5 pr-1">
                {sim.log.map((l, i) => (
                  <LogRow key={i} entry={l} />
                ))}
              </div>
            </Panel>
          </div>
        </main>

        {/* ---------- right rail ---------- */}
        <aside className="hidden lg:flex flex-col w-[300px] flex-none border-l border-[#16223a] bg-[#080c18]/60 scroll p-3 gap-3">
          <Panel flat className="p-2.5">
            <div className="flex justify-center">
              <OrbitDiagram orbit={orbit ?? null} size={252} live month={sim.month} health={sim.health} />
            </div>
          </Panel>
          <Panel flat className="p-3 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 label">
                  <HeartPulse size={11} /> Health
                </span>
                <span className="tele text-[13px]" style={{ color: sim.health > 70 ? '#34d399' : sim.health > 40 ? '#fbbf24' : '#f87171' }}>
                  {sim.health.toFixed(0)}%
                </span>
              </div>
              <Meter value={sim.health} max={100} color={sim.health > 70 ? '#34d399' : sim.health > 40 ? '#fbbf24' : '#f87171'} />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 label">
                  <Wallet size={11} /> Reserve
                </span>
                <span className="tele text-[13px]" style={{ color: sim.reserveM < 2 ? '#f87171' : '#f472b6' }}>
                  {formatMoney(sim.reserveM)}
                </span>
              </div>
              <Meter value={Math.max(0, sim.reserveM)} max={Math.max(1, dSnap.costReserveM)} color="#f472b6" />
              <div className="text-[10px] text-slate-500 mt-1">Spent to date {formatMoney(sim.spentM)}</div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 label">
                  <Database size={11} /> Downlink
                </span>
                <span className="tele text-[13px] text-sky-300">{(dSnap.returnedFraction * 100).toFixed(0)}%</span>
              </div>
              <Meter value={dSnap.returnedFraction} color={dSnap.returnedFraction >= 0.9 ? '#34d399' : '#fbbf24'} />
              <div className="text-[10px] text-slate-500 mt-1">
                {dSnap.downlinkGB.toFixed(1)} GB/day capacity · {dSnap.dataGenGB.toFixed(1)} GB/day produced
              </div>
            </div>
            <div className="pt-1 border-t border-[#1e2b45] grid grid-cols-2 gap-2">
              <Stat compact label="Power margin" value={`${dSnap.powerMarginW >= 0 ? '+' : ''}${dSnap.powerMarginW.toFixed(0)}`} unit="W" tone={dSnap.powerMarginW < 0 ? 'bad' : 'good'} />
              <Stat compact label="Decisions" value={`${sim.decisionsMade}`} sub={`${sim.anomalies} anomalies`} />
            </div>
          </Panel>
          {sim.milestones.length > 0 && (
            <Panel flat className="p-3">
              <div className="flex items-center gap-1.5 label mb-2">
                <Sparkles size={11} /> Milestones
              </div>
              <div className="flex flex-wrap gap-1">
                {sim.milestones.map((m) => (
                  <Chip key={m} color="#34d399">
                    {m.replace(/-/g, ' ')}
                  </Chip>
                ))}
              </div>
            </Panel>
          )}
          {room.mode === 'team' && (
            <Panel flat className="flex-1 min-h-[240px] overflow-hidden">
              <CrewPanel />
            </Panel>
          )}
        </aside>
      </div>

      <AnimatePresence>
        {chatOpen && room.mode === 'team' && (
          <motion.div className="fixed inset-0 z-[110] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#03060d]/85" onClick={() => setChatOpen(false)} />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              className="absolute right-0 top-0 bottom-0 w-[320px] max-w-[92vw] bg-[#080c18] border-l border-[#1e2b45]"
            >
              <CrewPanel onClose={() => setChatOpen(false)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LogRow({ entry }: { entry: SimLogEntry }) {
  const colors: Record<string, string> = {
    info: '#64748b',
    science: '#a78bfa',
    event: '#fbbf24',
    decision: '#38bdf8',
    failure: '#f87171',
    milestone: '#34d399',
  };
  return (
    <div className="flex gap-2 text-[11.5px] leading-snug">
      <span className="mono text-slate-600 flex-none w-[42px]">M{String(entry.month).padStart(3, '0')}</span>
      <span className="flex-none w-1.5 h-1.5 rounded-full mt-1.5" style={{ background: colors[entry.kind] }} />
      <span className={clsx('min-w-0', entry.kind === 'failure' ? 'text-rose-300' : entry.kind === 'milestone' ? 'text-emerald-200' : 'text-slate-300')}>
        {entry.text}
      </span>
    </div>
  );
}
