import { Target, Sparkles, BookOpen, Rocket, Users } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { SCENARIOS, DIFFICULTIES, scenarioById, difficultyConfig } from '../../core/scenarios';
import { CATEGORY_META } from '../../core/hardware';
import { Panel, SectionTitle, Chip, InfoTip, Segmented } from '../../ui/primitives';
import { Owned } from './bits';
import type { Difficulty } from '../../core/types';
import { formatMoney } from '../../core/derive';

export function BriefPanel() {
  const room = useApp((s) => s.room);
  const dispatch = useApp((s) => s.dispatch);
  const setModal = useApp((s) => s.setModal);
  const d = useDerived();
  if (!room || !d) return null;
  const design = room.design;
  const scenario = scenarioById(design.scenarioId);
  const diff = difficultyConfig(design.difficulty);

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="1 · Choose your mission"
          sub="Every mission starts with a question you want to answer. The objective decides which instruments you need, where you must fly, and how long you must survive."
          tip="Real mission design is objective-first: scientists state what they need to measure, and engineers work backwards to a spacecraft that can do it within a budget."
          icon={<Target size={15} className="text-sky-400" />}
          right={
            <button className="btn btn-sm" onClick={() => setModal('help')}>
              <BookOpen size={13} /> How to play
            </button>
          }
        />
        {room.challenge && (
          <div className="panel-flat p-3 mb-3 border-amber-500/35">
            <div className="text-[12.5px] font-semibold text-amber-200">
              🏆 Challenge {room.challenge.code} — objective locked
            </div>
            <p className="text-[11.5px] text-slate-300 mt-1 leading-relaxed">
              Every crew flying this challenge gets the same scenario, the same budget and the same random seed
              ({room.challenge.seed}). You may change everything about the spacecraft, the orbit, the launcher and the
              operations plan — that is the competition. Sandbox is disabled.
            </p>
          </div>
        )}
        <Owned area="orbit">
          <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2.5">
            {SCENARIOS.map((s) => {
              const active = s.id === design.scenarioId;
              return (
                <button
                  key={s.id}
                  className="select-card"
                  data-active={active}
                  disabled={Boolean(room.challenge) && !active}
                  onClick={() => dispatch({ type: 'patchDesign', patch: { scenarioId: s.id } })}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="text-[22px] leading-none flex-none">{s.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-slate-100 leading-tight">{s.name}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: s.accent }}>
                        {s.tagline}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed line-clamp-3">{s.brief}</p>
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    <Chip color="#a3e635">{formatMoney(s.budgetM * diff.budgetFactor)}</Chip>
                    <Chip color="#38bdf8">{s.minLifetimeYears}+ years</Chip>
                    {Object.keys(s.targets).map((c) => (
                      <Chip key={c} color={CATEGORY_META[c].color}>
                        {CATEGORY_META[c].label}
                      </Chip>
                    ))}
                  </div>
                  <div className="text-[10.5px] text-slate-500 mt-2 italic">{s.difficultyNote}</div>
                </button>
              );
            })}
          </div>
        </Owned>
      </Panel>

      <div className="grid lg:grid-cols-[1.35fr_1fr] gap-4">
        <Panel className="p-4">
          <SectionTitle
            title="Mission requirements"
            sub={`${scenario.agency} · ${scenario.name}`}
            icon={<span className="text-[17px]">{scenario.emoji}</span>}
          />
          <p className="text-[12.5px] text-slate-300 leading-relaxed">{scenario.brief}</p>

          <div className="mt-3.5 space-y-1.5">
            <div className="label mb-1">Success criteria</div>
            {scenario.goals.map((g, i) => (
              <div key={i} className="flex items-start gap-2 panel-flat px-2.5 py-2">
                <span className="w-4 h-4 rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[9px] grid place-items-center flex-none mt-0.5 font-bold">
                  {i + 1}
                </span>
                <span className="text-[12px] text-slate-300 leading-snug">{g}</span>
              </div>
            ))}
          </div>

          <div className="mt-3.5 panel-flat p-3 border-sky-500/25">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Sparkles size={12} className="text-sky-400" />
              <span className="label text-sky-400/90">What this mission teaches</span>
            </div>
            <p className="text-[12px] text-slate-300 leading-relaxed">{scenario.teach}</p>
          </div>

          <div className="mt-3.5">
            <div className="label mb-2">Science targets</div>
            <div className="space-y-2">
              {Object.entries(scenario.targets).map(([c, target]) => {
                const meta = CATEGORY_META[c];
                const rate = d.scienceByCategory[c as keyof typeof d.scienceByCategory] ?? 0;
                return (
                  <div key={c} className="flex items-center gap-2.5">
                    <span className="text-[11.5px] font-semibold w-[124px] flex-none truncate" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    <span className="tele text-[12px] text-slate-300 flex-none w-[74px]">{target.toLocaleString()} pts</span>
                    <span className="text-[11px] text-slate-500 truncate">
                      {rate > 0 ? `your design: ${rate.toFixed(2)} pts/day` : 'no instrument yet'}
                    </span>
                    <InfoTip text={meta.teach} />
                  </div>
                );
              })}
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel className="p-4">
            <SectionTitle title="Mission identity" sub="Give your spacecraft a name — it goes on the mission board." />
            <input
              type="text"
              value={design.missionName}
              maxLength={30}
              placeholder="e.g. Aurora-1"
              onChange={(e) => dispatch({ type: 'patchDesign', patch: { missionName: e.target.value } })}
            />
            <div className="mt-4">
              <div className="flex items-center gap-1.5 mb-2">
                <span className="label">Difficulty</span>
                <InfoTip text="Difficulty scales your budget, how often anomalies happen, and how much damage they do. Cadet is designed for first-time and younger mission designers." />
              </div>
              <Owned area="orbit">
                <Segmented
                  value={design.difficulty}
                  onChange={(v) => dispatch({ type: 'patchDesign', patch: { difficulty: v as Difficulty } })}
                  options={DIFFICULTIES.map((x) => ({ id: x.id, label: x.name, hint: x.tagline }))}
                />
              </Owned>
              <div className="panel-flat p-2.5 mt-2.5">
                <div className="text-[12px] font-semibold" style={{ color: diff.color }}>
                  {diff.name} · {diff.tagline}
                </div>
                <p className="text-[11.5px] text-slate-400 mt-1 leading-relaxed">{diff.teach}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  <Chip color="#a3e635">budget ×{diff.budgetFactor}</Chip>
                  <Chip color="#fbbf24">anomalies ×{diff.eventRate}</Chip>
                  <Chip color="#f87171">damage ×{diff.severityFactor}</Chip>
                </div>
              </div>
            </div>
            {room.sandbox && (
              <div className="panel-flat p-2.5 mt-3 border-emerald-500/30">
                <div className="text-[12px] font-semibold text-emerald-300">Sandbox mode</div>
                <p className="text-[11.5px] text-slate-400 mt-1 leading-relaxed">
                  Effectively unlimited budget. Every other law of physics still applies — mass, power, data and delta-v
                  still have to close. Scores from sandbox are marked separately on the board.
                </p>
              </div>
            )}
          </Panel>

          <Panel className="p-4">
            <SectionTitle title="The six resources" sub="Keep these balanced and your mission flies." icon={<Rocket size={14} className="text-amber-400" />} />
            <div className="space-y-2">
              {[
                ['Budget', 'Build + launch + operations + testing + reserve.', '#a3e635'],
                ['Mass', 'Everything you fly must fit the launcher’s capacity to your orbit.', '#38bdf8'],
                ['Power', 'Average sunlight generation must exceed everything you switch on.', '#fbbf24'],
                ['Data', 'What you generate must fit through the link during ground contacts.', '#a78bfa'],
                ['Time', 'Development schedule plus the years of operations the science needs.', '#22d3ee'],
                ['Risk', 'Radiation, mechanisms and thin margins turn into anomalies in flight.', '#f87171'],
              ].map(([name, text, color]) => (
                <div key={name} className="flex gap-2.5 items-start">
                  <span className="w-1.5 h-1.5 rounded-full mt-1.5 flex-none" style={{ background: color }} />
                  <div>
                    <span className="text-[12px] font-semibold" style={{ color }}>
                      {name}
                    </span>
                    <span className="text-[11.5px] text-slate-400"> — {text}</span>
                  </div>
                </div>
              ))}
            </div>
            {room.mode === 'team' && (
              <div className="panel-flat p-2.5 mt-3 border-violet-500/25">
                <div className="flex items-center gap-1.5">
                  <Users size={12} className="text-violet-400" />
                  <span className="text-[12px] font-semibold text-violet-300">Team play</span>
                </div>
                <p className="text-[11.5px] text-slate-400 mt-1 leading-relaxed">
                  Each role owns part of the design. You will have to negotiate: the Science Lead wants instruments, the
                  Engineer needs mass and power for them, and the Flight Director has to send the data home.
                </p>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
