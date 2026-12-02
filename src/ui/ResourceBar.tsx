import clsx from 'clsx';
import { DollarSign, Weight, Zap, Database, Gauge, ShieldCheck, Rocket, AlertTriangle } from 'lucide-react';
import type { Derived } from '../core/types';
import { InfoTip, Meter } from './primitives';
import { formatMoney, formatRate } from '../core/derive';

function Cell({
  icon,
  label,
  value,
  detail,
  pct,
  color,
  tone,
  tip,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  pct: number;
  color: string;
  tone: 'good' | 'warn' | 'bad';
  tip: string;
}) {
  const toneText = { good: 'text-slate-100', warn: 'text-amber-300', bad: 'text-rose-300' }[tone];
  return (
    <div className="min-w-0 flex-1 px-3 py-2 border-r border-[#16223a] last:border-r-0">
      <div className="flex items-center gap-1.5 mb-1">
        <span style={{ color }} className="flex-none">{icon}</span>
        <span className="label truncate">{label}</span>
        <InfoTip text={tip} />
      </div>
      <div className={clsx('tele text-[14px] leading-none truncate', toneText)}>{value}</div>
      <Meter value={pct} color={color} height={4} className="mt-1.5" />
      <div className="text-[10px] text-slate-500 mt-1 truncate">{detail}</div>
    </div>
  );
}

export function ResourceBar({ d, compact }: { d: Derived; compact?: boolean }) {
  const budgetPct = d.budgetM > 0 ? Math.max(0, d.costTotalM / d.budgetM) : 0;
  const massPct = d.capacityKg > 0 ? Math.max(0, d.massKg / d.capacityKg) : 0;
  const powerPct = d.powerGenW > 0 ? Math.max(0, d.powerLoadW / d.powerGenW) : d.powerLoadW > 0 ? 1 : 0;
  const dataPct = d.downlinkGB > 0 ? Math.max(0, d.dataGenGB / d.downlinkGB) : d.dataGenGB > 0 ? 1 : 0;

  return (
    <div className={clsx('panel-flat flex overflow-x-auto no-scrollbar', compact && 'text-[12px]')}>
      <Cell
        icon={<DollarSign size={12} />}
        label="Budget"
        value={`${formatMoney(d.costTotalM)} / ${formatMoney(d.budgetM)}`}
        detail={d.budgetLeftM >= 0 ? `${formatMoney(d.budgetLeftM)} unallocated` : `${formatMoney(-d.budgetLeftM)} over`}
        pct={budgetPct}
        color={d.budgetLeftM < 0 ? '#f87171' : budgetPct > 0.96 ? '#fbbf24' : '#34d399'}
        tone={d.budgetLeftM < 0 ? 'bad' : budgetPct > 0.96 ? 'warn' : 'good'}
        tip="Build + launch + all years of operations + testing + contingency reserve. Operations are a real cost: a five-year mission can cost as much to run as to build."
      />
      <Cell
        icon={<Weight size={12} />}
        label="Mass"
        value={`${d.massKg.toFixed(0)} / ${d.capacityKg.toFixed(0)} kg`}
        detail={d.capacityKg > 0 ? `${(d.massMarginPct * 100).toFixed(0)}% launch margin` : 'pick a launcher'}
        pct={massPct}
        color={d.massMarginPct < 0 ? '#f87171' : d.massMarginPct < 0.08 ? '#fbbf24' : '#38bdf8'}
        tone={d.massMarginPct < 0 ? 'bad' : d.massMarginPct < 0.08 ? 'warn' : 'good'}
        tip="Launch capacity is quoted to low Earth orbit and multiplied down for higher destinations: GEO ~40%, Moon ~30%, Mars ~20%. Keep 10–20% margin."
      />
      <Cell
        icon={<Zap size={12} />}
        label="Power"
        value={`${d.powerLoadW.toFixed(0)} / ${d.powerGenW.toFixed(0)} W`}
        detail={`${d.powerMarginW >= 0 ? '+' : ''}${d.powerMarginW.toFixed(0)} W margin`}
        pct={powerPct}
        color={d.powerMarginW < 0 ? '#f87171' : d.powerMarginPct < 0.15 ? '#fbbf24' : '#fbbf24'}
        tone={d.powerMarginW < 0 ? 'bad' : d.powerMarginPct < 0.15 ? 'warn' : 'good'}
        tip="Average solar output accounts for eclipse and distance from the Sun (43% at Mars), plus degradation. Demand is the bus plus each instrument times its duty cycle."
      />
      <Cell
        icon={<Database size={12} />}
        label="Data"
        value={`${d.dataGenGB.toFixed(1)} → ${d.downlinkGB.toFixed(1)} GB/d`}
        detail={`${(d.returnedFraction * 100).toFixed(0)}% returns · ${formatRate(d.linkMbps)}`}
        pct={dataPct}
        color={d.returnedFraction < 0.5 ? '#f87171' : d.returnedFraction < 0.9 ? '#fbbf24' : '#a78bfa'}
        tone={d.returnedFraction < 0.5 ? 'bad' : d.returnedFraction < 0.9 ? 'warn' : 'good'}
        tip="Instruments produce data all day; you can only transmit during ground contacts. Anything that does not fit is overwritten onboard and lost forever."
      />
      <Cell
        icon={<Gauge size={12} />}
        label="Delta-v"
        value={`${d.deltaVHave} / ${d.deltaVNeed.toFixed(0)} m/s`}
        detail={d.deltaVHave >= d.deltaVNeed ? 'manoeuvre budget closes' : `${(d.deltaVNeed - d.deltaVHave).toFixed(0)} m/s short`}
        pct={d.deltaVNeed > 0 ? d.deltaVHave / d.deltaVNeed : 1}
        color={d.deltaVHave < d.deltaVNeed ? '#fbbf24' : '#34d399'}
        tone={d.deltaVHave < d.deltaVNeed * 0.65 ? 'bad' : d.deltaVHave < d.deltaVNeed ? 'warn' : 'good'}
        tip="Total velocity change the spacecraft can perform: one insertion burn plus station keeping for every year of the mission. Propellant never comes back."
      />
      <Cell
        icon={<ShieldCheck size={12} />}
        label="Reliability"
        value={`${(d.reliability * 100).toFixed(0)}%`}
        detail={`launch ${(d.launchSuccess * 100).toFixed(0)}% · ${d.scheduleMonths} mo build`}
        pct={d.reliability}
        color={d.reliability < 0.62 ? '#f87171' : d.reliability < 0.78 ? '#fbbf24' : '#34d399'}
        tone={d.reliability < 0.62 ? 'bad' : d.reliability < 0.78 ? 'warn' : 'good'}
        tip="Part quality, radiation tolerance, thermal design, pre-launch testing and healthy margins. Higher reliability means fewer anomalies in flight."
      />
      <div className="flex-none px-3 py-2 flex flex-col justify-center min-w-[104px]">
        <div className="label mb-1">Readiness</div>
        {d.ready ? (
          <div className="flex items-center gap-1.5 text-emerald-300">
            <Rocket size={14} />
            <span className="tele text-[13px]">GO</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-rose-300">
            <AlertTriangle size={14} />
            <span className="tele text-[13px]">{d.blockers} NO-GO</span>
          </div>
        )}
        <div className="text-[10px] text-slate-500 mt-1">{d.warnings} warning{d.warnings === 1 ? '' : 's'}</div>
      </div>
    </div>
  );
}
