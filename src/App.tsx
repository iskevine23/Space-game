import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, Moon, Sun, X } from 'lucide-react';
import { useApp } from './state/store';
import { Starfield } from './ui/Starfield';
import { Home } from './screens/Home';
import { Workspace } from './screens/Workspace';
import { FlightDeck } from './screens/Flight';
import { Debrief } from './screens/Debrief';
import { Modals } from './ui/Modals';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[Mission Control]', error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="relative z-10 h-full grid place-items-center p-6">
          <div className="panel panel-glow p-6 max-w-lg text-center">
            <AlertTriangle size={26} className="mx-auto text-amber-400 mb-3" />
            <h1 className="text-[17px] font-semibold text-slate-100">Anomaly in the console</h1>
            <p className="text-[12.5px] text-slate-400 mt-2 leading-relaxed">
              Something unexpected happened in the interface. Your mission design is safe in this browser — reload to
              resume.
            </p>
            <pre className="text-[10.5px] text-rose-300 mt-3 text-left overflow-auto max-h-32 panel-flat p-2.5">
              {String(this.state.error?.message ?? this.state.error)}
            </pre>
            <button className="btn btn-primary mt-4" onClick={() => location.reload()}>
              Reload mission control
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const room = useApp((s) => s.room);
  const toasts = useApp((s) => s.toasts);
  const dismissToast = useApp((s) => s.dismissToast);
  const seenTutorial = useApp((s) => s.seenTutorial);
  const setModal = useApp((s) => s.setModal);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('mission-control.theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('mission-control.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    if (!room && !seenTutorial) {
      const t = setTimeout(() => setModal('help'), 900);
      return () => clearTimeout(t);
    }
  }, [room, seenTutorial, setModal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setModal('help');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setModal]);

  let screen: React.ReactNode;
  if (!room) screen = <Home />;
  else if (room.phase === 'debrief' && room.report && room.sim) screen = <Debrief />;
  else if (room.phase === 'flight' && room.sim) screen = <FlightDeck />;
  else screen = <Workspace />;

  return (
    <div className="h-full w-full overflow-hidden relative">
      <div className="space-bg" />
      <div className="space-grid" />
      <Starfield />
      <ErrorBoundary>
        <AnimatePresence mode="wait">
          <motion.div
            key={!room ? 'home' : room.phase === 'flight' ? 'flight' : room.phase === 'debrief' ? 'debrief' : 'design'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="h-full"
          >
            {screen}
          </motion.div>
        </AnimatePresence>
      </ErrorBoundary>

      <Modals />

      <button
        type="button"
        className="btn btn-sm theme-toggle"
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        aria-pressed={theme === 'light'}
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
      </button>

      {/* toasts */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[200] flex flex-col items-center gap-2 pointer-events-none px-3">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = t.tone === 'good' ? CheckCircle2 : t.tone === 'bad' ? AlertTriangle : Info;
            const color = t.tone === 'good' ? '#34d399' : t.tone === 'bad' ? '#f87171' : '#38bdf8';
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.2 }}
                className="panel px-3.5 py-2.5 flex items-center gap-2.5 pointer-events-auto max-w-[440px]"
                style={{ borderColor: `${color}55`, boxShadow: `0 16px 40px -20px ${color}88` }}
              >
                <Icon size={15} style={{ color }} className="flex-none" />
                <span className="text-[12px] text-slate-200 leading-snug">{t.text}</span>
                <button className="btn btn-ghost btn-xs flex-none" onClick={() => dismissToast(t.id)}>
                  <X size={12} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
