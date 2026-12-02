import { useEffect, useMemo, useState } from 'react';
import { Swords, CalendarDays, Trophy, Users, Rocket, Copy, Check, Loader2, Hash } from 'lucide-react';
import { useApp } from '../state/store';
import { dailyChallenge, challengeFromCode, makeChallenge } from '../core/challenge';
import type { Challenge } from '../core/challenge';
import { scenarioById, difficultyConfig } from '../core/scenarios';
import { Panel, SectionTitle, Chip, InfoTip, Empty, Segmented } from './primitives';
import { formatMoney } from '../core/derive';

/** The daily challenge plus entry by code — the competitive front door. */
export function ChallengeCard() {
  const startChallenge = useApp((s) => s.startChallenge);
  const createChallengeTeam = useApp((s) => s.createChallengeTeam);
  const enterChallengeCode = useApp((s) => s.enterChallengeCode);
  const playerName = useApp((s) => s.playerName);
  const setIdentity = useApp((s) => s.setIdentity);
  const toast = useApp((s) => s.toast);
  const [code, setCode] = useState('');
  const [picked, setPicked] = useState<Challenge | null>(null);
  const [teamMode, setTeamMode] = useState<'solo' | 'team'>('solo');
  const [busy, setBusy] = useState(false);

  const today = useMemo(() => dailyChallenge(), []);
  const active = picked ?? today;
  const scenario = scenarioById(active.scenarioId);
  const diff = difficultyConfig(active.difficulty);

  const play = async (baseline: boolean) => {
    if (!playerName.trim()) setIdentity('Commander');
    if (teamMode === 'team') {
      setBusy(true);
      try {
        await createChallengeTeam(active);
      } catch (e) {
        toast((e as Error).message, 'bad');
      } finally {
        setBusy(false);
      }
    } else {
      startChallenge(active, baseline);
    }
  };

  return (
    <Panel className="p-4" glow>
      <SectionTitle
        title="Competitive challenge"
        sub="Same objective, same budget, same random seed for everybody. The only difference between two scores is the engineering."
        icon={<Swords size={15} className="text-amber-400" />}
        tip="Challenge codes are self-describing: they encode the scenario, difficulty and seed. Anyone can play the same challenge from the code alone, and every score is ranked on one board."
        right={
          <Segmented
            size="sm"
            value={teamMode}
            onChange={setTeamMode}
            options={[
              { id: 'solo', label: 'Solo' },
              { id: 'team', label: 'Team' },
            ]}
          />
        }
      />

      <div className="panel-flat p-3 border-amber-500/30">
        <div className="flex items-start gap-3">
          <span className="text-[26px] leading-none flex-none">{scenario.emoji}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13.5px] font-semibold text-slate-100">{scenario.name}</span>
              {active.daily ? (
                <Chip color="#fbbf24">
                  <CalendarDays size={10} /> today
                </Chip>
              ) : (
                <Chip color="#a78bfa">
                  <Hash size={10} /> custom
                </Chip>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{scenario.tagline}</div>
            <div className="flex flex-wrap gap-1 mt-2">
              <Chip color={diff.color}>{diff.name}</Chip>
              <Chip color="#a3e635">{formatMoney(scenario.budgetM * diff.budgetFactor)}</Chip>
              <Chip color="#38bdf8">{scenario.minLifetimeYears}+ years</Chip>
              <Chip color="#64748b">seed {active.seed}</Chip>
            </div>
          </div>
          <div className="flex-none text-right">
            <div className="label">code</div>
            <div className="mono text-[15px] text-amber-300 tracking-wider">{active.code}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn btn-go btn-sm" disabled={busy} onClick={() => play(false)}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : teamMode === 'team' ? <Users size={13} /> : <Rocket size={13} />}
            {teamMode === 'team' ? 'Create team challenge room' : 'Play this challenge'}
          </button>
          {teamMode === 'solo' && (
            <button className="btn btn-sm" onClick={() => play(true)}>
              Play from a baseline
            </button>
          )}
          {picked && (
            <button className="btn btn-ghost btn-sm" onClick={() => setPicked(null)}>
              Back to today
            </button>
          )}
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-center gap-1.5 mb-2">
          <span className="label">Enter a challenge code</span>
          <InfoTip text="Daily codes look like D261202 (2 Dec 2026). Custom codes look like C21-1K9F3 and are created from any mission's Share dialog — hand one to another crew to compete head to head." />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={code}
            placeholder="D261202 or C21-1K9F3"
            className="mono uppercase tracking-wider"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const c = enterChallengeCode(code);
                if (c) setPicked(c);
              }
            }}
          />
          <button
            className="btn btn-sm flex-none"
            disabled={!code.trim()}
            onClick={() => {
              const c = enterChallengeCode(code);
              if (c) setPicked(c);
            }}
          >
            Load
          </button>
        </div>
      </div>
    </Panel>
  );
}

