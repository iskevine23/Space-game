import { useState } from 'react';
import clsx from 'clsx';
import { ChevronDown, CheckCircle2, AlertTriangle, XCircle, Filter } from 'lucide-react';
import type { CheckResult, RoleId } from '../core/types';
import { roleMeta } from '../core/scenarios';
import { StatusDot } from './primitives';

export function ChecksList({
  checks,
  compact,
  onJump,
}: {
  checks: CheckResult[];
  compact?: boolean;
  onJump?: (role: RoleId) => void;
}) {
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shown = issuesOnly ? checks.filter((c) => c.status !== 'pass') : checks;
  const fails = checks.filter((c) => c.status === 'fail').length;
  const warns = checks.filter((c) => c.status === 'warn').length;

  const ordered = [...shown].sort((a, b) => {
    const rank = { fail: 0, warn: 1, pass: 2 };
    return rank[a.status] - rank[b.status];
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="label">Flight readiness review</span>
          <span className="chip" style={{ color: fails ? '#f87171' : '#34d399', borderColor: fails ? '#f8717155' : '#34d39955' }}>
            {fails} blocking
          </span>
          <span className="chip" style={{ color: warns ? '#fbbf24' : '#64748b' }}>
            {warns} caution
          </span>
        </div>
        <button
          className={clsx('btn btn-xs', issuesOnly && 'border-sky-500/60 text-sky-300')}
          onClick={() => setIssuesOnly((v) => !v)}
        >
          <Filter size={11} /> Issues
        </button>
      </div>

      <div className="space-y-1.5">
        {ordered.length === 0 && (
          <div className="text-[12px] text-emerald-300/80 py-3 text-center panel-flat">
            Every check passes. This design is ready to fly.
          </div>
        )}
        {ordered.map((c) => {
          const isOpen = open === c.id;
          const role = roleMeta(c.role);
          const Icon = c.status === 'pass' ? CheckCircle2 : c.status === 'warn' ? AlertTriangle : XCircle;
          const color = c.status === 'pass' ? '#34d399' : c.status === 'warn' ? '#fbbf24' : '#f87171';
          return (
            <div
              key={c.id}
              className={clsx(
                'panel-flat overflow-hidden transition-colors',
                c.status === 'fail' && 'border-rose-500/35',
                c.status === 'warn' && 'border-amber-500/25',
              )}
            >
              <button
                className="w-full text-left px-3 py-2.5 flex items-start gap-2.5 hover:bg-[#131f36]/60 transition-colors"
                onClick={() => setOpen(isOpen ? null : c.id)}
              >
                <Icon size={14} style={{ color }} className="flex-none mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-slate-200 truncate">{c.label}</span>
                    {!compact && (
                      <span className="chip flex-none" style={{ color: role.color, borderColor: `${role.color}44` }}>
                        {role.short}
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5 leading-snug">{c.detail}</div>
                </div>
                <ChevronDown
                  size={13}
                  className={clsx('flex-none text-slate-500 mt-1 transition-transform', isOpen && 'rotate-180')}
                />
              </button>
              {isOpen && (
                <div className="px-3 pb-3 pt-0 fade-in">
                  <div className="rounded-lg bg-[#08101f] border border-[#1b2942] p-2.5">
                    <div className="label mb-1" style={{ color }}>
                      Engineering note
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed">{c.teach}</p>
                  </div>
                  {onJump && (
                    <button className="btn btn-xs mt-2" onClick={() => onJump(c.role)}>
                      Go to {role.name}'s area
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReadinessPill({ blockers, warnings }: { blockers: number; warnings: number }) {
  const status = blockers > 0 ? 'fail' : warnings > 0 ? 'warn' : 'pass';
  const color = blockers > 0 ? '#f87171' : warnings > 0 ? '#fbbf24' : '#34d399';
  return (
    <span className="chip" style={{ color, borderColor: `${color}55`, background: `${color}12` }}>
      <StatusDot status={status} />
      {blockers > 0 ? `${blockers} blocking issue${blockers === 1 ? '' : 's'}` : warnings > 0 ? `GO with ${warnings} caution${warnings === 1 ? '' : 's'}` : 'All systems GO'}
    </span>
  );
}
