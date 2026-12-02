import { motion } from 'framer-motion';
import type { Design } from '../core/types';
import { partById, instrumentById } from '../core/hardware';

/**
 * A schematic spacecraft that is drawn from the actual selected hardware:
 * array size, antenna type, boom, radar panel, telescope barrel, thruster.
 */
export function SpacecraftView({
  design,
  size = 260,
  animate = true,
}: {
  design: Design;
  size?: number;
  animate?: boolean;
}) {
  const structure = partById(design.bus.structure);
  const array = partById(design.bus.array);
  const comms = partById(design.bus.comms);
  const prop = partById(design.bus.propulsion);
  const thermal = partById(design.bus.thermal);
  const adcs = partById(design.bus.adcs);
  const insts = design.instruments.map(instrumentById).filter(Boolean);

  const busW = structure?.id === 'struct-cube' ? 34 : structure?.id === 'struct-large' ? 74 : 52;
  const busH = structure?.id === 'struct-cube' ? 40 : structure?.id === 'struct-large' ? 86 : 62;
  const cx = 130;
  const cy = 130;

  const isRtg = array?.sunIndependent;
  const wingLen = array?.id === 'array-body' ? 0 : array?.id === 'array-small' ? 40 : array?.id === 'array-large' ? 60 : array?.id === 'array-ultra' ? 78 : 0;
  const wingH = array?.id === 'array-ultra' ? 40 : array?.id === 'array-large' ? 30 : 22;
  const bodyPanels = array?.id === 'array-body';

  const hasRadar = insts.some((i) => i?.category === 'radar');
  const hasTelescope = insts.some((i) => i?.id === 'telescope');
  const hasBoom = insts.some((i) => i?.needsBoom);
  const hasCamera = insts.some((i) => i?.category === 'imaging');
  const hasDish = comms && ['com-s', 'com-x1', 'com-x3', 'com-ka'].includes(comms.id);
  const dishR = comms?.id === 'com-x3' ? 26 : comms?.id === 'com-ka' ? 22 : comms?.id === 'com-x1' ? 17 : 12;
  const isLaser = comms?.id === 'com-laser';
  const isWhip = comms?.id === 'com-uhf';

  const Wrap = animate ? motion.g : 'g';
  const wrapProps = animate
    ? { animate: { y: [0, -5, 0] }, transition: { duration: 7, repeat: Infinity, ease: 'easeInOut' as const } }
    : {};

  return (
    <svg width={size} height={size} viewBox="0 0 260 260" >
      <defs>
        <linearGradient id="sc-bus" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="45%" stopColor="#7c8ba1" />
          <stop offset="100%" stopColor="#3f4b5f" />
        </linearGradient>
        <linearGradient id="sc-array" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="50%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#0c2461" />
        </linearGradient>
        <linearGradient id="sc-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <radialGradient id="sc-dish" cx="38%" cy="32%">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="70%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </radialGradient>
        <filter id="sc-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <Wrap {...wrapProps}>
        {/* ---- solar arrays ---- */}
        {!isRtg && wingLen > 0 && (
          <g>
            <line x1={cx - busW / 2} y1={cy} x2={cx - busW / 2 - 10} y2={cy} stroke="#64748b" strokeWidth="3" />
            <line x1={cx + busW / 2} y1={cy} x2={cx + busW / 2 + 10} y2={cy} stroke="#64748b" strokeWidth="3" />
            {[-1, 1].map((dir) => {
              const x = dir === -1 ? cx - busW / 2 - 10 - wingLen : cx + busW / 2 + 10;
              return (
                <g key={dir}>
                  <rect x={x} y={cy - wingH / 2} width={wingLen} height={wingH} rx="2" fill="url(#sc-array)" stroke="#3b82f6" strokeWidth="0.8" />
                  {Array.from({ length: Math.max(2, Math.round(wingLen / 12)) }).map((_, i) => (
                    <line
                      key={i}
                      x1={x + ((i + 1) * wingLen) / (Math.max(2, Math.round(wingLen / 12)) + 1)}
                      y1={cy - wingH / 2}
                      x2={x + ((i + 1) * wingLen) / (Math.max(2, Math.round(wingLen / 12)) + 1)}
                      y2={cy + wingH / 2}
                      stroke="#60a5fa"
                      strokeWidth="0.5"
                      opacity="0.55"
                    />
                  ))}
                  <line x1={x} y1={cy} x2={x + wingLen} y2={cy} stroke="#60a5fa" strokeWidth="0.5" opacity="0.5" />
                </g>
              );
            })}
          </g>
        )}

        {/* ---- RTG ---- */}
        {isRtg && (
          <g>
            <line x1={cx + busW / 2} y1={cy + 10} x2={cx + busW / 2 + 26} y2={cy + 30} stroke="#64748b" strokeWidth="3" />
            <rect x={cx + busW / 2 + 22} y={cy + 22} width="16" height="34" rx="4" fill="#475569" stroke="#94a3b8" strokeWidth="0.8" />
            {[0, 1, 2, 3].map((i) => (
              <line key={i} x1={cx + busW / 2 + 20} y1={cy + 26 + i * 8} x2={cx + busW / 2 + 40} y2={cy + 26 + i * 8} stroke="#f87171" strokeWidth="1.6" opacity="0.8" />
            ))}
            <circle cx={cx + busW / 2 + 30} cy={cy + 39} r="16" fill="#f87171" opacity="0.1" />
          </g>
        )}

        {/* ---- magnetometer boom ---- */}
        {hasBoom && (
          <g>
            <line x1={cx} y1={cy - busH / 2} x2={cx - 44} y2={cy - busH / 2 - 40} stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="4 3" />
            <rect x={cx - 50} y={cy - busH / 2 - 46} width="9" height="9" rx="2" fill="#f472b6" opacity="0.9" />
          </g>
        )}

        {/* ---- telescope barrel ---- */}
        {hasTelescope && (
          <g>
            <rect x={cx - 16} y={cy - busH / 2 - 52} width="32" height="54" rx="4" fill="url(#sc-gold)" stroke="#fbbf24" strokeWidth="0.7" />
            <ellipse cx={cx} cy={cy - busH / 2 - 52} rx="16" ry="5" fill="#0b1220" stroke="#fbbf24" strokeWidth="0.8" />
            <ellipse cx={cx} cy={cy - busH / 2 - 52} rx="11" ry="3.2" fill="#38bdf8" opacity="0.35" />
            <rect x={cx - 22} y={cy - busH / 2 - 26} width="44" height="4" rx="2" fill="#94a3b8" opacity="0.7" />
          </g>
        )}

        {/* ---- main bus ---- */}
        <rect
          x={cx - busW / 2}
          y={cy - busH / 2}
          width={busW}
          height={busH}
          rx="5"
          fill={structure?.id === 'struct-comp' ? 'url(#sc-gold)' : 'url(#sc-bus)'}
          stroke="#e2e8f0"
          strokeWidth="0.9"
        />
        {/* panel lines */}
        {[0.33, 0.66].map((f) => (
          <line key={f} x1={cx - busW / 2 + 3} y1={cy - busH / 2 + busH * f} x2={cx + busW / 2 - 3} y2={cy - busH / 2 + busH * f} stroke="#0f172a" strokeWidth="0.6" opacity="0.45" />
        ))}
        {bodyPanels && (
          <>
            <rect x={cx - busW / 2 + 3} y={cy - busH / 2 + 4} width={busW - 6} height={busH * 0.28} fill="url(#sc-array)" opacity="0.9" rx="1.5" />
            <rect x={cx - busW / 2 + 3} y={cy + busH * 0.1} width={busW - 6} height={busH * 0.28} fill="url(#sc-array)" opacity="0.9" rx="1.5" />
          </>
        )}

        {/* status LED */}
        <circle cx={cx + busW / 2 - 7} cy={cy - busH / 2 + 7} r="2.4" fill="#34d399" filter="url(#sc-glow)">
          {animate && <animate attributeName="opacity" values="1;0.25;1" dur="2.2s" repeatCount="indefinite" />}
        </circle>

        {/* ---- camera ---- */}
        {hasCamera && (
          <g>
            <rect x={cx - 9} y={cy + busH / 2 - 2} width="18" height="16" rx="2.5" fill="#334155" stroke="#94a3b8" strokeWidth="0.7" />
            <circle cx={cx} cy={cy + busH / 2 + 13} r="5" fill="#0b1220" stroke="#38bdf8" strokeWidth="1" />
            <circle cx={cx} cy={cy + busH / 2 + 13} r="2.4" fill="#38bdf8" opacity="0.55" />
          </g>
        )}

        {/* ---- radar panel ---- */}
        {hasRadar && (
          <g>
            <rect x={cx - busW / 2 - 6} y={cy + busH / 2 + 6} width={busW + 12} height="20" rx="2" fill="#1e293b" stroke="#fb923c" strokeWidth="0.9" />
            {Array.from({ length: 7 }).map((_, i) => (
              <line key={i} x1={cx - busW / 2 - 2 + i * ((busW + 6) / 6)} y1={cy + busH / 2 + 8} x2={cx - busW / 2 - 2 + i * ((busW + 6) / 6)} y2={cy + busH / 2 + 24} stroke="#fb923c" strokeWidth="0.6" opacity="0.6" />
            ))}
          </g>
        )}

        {/* ---- antenna ---- */}
        {hasDish && (
          <g>
            <line x1={cx + busW / 2 - 4} y1={cy - busH / 2 + 6} x2={cx + busW / 2 + 16} y2={cy - busH / 2 - 14} stroke="#94a3b8" strokeWidth="2.2" />
            <ellipse cx={cx + busW / 2 + 20} cy={cy - busH / 2 - 18} rx={dishR} ry={dishR * 0.78} fill="url(#sc-dish)" stroke="#e2e8f0" strokeWidth="0.8" transform={`rotate(-24 ${cx + busW / 2 + 20} ${cy - busH / 2 - 18})`} />
            <line x1={cx + busW / 2 + 20} y1={cy - busH / 2 - 18} x2={cx + busW / 2 + 26} y2={cy - busH / 2 - 30} stroke="#cbd5e1" strokeWidth="1.2" />
            <circle cx={cx + busW / 2 + 27} cy={cy - busH / 2 - 31} r="2" fill="#fbbf24" />
          </g>
        )}
        {isLaser && (
          <g>
            <rect x={cx + busW / 2 - 2} y={cy - busH / 2 - 16} width="14" height="22" rx="3" fill="#334155" stroke="#a78bfa" strokeWidth="0.9" />
            <circle cx={cx + busW / 2 + 5} cy={cy - busH / 2 - 16} r="4.6" fill="#0b1220" stroke="#a78bfa" strokeWidth="1" />
            <line x1={cx + busW / 2 + 5} y1={cy - busH / 2 - 20} x2={cx + busW / 2 + 5} y2={cy - busH / 2 - 62} stroke="#a78bfa" strokeWidth="1.6" opacity="0.75">
              {animate && <animate attributeName="opacity" values="0.2;0.9;0.2" dur="1.8s" repeatCount="indefinite" />}
            </line>
          </g>
        )}
        {isWhip && (
          <g>
            <line x1={cx + busW / 2 - 6} y1={cy - busH / 2} x2={cx + busW / 2 + 18} y2={cy - busH / 2 - 40} stroke="#cbd5e1" strokeWidth="1.4" />
            <circle cx={cx + busW / 2 + 18} cy={cy - busH / 2 - 40} r="2" fill="#38bdf8" />
          </g>
        )}

        {/* ---- star tracker ---- */}
        {adcs && ['adcs-star', 'adcs-cmg'].includes(adcs.id) && (
          <rect x={cx - busW / 2 - 8} y={cy - busH / 2 + 8} width="9" height="12" rx="2" fill="#1e293b" stroke="#7dd3fc" strokeWidth="0.8" transform={`rotate(-18 ${cx - busW / 2 - 4} ${cy - busH / 2 + 14})`} />
        )}

        {/* ---- radiator ---- */}
        {thermal && thermal.id !== 'therm-passive' && (
          <g opacity="0.85">
            <rect x={cx - busW / 2 - 4} y={cy - 12} width="4" height="26" rx="1.5" fill="#e2e8f0" opacity="0.55" />
            {thermal.id === 'therm-cryo' && <circle cx={cx - busW / 2 - 8} cy={cy + 2} r="6" fill="#22d3ee" opacity="0.28" />}
          </g>
        )}

        {/* ---- thruster ---- */}
        {prop && (prop.deltaV ?? 0) > 0 && (
          <g>
            <path
              d={`M${cx - 7},${cy + busH / 2} L${cx + 7},${cy + busH / 2} L${cx + 11},${cy + busH / 2 + 13} L${cx - 11},${cy + busH / 2 + 13} Z`}
              fill="#475569"
              stroke="#94a3b8"
              strokeWidth="0.7"
            />
            {prop.id === 'prop-ion' && (
              <ellipse cx={cx} cy={cy + busH / 2 + 18} rx="6" ry="9" fill="#38bdf8" opacity="0.35">
                {animate && <animate attributeName="opacity" values="0.15;0.5;0.15" dur="1.4s" repeatCount="indefinite" />}
              </ellipse>
            )}
          </g>
        )}
      </Wrap>
    </svg>
  );
}
