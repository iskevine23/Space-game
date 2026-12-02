import { useState } from 'react';
import clsx from 'clsx';
import { Check, Box, Sun, BatteryCharging, Compass, Cpu, Radio, Flame, Thermometer, ArrowRight } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { BUS_SLOTS, partsForSlot, partById } from '../../core/hardware';
import { Panel, SectionTitle, Chip, InfoTip, Meter } from '../../ui/primitives';
import { SpacecraftView } from '../../ui/SpacecraftView';
import { Owned, StatRow, TierDots } from './bits';
import type { BusSlot } from '../../core/types';
import { formatDistance, formatRate } from '../../core/derive';

const ICONS: Record<BusSlot, React.ReactNode> = {
  structure: <Box size={13} />,
  array: <Sun size={13} />,
  battery: <BatteryCharging size={13} />,
  adcs: <Compass size={13} />,
  computer: <Cpu size={13} />,
  comms: <Radio size={13} />,
  propulsion: <Flame size={13} />,
  thermal: <Thermometer size={13} />,
};

export function BusPanel() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const d = useDerived();
  const [slot, setSlot] = useState<BusSlot>('structure');
  if (!room || !d) return null;
  const design = room.design;
  const meta = BUS_SLOTS.find((s) => s.slot === slot)!;
  const parts = partsForSlot(slot);
  const current = partById(design.bus[slot]);

  const preview = (partId: string) => {
    const p = partById(partId)!;
    const cur = current;
    return {
      mass: p.massKg - (cur?.massKg ?? 0),
      power: p.powerW - (cur?.powerW ?? 0),
      cost: p.costM - (cur?.costM ?? 0),
      gen: (p.genW ?? 0) - (cur?.genW ?? 0),
    };
  };

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="4 · Build the spacecraft bus"
          sub="The bus is everything that is not science: structure, power, pointing, computing, radio, propulsion and thermal control. It exists only to keep the instruments alive and pointed."
          tip="A typical Earth-observation satellite spends 60–75% of its mass on the bus and only 25–40% on the instruments. Every bus kilogram is a kilogram the science cannot use."
          icon={<Box size={15} className="text-amber-400" />}
          right={
            <Chip color={d.payloadMassKg > d.payloadLimitKg ? '#f87171' : '#38bdf8'}>
              payload {d.payloadMassKg.toFixed(0)} / {d.payloadLimitKg} kg
            </Chip>
          }
        />

        <div className="grid lg:grid-cols-[1fr_260px] gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5 mb-3">
              {BUS_SLOTS.map((s) => {
                const chosen = partById(design.bus[s.slot]);
                const active = s.slot === slot;
                return (
                  <button
                    key={s.slot}
                    onClick={() => setSlot(s.slot)}
                    className={clsx(
                      'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-all',
                      active
                        ? 'border-sky-500/80 bg-sky-500/15 text-sky-200'
                        : chosen
                          ? 'border-[#1e2b45] bg-[#0d1424] text-slate-300 hover:border-sky-500/40'
                          : 'border-dashed border-amber-500/40 bg-[#0d1424] text-amber-300/90 hover:border-amber-400',
                    )}
                  >
                    <span className={active ? 'text-sky-300' : 'text-slate-500'}>{ICONS[s.slot]}</span>
                    {s.name}
                    {chosen ? <Check size={11} className="text-emerald-400" /> : <span className="text-[9px]">choose</span>}
                  </button>
                );
              })}
            </div>

            <div className="panel-flat p-3 mb-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sky-300">{ICONS[slot]}</span>
                <span className="text-[13px] font-semibold text-slate-100">{meta.name}</span>
                <InfoTip text={meta.teach} />
              </div>
              {current && (
                <div className="text-[11.5px] text-slate-400 mt-1">
                  Currently fitted: <span className="text-slate-200 font-semibold">{current.name}</span>
                </div>
              )}
            </div>

            <Owned area={slot}>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {parts.map((p) => {
                  const active = p.id === design.bus[slot];
                  const delta = preview(p.id);
                  const blockedByPointing =
                    p.requires && !p.requires.includes(design.bus.adcs ?? '');
                  return (
                    <button
                      key={p.id}
                      className="select-card"
                      data-active={active}
                      onClick={() => dispatch({ type: 'setBus', slot, partId: active ? null : p.id })}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-slate-100 leading-tight">{p.name}</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <TierDots tier={p.tier} />
                            <span className="text-[10px] text-slate-500">quality {(p.quality * 100).toFixed(0)}%</span>
                          </div>
                        </div>
                        {active && <Check size={13} className="text-sky-400 flex-none" />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{p.blurb}</p>
                      <StatRow
                        className="mt-2"
                        mass={p.massKg}
                        power={p.powerW}
                        cost={p.costM}
                        gen={p.genW}
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {p.batteryWh != null && <Chip color="#22d3ee">{p.batteryWh} Wh</Chip>}
                        {p.pointingDeg != null && <Chip color="#7dd3fc">{p.pointingDeg}° pointing</Chip>}
                        {p.linkMbps != null && (
                          <Chip color="#a78bfa">
                            {formatRate(p.linkMbps)} @ {formatDistance(p.linkRangeKm ?? 0)}
                          </Chip>
                        )}
                        {p.deltaV != null && p.deltaV > 0 && <Chip color="#fb923c">Δv {p.deltaV} m/s</Chip>}
                        {p.processing != null && p.processing > 0 && <Chip color="#34d399">−{(p.processing * 100).toFixed(0)}% data</Chip>}
                        {p.radTolerance != null && <Chip color={p.radTolerance > 0.8 ? '#34d399' : '#fbbf24'}>rad-hard {(p.radTolerance * 100).toFixed(0)}%</Chip>}
                        {p.thermal != null && <Chip color="#f472b6">thermal {(p.thermal * 100).toFixed(0)}%</Chip>}
                        {p.payloadLimitKg != null && <Chip color="#38bdf8">holds {p.payloadLimitKg} kg</Chip>}
                        {p.sunIndependent && <Chip color="#f87171">works without Sun</Chip>}
                        {p.weatherLoss != null && <Chip color="#fbbf24">−{(p.weatherLoss * 100).toFixed(0)}% weather</Chip>}
                      </div>
                      {!active && (delta.mass !== 0 || delta.cost !== 0 || delta.power !== 0 || delta.gen !== 0) && (
                        <div className="flex items-center gap-1.5 mt-2 text-[10px] text-slate-500">
                          <ArrowRight size={10} />
                          <span className={delta.mass > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                            {delta.mass > 0 ? '+' : ''}
                            {delta.mass} kg
                          </span>
                          <span className={delta.cost > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                            {delta.cost > 0 ? '+' : ''}${delta.cost.toFixed(1)}M
                          </span>
                          {delta.gen !== 0 && (
                            <span className={delta.gen > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                              {delta.gen > 0 ? '+' : ''}
                              {delta.gen} W gen
                            </span>
                          )}
                          {delta.power !== 0 && (
                            <span className={delta.power > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                              {delta.power > 0 ? '+' : ''}
                              {delta.power} W load
                            </span>
                          )}
                        </div>
                      )}
                      {blockedByPointing && (
                        <div className="text-[10.5px] text-rose-400 mt-2">
                          Requires a star tracker or fine-guidance CMGs first.
                        </div>
                      )}
                      <div className="mt-2 pt-2 border-t border-[#16223a]">
                        <p className="text-[10.5px] text-slate-500 leading-relaxed italic">{p.teach}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Owned>
          </div>

          <div className="space-y-3">
            <Panel flat className="p-3">
              <div className="label mb-1 text-center">Your spacecraft</div>
              <div className="flex justify-center">
                <SpacecraftView design={design} size={228} />
              </div>
              <div className="text-[10.5px] text-slate-500 text-center leading-snug">
                The schematic redraws from the hardware you pick — arrays, dish, boom, radar and telescope are all real
                selections.
              </div>
            </Panel>
            <Panel flat className="p-3 space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="label">Bus vs payload mass</span>
                  <span className="tele text-slate-300">{d.busMassKg.toFixed(0)} + {d.payloadMassKg.toFixed(0)} kg</span>
                </div>
                <div className="flex h-2 rounded-full overflow-hidden bg-[#16223a]">
                  <div style={{ width: `${(d.busMassKg / Math.max(1, d.massKg)) * 100}%`, background: '#64748b' }} />
                  <div style={{ width: `${(d.payloadMassKg / Math.max(1, d.massKg)) * 100}%`, background: '#38bdf8' }} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                  <span>bus {((d.busMassKg / Math.max(1, d.massKg)) * 100).toFixed(0)}%</span>
                  <span className="text-sky-400">science {((d.payloadMassKg / Math.max(1, d.massKg)) * 100).toFixed(0)}%</span>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="label">Eclipse battery</span>
                  <span className="tele" style={{ color: d.batteryOk ? '#34d399' : '#f87171' }}>
                    {d.batteryWh} / {d.batteryNeedWh.toFixed(0)} Wh
                  </span>
                </div>
                <Meter value={d.batteryWh} max={Math.max(1, d.batteryNeedWh)} color={d.batteryOk ? '#34d399' : '#f87171'} />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="label">Pointing accuracy</span>
                  <span className="tele text-sky-300">{d.pointingDeg === 99 ? 'none' : `${d.pointingDeg}°`}</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  Smaller is better. Sharp cameras need ≤0.02°, a space telescope needs ≤0.005°.
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </Panel>
    </div>
  );
}
