import { Check, Radio, Users, Wallet, Clock, Beaker } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { GROUND_NETWORKS } from '../../core/hardware';
import { scenarioById } from '../../core/scenarios';
import { orbitById } from '../../core/orbits';
import { Panel, SectionTitle, InfoTip, Slider, Meter, Segmented } from '../../ui/primitives';
import { Owned, KeyFacts } from './bits';
import { formatMoney, formatRate, STAFFING_COST } from '../../core/derive';

export function OpsPanel() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const d = useDerived();
  if (!room || !d) return null;
  const design = room.design;
  const scenario = scenarioById(design.scenarioId);
  const orbit = orbitById(design.orbitId);
  const needsDsn = orbit ? ['deep', 'mars'].includes(orbit.klass) : false;

  const costRows: [string, number, string][] = [
    ['Spacecraft & instruments', d.costBuildM - GROUND_NETWORKS.find((n) => n.id === design.ops.network)!.setupCostM, '#38bdf8'],
    ['Ground segment setup', GROUND_NETWORKS.find((n) => n.id === design.ops.network)!.setupCostM, '#22d3ee'],
    ['Launch vehicle', d.costLaunchM, '#fbbf24'],
    [`Operations × ${design.ops.lifetimeYears} yr`, d.costOpsM, '#a78bfa'],
    ['Testing & qualification', d.costTestingM, '#34d399'],
    ['In-flight reserve', d.costReserveM, '#f472b6'],
  ];

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="6 · Plan the ground segment and operations"
          sub="A spacecraft nobody can talk to returns nothing. The ground network, the ops team, the testing you do before launch and the reserve you hold back are all mission design decisions."
          tip="Operations often cost as much over five years as the spacecraft itself. Teams that forget this discover it in year two."
          icon={<Radio size={15} className="text-emerald-400" />}
        />
        <Owned area="ops">
          <div className="grid sm:grid-cols-2 2xl:grid-cols-4 gap-2.5">
            {GROUND_NETWORKS.map((n) => {
              const active = n.id === design.ops.network;
              const insufficient = needsDsn && !n.deepSpace;
              return (
                <button
                  key={n.id}
                  className="select-card"
                  data-active={active}
                  onClick={() => dispatch({ type: 'setOps', patch: { network: n.id } })}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-slate-100 leading-tight">{n.name}</span>
                    {active && <Check size={13} className="text-sky-400 flex-none" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{n.blurb}</p>
                  <div className="mt-2.5">
                    <KeyFacts
                      facts={[
                        ['Contact multiplier', `×${n.contactFactor}`],
                        ['Cost per year', formatMoney(n.costPerYearM)],
                        ['Setup', formatMoney(n.setupCostM)],
                        ['Deep space', n.deepSpace ? 'yes' : 'no'],
                      ]}
                    />
                  </div>
                  {insufficient && (
                    <div className="text-[10.5px] text-rose-400 mt-2">
                      Cannot hear a spacecraft at {orbit?.short}. Deep space needs the DSN.
                    </div>
                  )}
                  <p className="text-[10.5px] text-slate-500 italic mt-2 pt-2 border-t border-[#16223a] leading-relaxed">{n.teach}</p>
                </button>
              );
            })}
          </div>
        </Owned>
      </Panel>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel className="p-4">
          <SectionTitle title="Mission plan" sub="Lifetime, staffing and how much you invest before launch." icon={<Clock size={14} className="text-sky-400" />} />
          <div className="space-y-4">
            <Owned area="lifetime">
              <Slider
                label="Planned operational lifetime"
                value={design.ops.lifetimeYears}
                min={1}
                max={10}
                unit=" years"
                onChange={(v) => dispatch({ type: 'setOps', patch: { lifetimeYears: v } })}
                tip="Longer missions return more science but cost more to operate and need more propellant, more battery cycles and more radiation tolerance. The objective sets a minimum."
                marks={`Objective requires at least ${scenario.minLifetimeYears} year${scenario.minLifetimeYears === 1 ? '' : 's'} · this scenario allows up to ${scenario.maxLifetimeYears}`}
              />
            </Owned>
            <Owned area="ops">
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Users size={12} className="text-slate-500" />
                  <span className="label">Operations staffing</span>
                  <InfoTip text="A bigger ops team costs more per year but responds to anomalies faster and makes fewer mistakes. Lean teams save money and accept risk." />
                </div>
                <Segmented
                  value={design.ops.staffing}
                  onChange={(v) => dispatch({ type: 'setOps', patch: { staffing: v as typeof design.ops.staffing } })}
                  options={[
                    { id: 'lean', label: `Lean · $${STAFFING_COST.lean}M/yr` },
                    { id: 'standard', label: `Standard · $${STAFFING_COST.standard}M/yr` },
                    { id: 'round-the-clock', label: `24/7 · $${STAFFING_COST['round-the-clock']}M/yr` },
                  ]}
                />
              </div>
              <Slider
                label="Testing & qualification"
                value={design.ops.testingPct}
                min={0}
                max={18}
                unit="% of budget"
                onChange={(v) => dispatch({ type: 'setOps', patch: { testingPct: v } })}
                tip="Vibration, thermal-vacuum and software testing finds faults on the ground where they are cheap. Every percent here raises reliability and lowers the anomaly rate in flight."
                marks={`≈ ${formatMoney(d.costTestingM)} · reliability bonus +${((design.ops.testingPct / 100) * 1.7 * 100).toFixed(0)} points`}
              />
              <Slider
                label="In-flight contingency reserve"
                value={design.ops.reservePct}
                min={0}
                max={18}
                unit="% of budget"
                onChange={(v) => dispatch({ type: 'setOps', patch: { reservePct: v } })}
                tip="Money held back to buy ground station time, upload software fixes and recover from anomalies. Some in-flight options are simply unavailable if the reserve is empty."
                marks={`≈ ${formatMoney(d.costReserveM)} available during flight`}
              />
            </Owned>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionTitle title="Cost breakdown" sub="Where the money actually goes." icon={<Wallet size={14} className="text-lime-400" />} />
          <div className="space-y-2">
            {costRows.map(([label, value, color]) => (
              <div key={label}>
                <div className="flex items-center justify-between text-[11.5px] mb-1">
                  <span className="text-slate-300 truncate">{label}</span>
                  <span className="tele text-slate-200 flex-none ml-2">{formatMoney(value)}</span>
                </div>
                <Meter value={value} max={Math.max(1, d.budgetM)} color={color} height={5} />
              </div>
            ))}
          </div>
          <div className="mt-3.5 pt-3 border-t border-[#1e2b45]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="label">Total committed</span>
              <span className="tele text-[16px]" style={{ color: d.budgetLeftM < 0 ? '#f87171' : '#e2ecf9' }}>
                {formatMoney(d.costTotalM)} / {formatMoney(d.budgetM)}
              </span>
            </div>
            <div className="flex h-2.5 rounded-full overflow-hidden bg-[#16223a]">
              {costRows.map(([label, value, color]) => (
                <div key={label} style={{ width: `${(value / Math.max(1, d.budgetM)) * 100}%`, background: color }} title={label} />
              ))}
            </div>
            <div className="text-[11.5px] mt-2" style={{ color: d.budgetLeftM < 0 ? '#f87171' : '#34d399' }}>
              {d.budgetLeftM < 0
                ? `Over budget by ${formatMoney(-d.budgetLeftM)}. Trim hardware, shorten the mission, or use a cheaper launcher.`
                : `${formatMoney(d.budgetLeftM)} unallocated (${((d.budgetLeftM / d.budgetM) * 100).toFixed(0)}%). Unspent budget improves your efficiency score.`}
            </div>
          </div>
        </Panel>
      </div>

      <Panel className="p-4">
        <SectionTitle
          title="Link budget"
          sub="The chain from instrument to scientist. Every stage can throw science away."
          icon={<Beaker size={14} className="text-violet-400" />}
          tip="Received power falls with the square of distance. This is why a lunar mission needs a 3 m dish where a LEO mission is fine with 1 m."
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {[
            ['Instruments produce', `${d.dataGenGB.toFixed(1)} GB/day`, 'after duty cycle, coverage and data policy', '#a78bfa'],
            ['Effective data rate', formatRate(d.linkMbps), `at ${orbit ? orbit.rangeKm.toLocaleString() : '—'} km`, '#38bdf8'],
            ['Contact time', `${Math.round(d.contactMinutes)} min/day`, `${GROUND_NETWORKS.find((n) => n.id === design.ops.network)?.name}`, '#22d3ee'],
            ['Downlink capacity', `${d.downlinkGB.toFixed(1)} GB/day`, 'rate × contact time', '#34d399'],
            ['Science returned', `${(d.returnedFraction * 100).toFixed(0)}%`, d.returnedFraction < 1 ? `${(d.dataGenGB - d.downlinkGB).toFixed(1)} GB/day lost` : 'nothing lost', d.returnedFraction >= 0.9 ? '#34d399' : '#fbbf24'],
          ].map(([label, value, sub, color], i) => (
            <div key={label} className="panel-flat p-3 relative">
              <div className="label mb-1">{label}</div>
              <div className="tele text-[15px]" style={{ color }}>
                {value}
              </div>
              <div className="text-[10.5px] text-slate-500 mt-1 leading-snug">{sub}</div>
              {i < 4 && (
                <span className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 text-slate-600 text-[13px] z-10">→</span>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
