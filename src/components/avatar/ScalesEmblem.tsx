import React from 'react';
import { motion, TargetAndTransition } from 'framer-motion';
import { OrbState } from '../../types';

interface ScalesEmblemProps {
  state: OrbState;
  compact?: boolean;
  isReducedMotion?: boolean;
}

export const ScalesEmblem: React.FC<ScalesEmblemProps> = ({
  state,
  compact = false,
  isReducedMotion = false,
}) => {
  // Stroke & accent colors based on state
  const isDone = state === 'done';
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';

  const strokeColor = isDone
    ? '#3FB68B'
    : isListening
    ? '#DFBE6E'
    : isSpeaking
    ? '#DFBE6E'
    : '#C8A24A';

  const glowColor = isDone
    ? 'rgba(63, 182, 139, 0.45)'
    : isListening
    ? 'rgba(224, 169, 59, 0.35)'
    : 'rgba(200, 162, 74, 0.25)';

  const strokeW = compact ? 1.8 : 1.35;

  // Beam rotation variant per state with exact TargetAndTransition typing
  const getBeamAnimation = (): TargetAndTransition => {
    if (isReducedMotion) return { rotate: 0, y: 0 };
    switch (state) {
      case 'idle':
        return {
          rotate: [-2, 2, -2],
          y: 0,
          transition: { duration: 6, ease: 'easeInOut', repeat: Infinity },
        };
      case 'thinking':
        return {
          rotate: [-4, 4, -4],
          y: 0,
          transition: { duration: 2.8, ease: 'easeInOut', repeat: Infinity },
        };
      case 'speaking':
        return {
          rotate: [-1, 1, -1],
          y: [-1, 1, -1],
          transition: { duration: 1.6, ease: 'easeInOut', repeat: Infinity },
        };
      case 'listening':
      case 'working':
      case 'done':
      default:
        return {
          rotate: 0,
          y: 0,
          transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
        };
    }
  };

  const getCounterAnimation = (): TargetAndTransition => {
    if (isReducedMotion) return { rotate: 0 };
    switch (state) {
      case 'idle':
        return {
          rotate: [2, -2, 2],
          transition: { duration: 6, ease: 'easeInOut', repeat: Infinity },
        };
      case 'thinking':
        return {
          rotate: [4, -4, 4],
          transition: { duration: 2.8, ease: 'easeInOut', repeat: Infinity },
        };
      case 'speaking':
        return {
          rotate: [1, -1, 1],
          transition: { duration: 1.6, ease: 'easeInOut', repeat: Infinity },
        };
      default:
        return {
          rotate: 0,
          transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
        };
    }
  };

  return (
    <div
      className={`relative flex items-center justify-center pointer-events-none transition-transform duration-500 ${
        compact ? 'w-8 h-8' : 'w-20 h-20 sm:w-24 sm:h-24'
      }`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full overflow-visible drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
      >
        <defs>
          <linearGradient id="scalesGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDone ? '#6EE7B7' : '#DFBE6E'} />
            <stop offset="50%" stopColor={isDone ? '#3FB68B' : '#C8A24A'} />
            <stop offset="100%" stopColor={isDone ? '#2A7C5E' : '#9E7B2F'} />
          </linearGradient>
        </defs>

        {/* 1. Static Central Column & Pedestal */}
        <g stroke="url(#scalesGoldGrad)" strokeWidth={strokeW} strokeLinecap="round">
          {/* Top finial / crest */}
          <path
            d="M 50 18 L 52 22 L 50 24 L 48 22 Z"
            fill={strokeColor}
            opacity={0.9}
          />
          {/* Central vertical pillar */}
          <line x1="50" y1="24" x2="50" y2="76" />
          {/* Pillar accent rings */}
          <line x1="47.5" y1="46" x2="52.5" y2="46" strokeWidth={strokeW * 0.9} />
          <line x1="48" y1="62" x2="52" y2="62" strokeWidth={strokeW * 0.9} />
          {/* Stepped base pedestal */}
          <line x1="42" y1="76" x2="58" y2="76" strokeWidth={strokeW * 1.2} />
          <line x1="36" y1="80" x2="64" y2="80" strokeWidth={strokeW * 1.4} />
        </g>

        {/* Central Pivot Jewel (Fulcrum) */}
        <circle
          cx="50"
          cy="30"
          r={compact ? 2.8 : 3.2}
          fill={isDone ? '#3FB68B' : isListening ? '#E0A93B' : '#DFBE6E'}
          stroke="#0A1020"
          strokeWidth="1"
          style={{ filter: `drop-shadow(0 0 4px ${glowColor})` }}
        />

        {/* 2. Dynamic Swaying Balance Beam & Suspended Pans */}
        <motion.g
          style={{ transformOrigin: '50px 30px' }}
          animate={getBeamAnimation()}
        >
          {/* The Horizontal Beam */}
          <line
            x1="22"
            y1="30"
            x2="78"
            y2="30"
            stroke="url(#scalesGoldGrad)"
            strokeWidth={strokeW * 1.1}
            strokeLinecap="round"
          />

          {/* Left Hook Point */}
          <circle cx="22" cy="30" r="1.5" fill={strokeColor} />

          {/* Right Hook Point */}
          <circle cx="78" cy="30" r="1.5" fill={strokeColor} />

          {/* Left Pan Assembly (Suspension Cords + Dish) */}
          <motion.g
            style={{ transformOrigin: '22px 30px' }}
            animate={getCounterAnimation()}
          >
            {/* Cords */}
            <g stroke={strokeColor} strokeWidth={strokeW * 0.75} opacity={0.85}>
              <line x1="22" y1="30" x2="13" y2="52" />
              <line x1="22" y1="30" x2="31" y2="52" />
            </g>
            {/* Pan Bowl */}
            <path
              d="M 11 52 Q 22 61 33 52 Z"
              fill={strokeColor}
              fillOpacity={0.25}
              stroke="url(#scalesGoldGrad)"
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
            {/* Rim highlight */}
            <line
              x1="11"
              y1="52"
              x2="33"
              y2="52"
              stroke="#DFBE6E"
              strokeWidth={strokeW * 0.8}
              strokeLinecap="round"
            />
          </motion.g>

          {/* Right Pan Assembly (Suspension Cords + Dish) */}
          <motion.g
            style={{ transformOrigin: '78px 30px' }}
            animate={getCounterAnimation()}
          >
            {/* Cords */}
            <g stroke={strokeColor} strokeWidth={strokeW * 0.75} opacity={0.85}>
              <line x1="78" y1="30" x2="69" y2="52" />
              <line x1="78" y1="30" x2="87" y2="52" />
            </g>
            {/* Pan Bowl */}
            <path
              d="M 67 52 Q 78 61 89 52 Z"
              fill={strokeColor}
              fillOpacity={0.25}
              stroke="url(#scalesGoldGrad)"
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
            {/* Rim highlight */}
            <line
              x1="67"
              y1="52"
              x2="89"
              y2="52"
              stroke="#DFBE6E"
              strokeWidth={strokeW * 0.8}
              strokeLinecap="round"
            />
          </motion.g>
        </motion.g>

        {/* 3. Subtle Status Embellishment when Done or Thinking */}
        {isDone && (
          <motion.g
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Soft completed check halo behind fulcrum */}
            <circle
              cx="50"
              cy="50"
              r="22"
              fill="none"
              stroke="#3FB68B"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity={0.65}
            />
          </motion.g>
        )}
      </svg>
    </div>
  );
};
