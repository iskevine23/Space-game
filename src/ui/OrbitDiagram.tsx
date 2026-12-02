import { useEffect, useRef, useState } from 'react';
import type { Orbit } from '../core/types';
import { CATEGORY_META } from '../core/hardware';

const BODY: Record<string, { name: string; c1: string; c2: string; c3: string; ring?: boolean }> = {
  leo: { name: 'EARTH', c1: '#1d4ed8', c2: '#0ea5e9', c3: '#0b2a5b' },
  meo: { name: 'EARTH', c1: '#1d4ed8', c2: '#0ea5e9', c3: '#0b2a5b' },
  geo: { name: 'EARTH', c1: '#1d4ed8', c2: '#0ea5e9', c3: '#0b2a5b' },
  heo: { name: 'EARTH', c1: '#1d4ed8', c2: '#0ea5e9', c3: '#0b2a5b' },
  lunar: { name: 'MOON', c1: '#94a3b8', c2: '#e2e8f0', c3: '#3f4756' },
  deep: { name: 'EARTH', c1: '#1d4ed8', c2: '#0ea5e9', c3: '#0b2a5b' },
  mars: { name: 'MARS', c1: '#b45309', c2: '#f97316', c3: '#5b2408' },
};

/** Maps real altitude to a drawable radius so every orbit fits the same frame. */
function orbitRadius(o: Orbit, base: number) {
  if (o.klass === 'heo') return base * 2.5;
  const a = Math.max(o.altitudeKm, 100);
  const t = Math.log10(a / 100) / Math.log10(1500000 / 100); // 100 km .. L2
  return base * (1.35 + Math.min(1, t) * 1.75);
}

