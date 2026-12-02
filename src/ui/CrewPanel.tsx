import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Copy, Check, Send, Users, Crown, Wifi, WifiOff, ShieldCheck, Lock, Unlock } from 'lucide-react';
import { useApp } from '../state/store';
import { ROLES, roleMeta } from '../core/scenarios';
import { allReady } from '../core/room';
import type { RoleId } from '../core/types';

export function CrewPanel({ onClose }: { onClose?: () => void }) {
  const room = useApp((s) => s.room);
  const playerId = useApp((s) => s.playerId);
  const netStatus = useApp((s) => s.netStatus);
  const netError = useApp((s) => s.netError);
  const dispatch = useApp((s) => s.dispatch);
  const toast = useApp((s) => s.toast);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);
  const isHost = room?.hostId === playerId;

  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' });
  }, [room?.chat.length]);

  if (!room) return null;

  const invite = `${location.origin}${location.pathname}?room=${room.code}`;

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast(`${label} copied.`, 'good');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Copy failed — select and copy manually.', 'bad');
    }
  };

  const send = () => {
    if (!text.trim()) return;
    dispatch({ type: 'chat', text });
    setText('');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {room.mode === 'team' && (
        <div className="p-3 border-b border-[#1e2b45]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="label">Mission room</span>
            <span
              className="chip"
              style={{
                color: netStatus === 'online' ? '#34d399' : '#fbbf24',
                borderColor: netStatus === 'online' ? '#34d39955' : '#fbbf2455',
              }}
            >
              {netStatus === 'online' ? <Wifi size={10} /> : <WifiOff size={10} />}
              {netStatus}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 mono text-[20px] tracking-[0.28em] text-sky-300 bg-[#08101f] border border-[#1e2b45] rounded-lg px-3 py-2 text-center">
              {room.code}
            </div>
            <button className="btn btn-sm" onClick={() => copy(room.code, 'Room code')} title="Copy room code">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <button className="btn btn-sm w-full mt-2" onClick={() => copy(invite, 'Invite link')}>
            <Copy size={12} /> Copy invite link
          </button>
          <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
            Share the code or link. Up to four people can join this mission and edit it together in real time.
          </p>
          {netError && <p className="text-[11px] text-amber-300 mt-2">{netError}</p>}
          {isHost && (
            <button
              className="btn btn-xs w-full mt-2"
              onClick={() => dispatch({ type: 'setStrictRoles', value: !room.strictRoles })}
              title="Strict roles means each design area can only be edited by its owner"
            >
              {room.strictRoles ? <Lock size={11} /> : <Unlock size={11} />}
              {room.strictRoles ? 'Strict role ownership' : 'Open editing (anyone)'}
            </button>
          )}
        </div>
      )}

      <div className="p-3 border-b border-[#1e2b45]">
        <div className="flex items-center gap-2 mb-2.5">
          <Users size={12} className="text-slate-500" />
          <span className="label">Crew · {room.players.filter((p) => p.connected).length}/4</span>
          {room.mode === 'team' && allReady(room) && (
            <span className="chip ml-auto" style={{ color: '#34d399', borderColor: '#34d39955' }}>
              <ShieldCheck size={10} /> all signed off
            </span>
          )}
        </div>
        <div className="space-y-1.5">
          {room.players.map((p) => {
            const meta = roleMeta(p.role);
            const isMe = p.id === playerId;
            return (
              <div
                key={p.id}
                className={clsx('panel-flat px-2.5 py-2', !p.connected && 'opacity-45')}
                style={isMe ? { borderColor: `${p.color}66` } : undefined}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-6 h-6 rounded-full flex-none grid place-items-center text-[10px] font-bold"
                    style={{ background: `${p.color}22`, color: p.color, border: `1px solid ${p.color}66` }}
                  >
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-[12.5px] font-semibold text-slate-200 truncate flex-1">
                    {p.name}
                    {isMe && <span className="text-slate-500 font-normal"> · you</span>}
                  </span>
                  {p.isHost && <Crown size={11} className="text-amber-400 flex-none" />}
                  {room.lockedIn.includes(p.role) && p.connected && (
                    <Check size={12} className="text-emerald-400 flex-none" />
                  )}
                </div>
                {isMe && room.mode === 'team' ? (
                  <select
                    className="mt-1.5 text-[11.5px] py-1"
                    value={p.role}
                    onChange={(e) => dispatch({ type: 'setRole', role: e.target.value as RoleId })}
                  >
                    {ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] mt-1" style={{ color: meta.color }}>
                    {meta.name}
                  </div>
                )}
                {isMe && <div className="text-[10.5px] text-slate-500 mt-1 leading-snug">{meta.owns}</div>}
              </div>
            );
          })}
          {room.mode === 'team' &&
            Array.from({ length: Math.max(0, 4 - room.players.length) }).map((_, i) => (
              <div key={i} className="panel-flat px-2.5 py-2 border-dashed opacity-45">
                <div className="text-[11.5px] text-slate-500">Open seat — share the code</div>
              </div>
            ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-3 pt-2.5 pb-1.5 label">Crew channel</div>
        <div ref={feedRef} className="scroll flex-1 min-h-0 px-3 space-y-2 pb-2">
          {room.chat.length === 0 && (
            <p className="text-[11.5px] text-slate-600 leading-relaxed">
              Coordinate here. Good teams talk about the trade-offs: “we need 40 more watts”, “drop the radar and buy a
              bigger dish”, “I can free 30 kg”.
            </p>
          )}
          {room.chat.map((m) => (
            <div key={m.id} className={clsx(m.kind === 'system' && 'opacity-70')}>
              {m.kind === 'system' ? (
                <div className="text-[10.5px] text-slate-500 italic leading-snug">— {m.text}</div>
              ) : (
                <div>
                  <div className="text-[10px] font-bold mb-0.5" style={{ color: m.color }}>
                    {m.name}
                  </div>
                  <div className="text-[12px] text-slate-300 leading-snug break-words">{m.text}</div>
                </div>
              )}
            </div>
          ))}
        </div>
        {room.mode === 'team' && (
          <div className="p-2.5 border-t border-[#1e2b45] flex gap-2">
            <input
              type="text"
              value={text}
              placeholder="Message the crew…"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              maxLength={400}
            />
            <button className="btn btn-primary btn-sm flex-none" onClick={send} disabled={!text.trim()}>
              <Send size={13} />
            </button>
          </div>
        )}
      </div>
      {onClose && (
        <button className="btn btn-ghost btn-sm m-2 xl:hidden" onClick={onClose}>
          Close
        </button>
      )}
    </div>
  );
}

export function CrewAvatars() {
  const room = useApp((s) => s.room);
  const setChatOpen = useApp((s) => s.setChatOpen);
  const chatOpen = useApp((s) => s.chatOpen);
  if (!room) return null;
  return (
    <button
      className="flex items-center -space-x-1.5 hover:opacity-90 transition-opacity"
      onClick={() => setChatOpen(!chatOpen)}
      title="Crew and chat"
    >
      {room.players.map((p) => (
        <span
          key={p.id}
          className={clsx('w-7 h-7 rounded-full grid place-items-center text-[10px] font-bold border-2 border-[#080c18]', !p.connected && 'opacity-40')}
          style={{ background: `${p.color}26`, color: p.color, boxShadow: `inset 0 0 0 1px ${p.color}88` }}
        >
          {p.name.slice(0, 2).toUpperCase()}
        </span>
      ))}
      {room.mode === 'team' && room.players.length < 4 && (
        <span className="w-7 h-7 rounded-full grid place-items-center text-[13px] text-slate-500 border-2 border-[#080c18] bg-[#111a2e]">
          +
        </span>
      )}
    </button>
  );
}
