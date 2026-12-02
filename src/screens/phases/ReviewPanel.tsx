import { Rocket, Wand2, Save, Share2, ShieldCheck, Users } from 'lucide-react';
import { useApp, useDerived } from '../../state/store';
import { scenarioById, difficultyConfig, roleMeta } from '../../core/scenarios';
import { orbitById, launcherById } from '../../core/orbits';
import { partById, instrumentById, BUS_SLOTS, CATEGORY_META } from '../../core/hardware';
import { allReady } from '../../core/room';
import { Panel, SectionTitle, Chip, InfoTip } from '../../ui/primitives';
import { ChecksList } from '../../ui/ChecksList';
import { OrbitDiagram } from '../../ui/OrbitDiagram';
import { SpacecraftView } from '../../ui/SpacecraftView';
import { formatMoney, formatDistance, suggestBaseline } from '../../core/derive';
import type { RoleId } from '../../core/types';
import { CreateChallenge } from '../../ui/ChallengePanel';

export function ReviewPanel() {
  const room = useApp((s) => s.room);
  const playerId = useApp((s) => s.playerId);
  const dispatch = useApp((s) => s.dispatch);
  const toast = useApp((s) => s.toast);
  const setModal = useApp((s) => s.setModal);
  const saveCurrent = useApp((s) => s.saveCurrent);
  const d = useDerived();
  if (!room || !d) return null;
  const design = room.design;
  const scenario = scenarioById(design.scenarioId);
  const diff = difficultyConfig(design.difficulty);
  const orbit = orbitById(design.orbitId);
  const launcher = launcherById(design.launcherId);
  const me = room.players.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const signed = me ? room.lockedIn.includes(me.role) : false;
  const everyoneReady = allReady(room);
  const canLaunch = d.ready && (room.mode === 'solo' || everyoneReady || isHost);

  const jump = (role: RoleId) => {
    const map: Record<RoleId, 'orbit' | 'bus' | 'payload' | 'ops'> = {
      architect: 'orbit',
      engineer: 'bus',
      science: 'payload',
      flight: 'ops',
    };
    dispatch({ type: 'setPhase', phase: map[role] });
  };

  return (
    <div className="space-y-4">
      <Panel className="p-4" glow>
        <SectionTitle
          title="7 · Flight readiness review"
          sub="This is the real gate. In a space programme every one of these checks is a review board with engineers arguing about margins. Blocking issues must be fixed; cautions are risks you are choosing to accept."
          tip="A mission can launch with cautions — that is a judgement call. It cannot launch with a negative power balance or an overweight spacecraft."
          icon={<ShieldCheck size={15} className="text-emerald-400" />}
          right={
            <>
              <button
                className="btn btn-sm"
                onClick={() => {
                  dispatch({ type: 'loadDesign', design: suggestBaseline(design.scenarioId, design.difficulty) });
                  toast('Loaded a reference baseline for this scenario. Adjust it and make it yours.', 'info');
                }}
                title="Load a working reference design you can then modify"
              >
                <Wand2 size={13} /> Suggest baseline
              </button>
              <button className="btn btn-sm" onClick={saveCurrent}>
                <Save size={13} /> Save
              </button>
              <button className="btn btn-sm" onClick={() => setModal('share')}>
                <Share2 size={13} /> Share
              </button>
            </>
          }
        />

        <div className="grid xl:grid-cols-[1.25fr_1fr] gap-4">
          <div>
            <ChecksList checks={d.checks} onJump={jump} />
          </div>

          <div className="space-y-3">
            <Panel flat className="p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="label">Mission card</span>
                <Chip color={diff.color}>{diff.name}</Chip>
              </div>
              <div className="text-[16px] font-semibold text-slate-50">{design.missionName || 'Unnamed mission'}</div>
              <div className="text-[11.5px] text-slate-400 mt-0.5">
                {scenario.emoji} {scenario.name}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <div className="panel-flat p-2.5 flex flex-col items-center">
                  <SpacecraftView design={design} size={150} />
                  <span className="label mt-1">Spacecraft</span>
                </div>
                <div className="panel-flat p-2.5 flex flex-col items-center justify-center">
                  <OrbitDiagram orbit={orbit ?? null} size={150} compact />
                  <span className="label mt-1">{orbit?.short ?? 'no orbit'}</span>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-[11.5px]">
                <Row k="Launch vehicle" v={launcher?.name ?? '—'} />
                <Row k="Launch capacity" v={`${d.massKg.toFixed(0)} / ${d.capacityKg.toFixed(0)} kg`} />
                <Row k="Link distance" v={orbit ? formatDistance(orbit.rangeKm) : '—'} />
                <Row k="Development" v={`${d.scheduleMonths} months`} />
                <Row k="Operations" v={`${design.ops.lifetimeYears} years`} />
                <Row k="Total cost" v={`${formatMoney(d.costTotalM)} of ${formatMoney(d.budgetM)}`} />
                <Row k="Science rate" v={`${d.sciencePerDay.toFixed(2)} pts/day`} />
              </div>
            </Panel>

            <Panel flat className="p-3">
              <div className="label mb-2">Configuration manifest</div>
              <div className="space-y-1">
                {BUS_SLOTS.map((s) => {
                  const p = partById(design.bus[s.slot]);
                  return (
                    <div key={s.slot} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-slate-500 flex-none">{s.name}</span>
                      <span className={p ? 'text-slate-200 truncate text-right' : 'text-rose-400'}>{p?.name ?? 'not selected'}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-[#1e2b45]">
                <div className="label mb-1.5">Payload</div>
                {design.instruments.length === 0 && <div className="text-[11.5px] text-rose-400">No instruments</div>}
                <div className="flex flex-wrap gap-1">
                  {design.instruments.map((id) => {
                    const i = instrumentById(id);
                    if (!i) return null;
                    return (
                      <Chip key={id} color={CATEGORY_META[i.category].color}>
                        {i.name}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </Panel>

      <CreateChallenge />

      <Panel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Rocket size={16} className={canLaunch ? 'text-amber-400' : 'text-slate-600'} />
              <span className="text-[15px] font-semibold text-slate-100">
                {canLaunch ? 'Cleared for launch' : d.ready ? 'Waiting for the crew' : `${d.blockers} blocking issue${d.blockers === 1 ? '' : 's'} to resolve`}
              </span>
              <InfoTip text="Launching starts the mission simulation. You will fly month by month, handle anomalies, and watch your science accumulate against the objectives." />
            </div>
            <p className="text-[12px] text-slate-400 mt-1 max-w-xl leading-relaxed">
              {d.ready
                ? room.mode === 'team'
                  ? 'Every connected crew member must sign off the design. The host can override and launch.'
                  : 'Your design closes. Launch when you are ready — you can always come back and fly a different design.'
                : 'Open the blocking checks above to see exactly what is wrong and why. Each one links to the role that owns the fix.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-none">
            {room.mode === 'team' && me && (
              <button
                className={signed ? 'btn' : 'btn btn-primary'}
                onClick={() => dispatch({ type: 'lockIn', value: !signed })}
              >
                <ShieldCheck size={14} />
                {signed ? 'Withdraw sign-off' : `Sign off as ${roleMeta(me.role).short}`}
              </button>
            )}
            <button
              className="btn btn-go"
              disabled={!canLaunch}
              onClick={() => dispatch({ type: 'startMission' })}
            >
              <Rocket size={15} />
              {room.mode === 'team' && !everyoneReady && isHost ? 'Launch (host override)' : 'Launch mission'}
            </button>
          </div>
        </div>

        {room.mode === 'team' && (
          <div className="mt-3 pt-3 border-t border-[#1e2b45]">
            <div className="flex items-center gap-2 mb-2">
              <Users size={12} className="text-slate-500" />
              <span className="label">Crew sign-off</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {room.players.filter((p) => p.connected).map((p) => {
                const ok = room.lockedIn.includes(p.role);
                return (
                  <span
                    key={p.id}
                    className="chip"
                    style={{
                      color: ok ? '#34d399' : p.color,
                      borderColor: ok ? '#34d39955' : `${p.color}44`,
                      background: ok ? '#34d39912' : undefined,
                    }}
                  >
                    {ok ? '✓' : '○'} {p.name} · {roleMeta(p.role).short}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-500">{k}</span>
      <span className="tele text-slate-200 text-right truncate">{v}</span>
    </div>
  );
}