export function OrbitDiagram({
  orbit,
  size = 300,
  live = false,
  month = 0,
  health = 100,
  showLink = true,
  compact = false,
}: {
  orbit: Orbit | null;
  size?: number;
  live?: boolean;
  month?: number;
  health?: number;
  showLink?: boolean;
  compact?: boolean;
}) {
  const [angle, setAngle] = useState(-Math.PI / 3);
  const raf = useRef<number>(0);
  const last = useRef<number>(0);

  useEffect(() => {
    const speed = live ? 0.00042 : 0.00016;
    const tick = (t: number) => {
      if (!last.current) last.current = t;
      const dt = Math.min(64, t - last.current);
      last.current = t;
      setAngle((a) => a + dt * speed);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [live]);

  const w = size;
  const h = size;
  const cx = w / 2;
  const cy = h / 2;
  const bodyR = compact ? size * 0.13 : size * 0.15;

  if (!orbit) {
    return (
      <div className="flex flex-col items-center justify-center text-center" style={{ width: w, height: h }}>
        <svg width={w} height={h} className="opacity-40">
          <circle cx={cx} cy={cy} r={bodyR} fill="#132038" stroke="#24344f" strokeDasharray="3 4" />
          <ellipse cx={cx} cy={cy} rx={bodyR * 2.4} ry={bodyR * 1.5} fill="none" stroke="#24344f" strokeDasharray="4 6" />
        </svg>
        <div className="text-[11px] text-slate-600 -mt-8">No orbit selected</div>
      </div>
    );
  }

  const body = BODY[orbit.klass] ?? BODY.leo;
  const r = orbitRadius(orbit, bodyR);
  const ry = orbit.klass === 'heo' ? r * 0.42 : r * 0.78;
  const rx = r;
  const tilt = orbit.id === 'sso-600' || orbit.id === 'polar-850' || orbit.id === 'lunar' ? -0.42 : -0.18;
  const offset = orbit.klass === 'heo' ? -rx * 0.45 : 0;

  const px = cx + offset + Math.cos(angle) * rx * Math.cos(tilt) - Math.sin(angle) * ry * Math.sin(tilt);
  const py = cy + Math.cos(angle) * rx * Math.sin(tilt) + Math.sin(angle) * ry * Math.cos(tilt);

  // Eclipse: spacecraft is behind the body relative to the Sun (Sun at left).
  const inShadow = Math.cos(angle) > 0.25 && Math.abs(Math.sin(angle)) < 0.34 && orbit.eclipseHours > 0;
  const gsAngle = angle * 0.32;
  const gsX = cx + Math.cos(gsAngle) * bodyR * 0.94;
  const gsY = cy + Math.sin(gsAngle) * bodyR * 0.94;
  const visible = Math.cos(angle) < 0.55 || orbit.klass === 'geo';
  const craftColor = health < 35 ? '#f87171' : health < 70 ? '#fbbf24' : '#7dd3fc';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <defs>
        <radialGradient id={`body-${orbit.id}`} cx="32%" cy="30%">
          <stop offset="0%" stopColor={body.c2} />
          <stop offset="58%" stopColor={body.c1} />
          <stop offset="100%" stopColor={body.c3} />
        </radialGradient>
        <radialGradient id={`halo-${orbit.id}`} cx="50%" cy="50%">
          <stop offset="55%" stopColor={body.c2} stopOpacity="0.28" />
          <stop offset="100%" stopColor={body.c2} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`sun-${orbit.id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`shadow-${orbit.id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#020409" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#020409" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* sunlight direction */}
      <rect x={0} y={cy - bodyR * 2.6} width={cx} height={bodyR * 5.2} fill={`url(#sun-${orbit.id})`} />
      {!compact && (
        <text x={6} y={cy - bodyR * 2.75} fontSize="8" fill="#fbbf24" opacity="0.75" letterSpacing="1.4">
          ☀ SUNLIGHT
        </text>
      )}

      {/* eclipse cone */}
      {orbit.eclipseHours > 0 && (
        <path
          d={`M${cx},${cy - bodyR * 0.92} L${w},${cy - bodyR * 1.5} L${w},${cy + bodyR * 1.5} L${cx},${cy + bodyR * 0.92} Z`}
          fill={`url(#shadow-${orbit.id})`}
        />
      )}

      {/* orbit path */}
      <g transform={`rotate(${(tilt * 180) / Math.PI} ${cx} ${cy})`}>
        <ellipse cx={cx + offset} cy={cy} rx={rx} ry={ry} fill="none" stroke="#2a3d5e" strokeWidth="1.2" strokeDasharray="3 5" />
        <ellipse cx={cx + offset} cy={cy} rx={rx} ry={ry} fill="none" stroke={craftColor} strokeWidth="0.6" opacity="0.28" />
      </g>

      {/* body */}
      <circle cx={cx} cy={cy} r={bodyR * 1.9} fill={`url(#halo-${orbit.id})`} />
      <circle cx={cx} cy={cy} r={bodyR} fill={`url(#body-${orbit.id})`} />
      <ellipse cx={cx - bodyR * 0.25} cy={cy - bodyR * 0.3} rx={bodyR * 0.42} ry={bodyR * 0.22} fill="#ffffff" opacity="0.13" />
      <path
        d={`M${cx},${cy - bodyR} A${bodyR},${bodyR} 0 0,1 ${cx},${cy + bodyR} A${bodyR * 0.4},${bodyR} 0 0,0 ${cx},${cy - bodyR}`}
        fill="#020409"
        opacity="0.45"
      />
      {/* ground station */}
      {showLink && (
        <g>
          <circle cx={gsX} cy={gsY} r="2.6" fill="#34d399" />
          <circle cx={gsX} cy={gsY} r="5" fill="none" stroke="#34d399" strokeWidth="0.8" opacity="0.5" />
        </g>
      )}
      {!compact && (
        <text x={cx} y={cy + bodyR + 13} fontSize="8" fill="#64748b" textAnchor="middle" letterSpacing="1.6">
          {body.name}
        </text>
      )}

      {/* downlink */}
      {showLink && visible && (
        <line
          x1={gsX}
          y1={gsY}
          x2={px}
          y2={py}
          stroke="#34d399"
          strokeWidth="0.9"
          strokeDasharray="2 4"
          opacity="0.65"
        >
          <animate attributeName="stroke-dashoffset" from="0" to="-12" dur="0.7s" repeatCount="indefinite" />
        </line>
      )}

      {/* coverage footprint */}
      {orbit.klass !== 'deep' && (
        <path
          d={`M${px},${py} L${cx + (px - cx) * 0.32 - (py - cy) * 0.16},${cy + (py - cy) * 0.32 + (px - cx) * 0.16} L${cx + (px - cx) * 0.32 + (py - cy) * 0.16},${cy + (py - cy) * 0.32 - (px - cx) * 0.16} Z`}
          fill={craftColor}
          opacity="0.1"
        />
      )}

      {/* spacecraft */}
      <g>
        <circle cx={px} cy={py} r="9" fill={craftColor} opacity="0.16" />
        <circle cx={px} cy={py} r="4.2" fill={inShadow ? '#475569' : craftColor} />
        <rect x={px - 8.5} y={py - 1.1} width="4.6" height="2.2" rx="0.6" fill={inShadow ? '#334155' : '#38bdf8'} opacity="0.9" />
        <rect x={px + 3.9} y={py - 1.1} width="4.6" height="2.2" rx="0.6" fill={inShadow ? '#334155' : '#38bdf8'} opacity="0.9" />
        {inShadow && (
          <text x={px} y={py - 12} fontSize="7" fill="#94a3b8" textAnchor="middle">
            ECLIPSE
          </text>
        )}
      </g>

      {!compact && (
        <>
          <text x={6} y={h - 20} fontSize="9" fill="#7f93b3" className="mono">
            {orbit.short}
          </text>
          <text x={6} y={h - 8} fontSize="8" fill="#4d5f7d" className="mono">
            {orbit.altitudeKm >= 1e6
              ? `${(orbit.altitudeKm / 1e6).toFixed(1)} M km`
              : `${orbit.altitudeKm.toLocaleString()} km`}{' '}
            · {(orbit.coverage * 100).toFixed(0)}% coverage
          </text>
          {live && (
            <text x={w - 6} y={h - 8} fontSize="8" fill="#4d5f7d" textAnchor="end" className="mono">
              MET {month} mo
            </text>
          )}
        </>
      )}
    </svg>
  );
}

export function OrbitLegend({ orbit }: { orbit: Orbit }) {
  const entries = Object.entries(orbit.fit).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.slice(0, 5).map(([cat, val]) => {
        const meta = CATEGORY_META[cat];
        const v = val ?? 0;
        return (
          <span
            key={cat}
            className="chip"
            style={{
              color: v >= 1 ? meta.color : '#7f93b3',
              borderColor: v >= 1 ? `${meta.color}55` : '#1e2b45',
              background: v >= 1 ? `${meta.color}12` : undefined,
            }}
            title={`${meta.label}: ×${v.toFixed(2)} science efficiency in this orbit`}
          >
            {meta.label} ×{v.toFixed(2)}
          </span>
        );
      })}
    </div>
  );
}
