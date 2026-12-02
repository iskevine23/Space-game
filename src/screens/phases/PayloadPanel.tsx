import { useMemo, useState } from 'react';
import { FlaskConical, Check, AlertTriangle, Filter, Sparkles } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { INSTRUMENTS, CATEGORY_META } from '../../core/hardware';
import { instrumentEffects } from '../../core/derive';
import { scenarioById } from '../../core/scenarios';
import { orbitById } from '../../core/orbits';
import { Panel, SectionTitle, Chip, InfoTip, Meter, Segmented } from '../../ui/primitives';
import { Owned, StatRow, TierDots } from './bits';
import type { ScienceCategory } from '../../core/types';

export function PayloadPanel() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const d = useDerived();
  const [filter, setFilter] = useState<'all' | 'needed' | ScienceCategory>('needed');
  const effects = useMemo(() => (room ? instrumentEffects(room.design) : []), [room?.design]);
  if (!room || !d) return null;
  const design = room.design;
  const scenario = scenarioById(design.scenarioId);
  const orbit = orbitById(design.orbitId);
  const effectFor = (id: string) => effects.find((e) => e.inst.id === id);

  const targetCats = Object.keys(scenario.targets) as ScienceCategory[];
  const list = INSTRUMENTS.filter((i) => {
    if (filter === 'all') return true;
    if (filter === 'needed') return targetCats.includes(i.category) || design.instruments.includes(i.id);
    return i.category === filter;
  });

  const cats = Array.from(new Set(INSTRUMENTS.map((i) => i.category)));

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="5 · Select the science payload"
          sub="Instruments are the reason the mission exists. Each one buys science and spends mass, power, money and bandwidth. Watch the effectiveness bar: an instrument in the wrong orbit, or on a spacecraft that cannot point it, returns almost nothing."
          tip="Start from the objective's science categories and work backwards. Then check the requirements: pointing accuracy, cryogenic cooling, and which orbits the instrument can actually work from."
          icon={<FlaskConical size={15} className="text-violet-400" />}
          right={
            <Chip color={d.payloadMassKg > d.payloadLimitKg ? '#f87171' : '#a78bfa'}>
              {design.instruments.length} instrument{design.instruments.length === 1 ? '' : 's'} · {d.payloadMassKg.toFixed(0)} kg
            </Chip>
          }
        />

        <div className="grid sm:grid-cols-3 gap-2.5 mb-3.5">
          {targetCats.map((c) => {
            const meta = CATEGORY_META[c];
            const rate = d.scienceByCategory[c];
            const target = scenario.targets[c] ?? 1;
            const years = design.ops.lifetimeYears;
            const projected = rate * 30 * 12 * years * 0.82;
            const pct = projected / target;
            return (
              <div key={c} className="panel-flat p-3">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="w-2 h-2 rounded-full flex-none" style={{ background: meta.color }} />
                  <span className="text-[12px] font-semibold truncate" style={{ color: meta.color }}>
                    {meta.label}
                  </span>
                  <InfoTip text={meta.teach} />
                </div>
                <div className="tele text-[15px] text-slate-100">
                  {Math.round(projected).toLocaleString()}
                  <span className="text-[11px] text-slate-500"> / {target.toLocaleString()} pts</span>
                </div>
                <Meter value={pct} color={pct >= 1 ? meta.color : pct > 0 ? '#fbbf24' : '#f87171'} className="mt-2" />
                <div className="text-[10.5px] text-slate-500 mt-1.5">
                  {rate > 0
                    ? `${rate.toFixed(2)} pts/day · projected over ${years} yr`
                    : 'no working instrument for this objective'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Filter size={12} className="text-slate-500" />
          <Segmented
            size="sm"
            value={filter}
            onChange={(v) => setFilter(v as typeof filter)}
            options={[
              { id: 'needed', label: 'Objective' },
              { id: 'all', label: 'All instruments' },
              ...cats.map((c) => ({ id: c, label: CATEGORY_META[c].label })),
            ]}
          />
        </div>

        <Owned area="instruments">
          <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2.5">
            {list.map((inst) => {
              const selected = design.instruments.includes(inst.id);
              const meta = CATEGORY_META[inst.category];
              const eff = selected ? effectFor(inst.id) : null;
              const worst = eff ? Math.min(eff.pointingFactor, eff.cryoFactor, eff.classFactor, eff.boomFactor) : 1;
              const relevant = targetCats.includes(inst.category);
              const previewOrbitFit = orbit ? orbit.fit[inst.category] ?? 0.65 : 0.65;
              return (
                <button
                  key={inst.id}
                  className="select-card"
                  data-active={selected}
                  onClick={() => dispatch({ type: 'toggleInstrument', instrumentId: inst.id })}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-slate-100 leading-tight">{inst.name}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="chip" style={{ color: meta.color, borderColor: `${meta.color}44`, background: `${meta.color}12` }}>
                          {meta.label}
                        </span>
                        <TierDots tier={inst.tier} />
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-none">
                      {selected && <Check size={13} className="text-sky-400" />}
                      {relevant && !selected && (
                        <span className="chip" style={{ color: '#fbbf24', borderColor: '#fbbf2444' }}>
                          objective
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{inst.blurb}</p>
                  <StatRow className="mt-2" mass={inst.massKg} power={inst.powerW} cost={inst.costM} data={inst.dataGB} science={inst.science} />

                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <Chip color="#64748b">duty {(inst.duty * 100).toFixed(0)}%</Chip>
                    {inst.needsPointingDeg != null && <Chip color="#7dd3fc">needs ≤{inst.needsPointingDeg}°</Chip>}
                    {inst.needsCryo && <Chip color="#22d3ee">needs cryocooler</Chip>}
                    {inst.needsBoom && <Chip color="#f472b6">needs boom</Chip>}
                    {inst.onlyClasses && <Chip color="#fb923c">{inst.onlyClasses.join('/')} only</Chip>}
                    <Chip color={previewOrbitFit >= 1 ? '#34d399' : '#fbbf24'}>orbit ×{previewOrbitFit.toFixed(2)}</Chip>
                  </div>

                  {selected && eff && (
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10.5px] mb-1">
                        <span className="label">Effectiveness in your design</span>
                        <span className="tele" style={{ color: worst >= 0.9 ? '#34d399' : worst >= 0.4 ? '#fbbf24' : '#f87171' }}>
                          {(worst * 100).toFixed(0)}%
                        </span>
                      </div>
                      <Meter value={worst} color={worst >= 0.9 ? '#34d399' : worst >= 0.4 ? '#fbbf24' : '#f87171'} height={4} />
                      <div className="text-[10.5px] text-slate-400 mt-1">
                        returns <span className="text-sky-300 mono">{eff.effectiveScience.toFixed(2)}</span> pts/day before downlink losses
                      </div>
                      {eff.issues.length > 0 && (
                        <div className="flex items-start gap-1.5 mt-1.5 text-[10.5px] text-amber-300 leading-snug">
                          <AlertTriangle size={11} className="flex-none mt-0.5" />
                          <span>{eff.issues[0]}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-2 pt-2 border-t border-[#16223a]">
                    <p className="text-[10.5px] text-slate-500 leading-relaxed italic">{inst.teach}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Owned>

        {list.length === 0 && (
          <div className="text-[12px] text-slate-500 text-center py-6">No instruments in this filter.</div>
        )}
      </Panel>

      <Panel className="p-4">
        <SectionTitle
          title="Data policy"
          sub="You can shrink what has to come home before it reaches the radio. Onboard processing and curation trade a little science for a lot of bandwidth."
          icon={<Sparkles size={14} className="text-emerald-400" />}
          tip="This is the cheapest way to fix a data problem: it costs nothing in mass or power, only in fidelity. Real missions do exactly this."
        />
        <Owned area="dataPolicy">
          <div className="grid sm:grid-cols-3 gap-2.5">
            {(
              [
                ['raw', 'Send everything', 'Full fidelity. Highest downlink demand.'],
                ['balanced', 'Compress & filter', 'Mild compression, ~3% science loss, 28% less data.'],
                ['curated', 'Curate hard', 'Only the best observations. ~12% science loss, 52% less data.'],
              ] as const
            ).map(([id, title, desc]) => (
              <button
                key={id}
                className="select-card"
                data-active={design.ops.dataPolicy === id}
                onClick={() => dispatch({ type: 'setOps', patch: { dataPolicy: id } })}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-slate-100">{title}</span>
                  {design.ops.dataPolicy === id && <Check size={13} className="text-sky-400" />}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{desc}</p>
              </button>
            ))}
          </div>
        </Owned>
        <div className="panel-flat p-3 mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <div>
            <div className="label">Generated</div>
            <div className="tele text-[14px] text-violet-300">{d.dataGenGB.toFixed(1)} GB/day</div>
          </div>
          <div>
            <div className="label">Returnable</div>
            <div className="tele text-[14px] text-sky-300">{d.downlinkGB.toFixed(1)} GB/day</div>
          </div>
          <div className="flex-1 min-w-[160px]">
            <div className="label mb-1">Fraction that reaches Earth</div>
            <Meter
              value={d.returnedFraction}
              color={d.returnedFraction >= 0.9 ? '#34d399' : d.returnedFraction >= 0.5 ? '#fbbf24' : '#f87171'}
            />
          </div>
          <div className="tele text-[16px]" style={{ color: d.returnedFraction >= 0.9 ? '#34d399' : '#fbbf24' }}>
            {(d.returnedFraction * 100).toFixed(0)}%
          </div>
        </div>
      </Panel>
    </div>
  );
}
