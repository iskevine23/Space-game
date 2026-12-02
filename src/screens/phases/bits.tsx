import React from 'react';
import clsx from 'clsx';
import { Weight, Zap, DollarSign, Database, Star } from 'lucide-react';
import { useApp } from '../../state/store';
import { canEdit, ownerLabel } from '../../core/room';
import { Locked } from '../../ui/primitives';
import type { BusSlot } from '../../core/types';

export type Area = 'mission' | 'orbit' | BusSlot | 'instruments' | 'ops' | 'lifetime' | 'dataPolicy';

/** Wraps a design area and enforces role ownership in strict team mode. */
export function Owned({ area, children, className }: { area: Area; children: React.ReactNode; className?: string }) {
  const room = useApp((s) => s.room);
  const playerId = useApp((s) => s.playerId);
  const dispatch = useApp((s) => s.dispatch);
  const allowed = room ? canEdit(room, playerId, area) : true;
  return (
    <div className={clsx('relative', className)}>
      {children}
      {!allowed && (
        <Locked
          owner={ownerLabel(area)}
          onRequest={() =>
            dispatch({
              type: 'chat',
              text: `Requesting a change in ${ownerLabel(area)}'s area (${String(area)}). Can we discuss?`,
            })
          }
        />
      )}
    </div>
  );
}

export function StatRow({
  mass,
  power,
  cost,
  data,
  science,
  gen,
  className,
  size = 'sm',
}: {
  mass?: number;
  power?: number;
  cost?: number;
  data?: number;
  science?: number;
  gen?: number;
  className?: string;
  size?: 'xs' | 'sm';
}) {
  const items: { icon: React.ReactNode; text: string; color: string; title: string }[] = [];
  if (mass != null) items.push({ icon: <Weight size={10} />, text: `${mass} kg`, color: '#38bdf8', title: 'Mass' });
  if (gen != null) items.push({ icon: <Zap size={10} />, text: `+${gen} W`, color: '#34d399', title: 'Power generated' });
  if (power != null && power !== 0) items.push({ icon: <Zap size={10} />, text: `${power} W`, color: '#fbbf24', title: 'Power drawn' });
  if (cost != null) items.push({ icon: <DollarSign size={10} />, text: `$${cost}M`, color: '#a3e635', title: 'Cost' });
  if (data != null) items.push({ icon: <Database size={10} />, text: `${data} GB/d`, color: '#a78bfa', title: 'Data generated per day' });
  if (science != null) items.push({ icon: <Star size={10} />, text: `${science} pts/d`, color: '#f472b6', title: 'Science points per day at full duty' });
  return (
    <div className={clsx('flex flex-wrap gap-1', className)}>
      {items.map((it, i) => (
        <span
          key={i}
          title={it.title}
          className={clsx(
            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 mono font-semibold',
            size === 'xs' ? 'text-[9.5px]' : 'text-[10.5px]',
          )}
          style={{ color: it.color, borderColor: `${it.color}33`, background: `${it.color}0f` }}
        >
          {it.icon}
          {it.text}
        </span>
      ))}
    </div>
  );
}

export function TierDots({ tier }: { tier: number }) {
  return (
    <span className="inline-flex gap-0.5" title={`Capability tier ${tier} of 3`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full"
          style={{ background: i <= tier ? '#38bdf8' : '#1e2b45' }}
        />
      ))}
    </span>
  );
}

export function KeyFacts({ facts }: { facts: [string, React.ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
      {facts.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <div className="label truncate">{k}</div>
          <div className="tele text-[12.5px] text-slate-200 mt-0.5 truncate">{v}</div>
        </div>
      ))}
    </div>
  );
}

export function ProsCons({ pros, cons }: { pros: string[]; cons: string[] }) {
  return (
    <div className="grid sm:grid-cols-2 gap-2">
      <div className="panel-flat p-2.5">
        <div className="label text-emerald-400/80 mb-1.5">Strengths</div>
        <ul className="space-y-1">
          {pros.map((p) => (
            <li key={p} className="text-[11.5px] text-slate-300 flex gap-1.5 leading-snug">
              <span className="text-emerald-400 flex-none">+</span>
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div className="panel-flat p-2.5">
        <div className="label text-amber-400/80 mb-1.5">Trade-offs</div>
        <ul className="space-y-1">
          {cons.map((p) => (
            <li key={p} className="text-[11.5px] text-slate-300 flex gap-1.5 leading-snug">
              <span className="text-amber-400 flex-none">−</span>
              {p}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