/** Ranked results for one challenge code. */
export function ChallengeBoard({ code, compact }: { code: string; compact?: boolean }) {
  const board = useApp((s) => s.challengeBoard);
  const refresh = useApp((s) => s.refreshChallengeBoard);
  const playerId = useApp((s) => s.playerId);
  const room = useApp((s) => s.room);

  useEffect(() => {
    void refresh(code);
  }, [code, refresh]);

  const challenge = challengeFromCode(code);
  const list = board.filter((e) => e.challengeCode === code);

  return (
    <div>
      {!compact && (
        <SectionTitle
          title={`Challenge ${code} standings`}
          sub={challenge ? `${scenarioById(challenge.scenarioId).name} · ${difficultyConfig(challenge.difficulty).name} · seed ${challenge.seed}` : 'Ranked results for this challenge.'}
          icon={<Trophy size={14} className="text-amber-400" />}
          right={
            <button className="btn btn-xs" onClick={() => void refresh(code)}>
              Refresh
            </button>
          }
        />
      )}
      {list.length === 0 ? (
        <Empty
          icon={<Swords size={24} />}
          title="No results yet for this challenge"
          sub="Fly it to completion and your score will be ranked here. Share the code so other crews fly the identical mission."
        />
      ) : (
        <div className="space-y-1.5">
          {list.map((e, i) => {
            const mine = room?.players.some((p) => p.id === playerId) && e.crew.some((c) => room.players.some((p) => p.name === c));
            return (
              <div
                key={e.id}
                className="panel-flat px-3 py-2 flex items-center gap-2.5"
                style={mine ? { borderColor: '#38bdf866' } : undefined}
              >
                <span
                  className="tele text-[12px] w-6 flex-none text-center"
                  style={{ color: i === 0 ? '#fbbf24' : i === 1 ? '#cbd5e1' : i === 2 ? '#fb923c' : '#64748b' }}
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-slate-100 truncate">
                    {e.missionName}
                    {mine && <span className="text-sky-400 font-normal"> · you</span>}
                  </div>
                  <div className="text-[10.5px] text-slate-500 truncate">{e.crew.join(', ') || 'solo'}</div>
                </div>
                {e.teamSize > 1 && (
                  <Chip color="#a78bfa">
                    <Users size={10} /> {e.teamSize}
                  </Chip>
                )}
                <span className="tele text-[14px] text-sky-300 flex-none w-8 text-right">{e.score}</span>
                <span className="tele text-[13px] text-amber-300 flex-none w-4 text-right">{e.grade}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Turn the current mission settings into a shareable competitive challenge. */
export function CreateChallenge() {
  const room = useApp((s) => s.room);
  const toast = useApp((s) => s.toast);
  const [created, setCreated] = useState<Challenge | null>(null);
  const [copied, setCopied] = useState(false);
  if (!room) return null;

  const create = () => {
    const seed = room.challenge?.seed ?? room.sim?.seed;
    const c = makeChallenge(room.design.scenarioId, room.design.difficulty, seed);
    setCreated(c);
  };

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.code);
      setCopied(true);
      toast('Challenge code copied — send it to another crew.', 'good');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Copy failed — select the code manually.', 'bad');
    }
  };

  return (
    <div className="panel-flat p-3 border-amber-500/25">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Swords size={12} className="text-amber-400" />
        <span className="label text-amber-400/90">Challenge another crew</span>
        <InfoTip text="Creates a code that locks the scenario, difficulty and random seed. Another team can design a completely different spacecraft for the identical mission, and both scores land on the same board." />
      </div>
      {created ? (
        <>
          <div className="flex items-center gap-2">
            <div className="flex-1 mono text-[17px] tracking-[0.2em] text-amber-300 bg-[#08101f] border border-[#1e2b45] rounded-lg px-3 py-2 text-center">
              {created.code}
            </div>
            <button className="btn btn-sm flex-none" onClick={copy}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
            {scenarioById(created.scenarioId).name} · {difficultyConfig(created.difficulty).name} · seed {created.seed}.
            Anyone who enters this code flies the same objective with the same anomalies.
          </p>
        </>
      ) : (
        <>
          <p className="text-[11.5px] text-slate-400 leading-relaxed">
            Lock this scenario, difficulty and seed into a code. Another crew designs a different spacecraft for the
            identical mission and both scores are ranked together.
          </p>
          <button className="btn btn-sm mt-2" onClick={create}>
            <Swords size={13} /> Create challenge code
          </button>
        </>
      )}
    </div>
  );
}
