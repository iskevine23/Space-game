import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, MessageSquare, HelpCircle, BookOpen, Trophy, Save, Share2,
  LogOut, Gauge, X, Rocket, Users,
} from 'lucide-react';
import { useApp, useDerived } from '../state/store';
import { PHASE_ORDER } from '../core/derive';
import { scenarioById, roleMeta } from '../core/scenarios';
import { orbitById } from '../core/orbits';
import { Panel, Chip } from '../ui/primitives';
import { ResourceBar } from '../ui/ResourceBar';
import { CrewPanel, CrewAvatars } from '../ui/CrewPanel';
import { ReadinessPill } from '../ui/ChecksList';
import { OrbitDiagram } from '../ui/OrbitDiagram';
import { SpacecraftView } from '../ui/SpacecraftView';
import { BriefPanel } from './phases/BriefPanel';
import { OrbitPanel } from './phases/OrbitPanel';
import { BusPanel } from './phases/BusPanel';
import { PayloadPanel } from './phases/PayloadPanel';
import { OpsPanel } from './phases/OpsPanel';
import { ReviewPanel } from './phases/ReviewPanel';
import type { Phase } from '../core/types';

export function Workspace() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const setModal = useApp((s) => s.setModal);
  const chatOpen = useApp((s) => s.chatOpen);
  const setChatOpen = useApp((s) => s.setChatOpen);
  const playerId = useApp((s) => s.playerId);
  const d = useDerived();
  const [systemsOpen, setSystemsOpen] = useState(false);
  const scenario = scenarioById(room?.design.scenarioId ?? 'wildfire');
  const me = room?.players.find((p) => p.id === playerId);
  const phaseIndex = PHASE_ORDER.findIndex((p) => p.id === room?.phase);

  useEffect(() => {
    document.querySelector('#phase-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [room?.phase]);

  if (!room || !d) return null;

  const go = (dir: -1 | 1) => {
    const next = PHASE_ORDER[Math.max(0, Math.min(PHASE_ORDER.length - 1, phaseIndex + dir))];
    dispatch({ type: 'setPhase', phase: next.id });
  };

  const panels: Record<string, React.ReactNode> = {
    brief: <BriefPanel />,
    orbit: <OrbitPanel />,
    bus: <BusPanel />,
    payload: <PayloadPanel />,
    ops: <OpsPanel />,
    review: <ReviewPanel />,
  };

  return (
    <div className="relative z-10 h-full flex flex-col">
      {/* ---------------- header ---------------- */}
      <header className="flex-none px-3 sm:px-4 py-2.5 flex items-center gap-3 border-b border-[#16223a] bg-[#070b16]/85 backdrop-blur-md">
        <button
          className="flex items-center gap-2 flex-none group"
          onClick={() => setModal('settings')}
          title="Mission menu"
        >
          <span className="relative w-8 h-8 grid place-items-center flex-none">
            <span className="absolute inset-0 rounded-full border border-sky-500/50" />
            <span className="absolute inset-0 rounded-full border-t border-amber-400/70 spin-slow" />
            <Rocket size={14} className="text-sky-400" />
          </span>
          <span className="hidden sm:block text-left">
            <span className="block text-[12.5px] font-bold text-slate-100 leading-tight group-hover:text-sky-300 transition-colors">
              {room.design.missionName || 'Unnamed mission'}
            </span>
            <span className="block text-[10px] text-slate-500 leading-tight">
              {scenario.emoji} {scenario.name}
            </span>
          </span>
        </button>

        <nav className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {PHASE_ORDER.map((p, i) => {
            const active = room.phase === p.id;
            const meta = roleMeta(p.role);
            const mine = me?.role === p.role;
            return (
              <button
                key={p.id}
                onClick={() => dispatch({ type: 'setPhase', phase: p.id as Phase })}
                className={clsx(
                  'relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-all flex-none',
                  active ? 'bg-sky-500/15 text-sky-200 border border-sky-500/60' : 'text-slate-400 border border-transparent hover:bg-[#131f36] hover:text-slate-200',
                )}
                title={`${p.label} — owned by ${meta.name}`}
              >
                <span
                  className="w-4 h-4 rounded grid place-items-center text-[9px] font-bold flex-none"
                  style={{ background: active ? '#38bdf833' : '#16223a', color: active ? '#7dd3fc' : '#64748b' }}
                >
                  {i + 1}
                </span>
                <span className="hidden md:inline">{p.short}</span>
                {room.mode === 'team' && mine && (
                  <span className="w-1.5 h-1.5 rounded-full flex-none" style={{ background: meta.color }} title="Your area" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 flex-none">
          {room.challenge && (
            <Chip color="#fbbf24" className="hidden sm:inline-flex" title={`Competitive challenge — objective, difficulty and seed ${room.challenge.seed} are locked`}>
              🏆 {room.challenge.code}
            </Chip>
          )}
          <div className="hidden lg:block">
            <ReadinessPill blockers={d.blockers} warnings={d.warnings} />
          </div>
          <button className="btn btn-ghost btn-sm xl:hidden" onClick={() => setSystemsOpen(true)} title="Systems overview">
            <Gauge size={15} />
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setModal('help')} title="How to play">
            <HelpCircle size={15} />
          </button>
          <button
            className={clsx('btn btn-ghost btn-sm relative', chatOpen && 'text-sky-300')}
            onClick={() => setChatOpen(!chatOpen)}
            title="Crew and chat"
          >
            {room.mode === 'team' ? <MessageSquare size={15} /> : <Users size={15} />}
            {room.mode === 'team' && room.chat.filter((m) => m.kind === 'chat').length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-sky-400" />
            )}
          </button>
          <CrewAvatars />
        </div>
      </header>

      {/* ---------------- resource strip ---------------- */}
      <div className="flex-none px-3 sm:px-4 py-2 border-b border-[#16223a] bg-[#05080f]/60">
        <ResourceBar d={d} />
      </div>

      {/* ---------------- body ---------------- */}
      <div className="flex-1 min-h-0 flex">
        <main id="phase-scroll" className="scroll flex-1 min-w-0 p-3 sm:p-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={room.phase}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {panels[room.phase]}
            </motion.div>
          </AnimatePresence>
          <div className="h-4" />
        </main>

        {/* right rail */}
        <AnimatePresence>
          {chatOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 300, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex-none border-l border-[#16223a] bg-[#080c18]/90 overflow-hidden hidden md:block"
            >
              <div className="w-[300px] h-full">
                <CrewPanel />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        <aside className="hidden xl:flex flex-col w-[286px] flex-none border-l border-[#16223a] bg-[#080c18]/60 scroll p-3 gap-3">
          <SystemsRail />
        </aside>
      </div>

      {/* ---------------- footer nav ---------------- */}
      <footer className="flex-none px-3 sm:px-4 py-2.5 border-t border-[#16223a] bg-[#070b16]/90 backdrop-blur flex items-center gap-2">
        <button className="btn btn-sm" onClick={() => go(-1)} disabled={phaseIndex <= 0}>
          <ChevronLeft size={14} /> Back
        </button>
        <div className="flex-1 min-w-0 text-center">
          <span className="text-[11.5px] text-slate-400">
            <span className="text-slate-200 font-semibold">{PHASE_ORDER[phaseIndex]?.label}</span>
            {room.mode === 'team' && (
              <span className="text-slate-500"> · owned by {roleMeta(PHASE_ORDER[phaseIndex]?.role ?? 'architect').name}</span>
            )}
          </span>
        </div>
        {room.phase !== 'review' ? (
          <button className="btn btn-primary btn-sm" onClick={() => go(1)}>
            Next: {PHASE_ORDER[Math.min(PHASE_ORDER.length - 1, phaseIndex + 1)]?.short} <ChevronRight size={14} />
          </button>
        ) : (
          <button className="btn btn-sm" onClick={() => setModal('leaderboard')}>
            <Trophy size={14} /> Mission board
          </button>
        )}
      </footer>

      {/* mobile systems drawer */}
      <AnimatePresence>
        {systemsOpen && (
          <motion.div className="fixed inset-0 z-[110] xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#03060d]/85 backdrop-blur-sm" onClick={() => setSystemsOpen(false)} />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="absolute right-0 top-0 bottom-0 w-[320px] max-w-[90vw] bg-[#080c18] border-l border-[#1e2b45] scroll p-3"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="label">Systems overview</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setSystemsOpen(false)}>
                  <X size={14} />
                </button>
              </div>
              <div className="space-y-3">
                <SystemsRail />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* mobile chat drawer */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div className="fixed inset-0 z-[110] md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#03060d]/85 backdrop-blur-sm" onClick={() => setChatOpen(false)} />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="absolute right-0 top-0 bottom-0 w-[320px] max-w-[92vw] bg-[#080c18] border-l border-[#1e2b45] flex flex-col"
            >
              <div className="flex items-center justify-between p-3 border-b border-[#1e2b45]">
                <span className="label">Crew</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setChatOpen(false)}>
                  <X size={14} />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <CrewPanel />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SystemsRail() {
  const room = useApp((s) => s.room);
  const d = useDerived();
  const setModal = useApp((s) => s.setModal);
  const saveCurrent = useApp((s) => s.saveCurrent);
  const leaveRoom = useApp((s) => s.leaveRoom);
  if (!room || !d) return null;
  const orbit = orbitById(room.design.orbitId);

  return (
    <>
      <Panel flat className="p-2.5">
        <div className="label mb-1 text-center">Spacecraft</div>
        <div className="flex justify-center">
          <SpacecraftView design={room.design} size={196} />
        </div>
      </Panel>
      <Panel flat className="p-2.5">
        <div className="label mb-1 text-center">Orbit</div>
        <div className="flex justify-center">
          <OrbitDiagram orbit={orbit ?? null} size={210} />
        </div>
      </Panel>
      <Panel flat className="p-3">
        <div className="label mb-2">Top issues</div>
        <div className="space-y-1.5">
          {d.checks.filter((c) => c.status !== 'pass').slice(0, 4).map((c) => (
            <div key={c.id} className="text-[11px] leading-snug">
              <span style={{ color: c.status === 'fail' ? '#f87171' : '#fbbf24' }}>●</span>{' '}
              <span className="text-slate-300 font-semibold">{c.label}</span>
              <div className="text-slate-500 mt-0.5">{c.detail}</div>
            </div>
          ))}
          {d.checks.every((c) => c.status === 'pass') && (
            <div className="text-[11.5px] text-emerald-300">All checks pass. Ready to fly.</div>
          )}
        </div>
      </Panel>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-sm" onClick={saveCurrent}>
          <Save size={12} /> Save
        </button>
        <button className="btn btn-sm" onClick={() => setModal('share')}>
          <Share2 size={12} /> Share
        </button>
        <button className="btn btn-sm" onClick={() => setModal('saves')}>
          <BookOpen size={12} /> Hangar
        </button>
        <button className="btn btn-sm" onClick={leaveRoom}>
          <LogOut size={12} /> Exit
        </button>
      </div>
    </>
  );
}
