import { useState } from 'react';
import clsx from 'clsx';
import { Rocket, Orbit as OrbitIcon, AlertTriangle, Check } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { ORBITS, LAUNCHERS, orbitById, launcherById, ORBIT_CLASS_LABEL } from '../../core/orbits';
import { scenarioById } from '../../core/scenarios';
import { Panel, SectionTitle, Chip, InfoTip, Meter } from '../../ui/primitives';
import { OrbitDiagram, OrbitLegend } from '../../ui/OrbitDiagram';
import { Owned, KeyFacts, ProsCons } from './bits';
import { formatDistance } from '../../core/derive';

export function OrbitPanel() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const d = useDerived();
  const [hover, setHover] = useState<string | null>(null);
  if (!room || !d) return null;
  const design = room.design;
  const scenario = scenarioById(design.scenarioId);
  const orbit = orbitById(design.orbitId);
  const shown = orbitById(hover) ?? orbit;

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="2 · Choose where you will fly"
          sub="The orbit is the single most consequential decision in the mission. It sets your coverage, your power, your radiation dose, your lifetime, and how hard it is to phone home."
          tip="Changing orbit changes almost every other number in the design. There is no best orbit — only the orbit that matches your objective."
          icon={<OrbitIcon size={15} className="text-sky-400" />}
        />
        <Owned area="orbit">
          <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2.5">
            {ORBITS.map((o) => {
              const active = o.id === design.orbitId;
              const allowed = !scenario.requiredClasses || scenario.requiredClasses.includes(o.klass);
              const launcher = launcherById(design.launcherId);
              const cap = launcher ? launcher.leoCapacityKg * o.capacityFactor : 0;
              const fits = cap >= d.massKg;
              return (
                <button
                  key={o.id}
                  className="select-card"
                  data-active={active}
                  onMouseEnter={() => setHover(o.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => dispatch({ type: 'patchDesign', patch: { orbitId: o.id } })}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-slate-100 leading-tight">{o.short}</div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">{ORBIT_CLASS_LABEL[o.klass]}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-none">
                      {active && <Check size={13} className="text-sky-400" />}
                      {!allowed && (
                        <span className="chip" style={{ color: '#f87171', borderColor: '#f8717144' }}>
                          off-objective
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed line-clamp-2">{o.blurb}</p>
                  <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                    {[
                      ['Coverage', `${(o.coverage * 100).toFixed(0)}%`, o.coverage >= (scenario.minCoverage ?? 0) ? '#34d399' : '#fbbf24'],
                      ['Sunlight', `${(o.sunlight * 100).toFixed(0)}%`, '#fbbf24'],
                      ['Radiation', o.radiation > 0.6 ? 'severe' : o.radiation > 0.35 ? 'moderate' : 'low', o.radiation > 0.6 ? '#f87171' : o.radiation > 0.35 ? '#fbbf24' : '#34d399'],
                    ].map(([k, v, c]) => (
                      <div key={k}>
                        <div className="label text-[8.5px]">{k}</div>
                        <div className="tele text-[11px] mt-0.5" style={{ color: c as string }}>
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="label text-[8.5px]">Payload cap</span>
                    <Meter value={o.capacityFactor} color={fits ? '#38bdf8' : '#f87171'} height={3} className="flex-1" />
                    <span className="tele text-[10px] text-slate-400">{(o.capacityFactor * 100).toFixed(0)}%</span>
                  </div>
                  {launcher && (
                    <div className={clsx('text-[10px] mt-1', fits ? 'text-slate-500' : 'text-rose-400')}>
                      {cap.toFixed(0)} kg with {launcher.name}
                      {!fits && ` — you are ${Math.max(0, d.massKg - cap).toFixed(0)} kg over`}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Owned>
      </Panel>

      {shown && (
        <Panel className="p-4">
          <div className="grid lg:grid-cols-[auto_1fr] gap-5">
            <div className="flex flex-col items-center gap-2">
              <OrbitDiagram orbit={shown} size={272} />
              <OrbitLegend orbit={shown} />
            </div>
            <div className="min-w-0">
              <SectionTitle
                title={shown.name}
                sub={shown.blurb}
                right={hover && hover !== design.orbitId ? <Chip color="#64748b">preview</Chip> : <Chip color="#34d399">selected</Chip>}
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="panel-flat p-3">
                  <KeyFacts
                    facts={[
                      ['Altitude', shown.altitudeKm >= 1e6 ? `${(shown.altitudeKm / 1e6).toFixed(1)} M km` : `${shown.altitudeKm.toLocaleString()} km`],
                      ['Link distance', formatDistance(shown.rangeKm)],
                      ['One-way light time', shown.lightDelaySec >= 60 ? `${(shown.lightDelaySec / 60).toFixed(1)} min` : `${shown.lightDelaySec.toFixed(3)} s`],
                      ['Ground contact / day', `${shown.passMinutes} min`],
                      ['Revisit', shown.revisitHours === 0 ? 'continuous' : `${shown.revisitHours} h`],
                      ['Longest eclipse', `${shown.eclipseHours.toFixed(2)} h`],
                      ['Station keeping', `${shown.stationKeeping} m/s per year`],
                      ['Launch capacity', `${(shown.capacityFactor * 100).toFixed(0)}% of LEO`],
                    ]}
                  />
                </div>
                <div className="space-y-3">
                  <ProsCons pros={shown.pros} cons={shown.cons} />
                  <div className="panel-flat p-2.5 border-sky-500/25">
                    <div className="label text-sky-400/90 mb-1">Learn</div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed">{shown.teach}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      )}

      <Panel className="p-4" glow>
        <SectionTitle
          title="3 · Choose your ride to space"
          sub="Capacity is quoted to low Earth orbit. Multiply it by the orbit factor to see what actually reaches your destination — and check your spacecraft fits before you fall in love with a rocket."
          tip="A launcher is bought in kilograms and energy, not in dollars per kilogram. A cheap rocket that cannot carry your spacecraft is infinitely expensive."
          icon={<Rocket size={15} className="text-amber-400" />}
          right={
            d.capacityKg > 0 ? (
              <Chip color={d.massMarginPct < 0 ? '#f87171' : d.massMarginPct < 0.08 ? '#fbbf24' : '#34d399'}>
                {d.massKg.toFixed(0)} kg / {d.capacityKg.toFixed(0)} kg
              </Chip>
            ) : undefined
          }
        />
        <Owned area="orbit">
          <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2.5">
            {LAUNCHERS.map((l) => {
              const active = l.id === design.launcherId;
              const cap = orbit ? l.leoCapacityKg * orbit.capacityFactor : l.leoCapacityKg;
              const reaches = orbit ? l.maxClass.includes(orbit.klass) : true;
              const lockedOk = !l.lockedOrbit || l.lockedOrbit === design.orbitId;
              const usable = reaches && lockedOk;
              const fits = cap >= d.massKg;
              return (
                <button
                  key={l.id}
                  className="select-card"
                  data-active={active}
                  onClick={() => dispatch({ type: 'patchDesign', patch: { launcherId: l.id } })}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-slate-100">{l.name}</div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">{l.family}</div>
                    </div>
                    {active && <Check size={13} className="text-sky-400 flex-none" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed line-clamp-2">{l.blurb}</p>
                  <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                    <div>
                      <div className="label text-[8.5px]">To {orbit?.short ?? 'LEO'}</div>
                      <div className="tele text-[11.5px] mt-0.5" style={{ color: fits ? '#38bdf8' : '#f87171' }}>
                        {cap.toFixed(0)} kg
                      </div>
                    </div>
                    <div>
                      <div className="label text-[8.5px]">Price</div>
                      <div className="tele text-[11.5px] text-lime-300 mt-0.5">${l.costM}M</div>
                    </div>
                    <div>
                      <div className="label text-[8.5px]">Reliability</div>
                      <div className="tele text-[11.5px] mt-0.5" style={{ color: l.reliability > 0.95 ? '#34d399' : '#fbbf24' }}>
                        {(l.reliability * 100).toFixed(1)}%
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Meter value={d.massKg} max={Math.max(cap, 1)} color={fits ? '#34d399' : '#f87171'} height={4} className="flex-1" />
                    <span className="text-[10px] text-slate-500">{l.scheduleMonths} mo wait</span>
                  </div>
                  {!usable && (
                    <div className="flex items-center gap-1.5 text-[10.5px] text-rose-400 mt-2">
                      <AlertTriangle size={11} />
                      {!reaches ? `Cannot reach ${orbit?.short}` : `Rideshare only flies to ${orbitById(l.lockedOrbit!)?.short}`}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Owned>
        <div className="panel-flat p-3 mt-3 border-sky-500/20">
          <div className="flex items-center gap-1.5 mb-1">
            <InfoTip text="Payload capacity falls steeply with destination energy. The same rocket that lifts 6 200 kg to LEO can only send about 1 240 kg to Mars." />
            <span className="label text-sky-400/90">Why capacity shrinks</span>
          </div>
          <p className="text-[11.5px] text-slate-300 leading-relaxed">
            Getting to a higher orbit or another planet means giving the spacecraft more velocity. That energy comes out
            of the same rocket, so the payload must be lighter. In this game the multiplier is{' '}
            <span className="text-sky-300 mono">{orbit ? `${(orbit.capacityFactor * 100).toFixed(0)}%` : '—'}</span> for{' '}
            {orbit?.short ?? 'your orbit'}.
          </p>
        </div>
      </Panel>
    </div>
  );
}
