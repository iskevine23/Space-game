import React, { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Lock } from 'lucide-react';

/* ------------------------------------------------------------------ */
export function Panel({
  children,
  className,
  glow,
  flat,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { glow?: boolean; flat?: boolean }) {
  return (
    <div className={clsx(flat ? 'panel-flat' : 'panel', glow && 'panel-glow', className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  sub,
  right,
  tip,
  icon,
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  tip?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-[15px] font-semibold text-slate-100 tracking-tight">{title}</h3>
          {tip && <InfoTip text={tip} />}
        </div>
        {sub && <p className="text-[12px] text-slate-400 mt-1 leading-relaxed max-w-2xl">{sub}</p>}
      </div>
      {right && <div className="flex items-center gap-2 flex-none">{right}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function InfoTip({ text, label }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      setAbove(r.bottom + 170 > window.innerHeight);
    }
    setOpen((v) => !v);
  };

  return (
    <span ref={ref} className="relative inline-flex flex-none">
      <button
        type="button"
        aria-label={label ?? 'Explain this'}
        aria-describedby={open ? id : undefined}
        className="info-dot"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          toggle();
        }}
        onMouseEnter={() => {
          if (ref.current) {
            const r = ref.current.getBoundingClientRect();
            setAbove(r.bottom + 170 > window.innerHeight);
          }
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
      >
        ?
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, y: above ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="tip-body left-1/2 -translate-x-1/2"
            style={above ? { bottom: 24 } : { top: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="block text-[10px] uppercase tracking-[0.16em] text-sky-400 font-bold mb-1.5">
              Why it matters
            </span>
            {text}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/* ------------------------------------------------------------------ */
export function Meter({
  value,
  max = 1,
  color = '#38bdf8',
  height = 6,
  track,
  className,
}: {
  value: number;
  max?: number;
  color?: string;
  height?: number;
  track?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(1, max === 0 ? 0 : value / max)) * 100;
  return (
    <div className={clsx('meter', className)} style={{ height, background: track }}>
      <span style={{ width: `${pct}%`, background: color, boxShadow: `0 0 12px -2px ${color}` }} />
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  sub,
  tone = 'default',
  tip,
  icon,
  compact,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  sub?: React.ReactNode;
  tone?: 'default' | 'good' | 'warn' | 'bad' | 'info';
  tip?: string;
  icon?: React.ReactNode;
  compact?: boolean;
}) {
  const toneColor = {
    default: 'text-slate-100',
    good: 'text-emerald-300',
    warn: 'text-amber-300',
    bad: 'text-rose-300',
    info: 'text-sky-300',
  }[tone];
  return (
    <div className={clsx('min-w-0', compact ? 'py-1' : 'py-1.5')}>
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="label truncate">{label}</span>
        {tip && <InfoTip text={tip} />}
      </div>
      <div className={clsx('tele leading-none mt-1.5', compact ? 'text-[15px]' : 'text-[19px]', toneColor)}>
        {value}
        {unit && <span className="text-[11px] text-slate-500 ml-1 font-medium">{unit}</span>}
      </div>
      {sub && <div className="text-[11px] text-slate-500 mt-1 truncate">{sub}</div>}
    </div>
  );
}

export function Chip({
  children,
  color,
  className,
  onClick,
  active,
  title,
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
  onClick?: () => void;
  active?: boolean;
  title?: string;
}) {
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      title={title}
      onClick={onClick}
      className={clsx('chip', onClick && 'cursor-pointer hover:border-sky-500/60 transition-colors', className)}
      style={
        color
          ? { color, borderColor: `${color}55`, background: `${color}14`, ...(active ? { background: `${color}28`, borderColor: color } : {}) }
          : undefined
      }
    >
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
export function Modal({
  open,
  onClose,
  title,
  sub,
  children,
  width = 'max-w-3xl',
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  children: React.ReactNode;
  width?: string;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div className="absolute inset-0 bg-[#03060d]/85 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={clsx('panel panel-glow relative w-full flex flex-col max-h-[88vh]', width)}
          >
            <div className="flex items-start justify-between gap-4 p-5 pb-4 hairline">
              <div>
                <h2 className="text-[17px] font-semibold text-slate-50 tracking-tight">{title}</h2>
                {sub && <p className="text-[12px] text-slate-400 mt-1">{sub}</p>}
              </div>
              <button className="btn btn-ghost btn-sm flex-none" onClick={onClose} aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <div className="scroll p-5 flex-1 min-h-0">{children}</div>
            {footer && <div className="p-4 border-t border-[#1e2b45] flex items-center justify-end gap-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: { id: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex p-1 rounded-[11px] bg-[#0a1120] border border-[#1e2b45] gap-1">
      {options.map((o) => (
        <button
          key={o.id}
          title={o.hint}
          onClick={() => onChange(o.id)}
          className={clsx(
            'rounded-lg font-semibold transition-all',
            size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-[12px]',
            value === o.id
              ? 'bg-gradient-to-br from-sky-500/90 to-blue-600/90 text-white shadow-[0_6px_18px_-10px_rgba(56,189,248,0.9)]'
              : 'text-slate-400 hover:text-slate-200 hover:bg-[#16223a]',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  tip,
  marks,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  tip?: string;
  marks?: string;
  disabled?: boolean;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={clsx(disabled && 'opacity-50 pointer-events-none')}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <span className="label">{label}</span>
          {tip && <InfoTip text={tip} />}
        </div>
        <span className="tele text-[13px] text-sky-300">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--pct' as string]: `${pct}%` }}
      />
      {marks && <div className="text-[10px] text-slate-500 mt-1.5">{marks}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function Ring({
  value,
  max = 100,
  size = 132,
  stroke = 10,
  color = '#38bdf8',
  children,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#16223a" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: `drop-shadow(0 0 8px ${color}90)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Sparkline({
  points,
  width = 240,
  height = 56,
  color = '#38bdf8',
  fill = true,
  max,
}: {
  points: number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
  max?: number;
}) {
  if (points.length < 2) {
    return <div className="text-[11px] text-slate-600 italic" style={{ height }}>Awaiting telemetry…</div>;
  }
  const hi = max ?? Math.max(...points, 1);
  const lo = Math.min(...points, 0);
  const span = hi - lo || 1;
  const step = width / (points.length - 1);
  const coords = points.map((p, i) => [i * step, height - ((p - lo) / span) * (height - 6) - 3] as const);
  const d = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${d} L${width},${height} L0,${height} Z`;
  const gid = `spark-${color.replace('#', '')}`;
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={area} fill={`url(#${gid})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={coords[coords.length - 1][0]} cy={coords[coords.length - 1][1]} r="2.6" fill={color} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
export function Locked({ owner, onRequest }: { owner: string; onRequest?: () => void }) {
  return (
    <div className="locked-overlay">
      <div className="text-center px-4">
        <Lock size={17} className="mx-auto text-slate-400 mb-2" />
        <div className="text-[12px] font-semibold text-slate-300">Owned by the {owner}</div>
        <div className="text-[11px] text-slate-500 mt-1">Ask them in the crew channel to make this change.</div>
        {onRequest && (
          <button className="btn btn-xs mt-2.5" onClick={onRequest}>
            Request change
          </button>
        )}
      </div>
    </div>
  );
}

export function Empty({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="text-center py-10 px-4">
      {icon && <div className="flex justify-center text-slate-600 mb-3">{icon}</div>}
      <div className="text-[13px] font-semibold text-slate-400">{title}</div>
      {sub && <div className="text-[12px] text-slate-600 mt-1.5 max-w-sm mx-auto leading-relaxed">{sub}</div>}
    </div>
  );
}

export function StatusDot({ status }: { status: 'pass' | 'warn' | 'fail' }) {
  const map = { pass: '#34d399', warn: '#fbbf24', fail: '#f87171' };
  return (
    <span className="relative flex-none inline-flex" style={{ width: 8, height: 8 }}>
      <span className="absolute inset-0 rounded-full" style={{ background: map[status] }} />
      {status !== 'pass' && (
        <span className="absolute inset-0 rounded-full pulse-ring" style={{ background: map[status] }} />
      )}
    </span>
  );
}
