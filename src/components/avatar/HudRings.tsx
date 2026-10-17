import React, { useMemo, useRef } from 'react';
import { useAnimationFrame } from 'framer-motion';
import { OrbState } from '../../types';

interface HudRingsProps {
  state: OrbState;
  micVolume: number;
  compact?: boolean;
  isReducedMotion?: boolean;
}

const WAVE_BAR_COUNT = 64;

export const HudRings: React.FC<HudRingsProps> = ({
  state,
  micVolume,
  compact = false,
  isReducedMotion = false,
}) => {
  const waveformGroupRef = useRef<SVGGElement>(null);
  const smoothVolRef = useRef(0);

  // 64-bar pre-computations with natural variation
  const waveBars = useMemo(() => {
    return Array.from({ length: WAVE_BAR_COUNT }, (_, i) => {
      const angle = (i * 360) / WAVE_BAR_COUNT;
      const factor = 0.65 + 0.7 * Math.abs(Math.sin(i * 1.8) * Math.cos(i * 0.9));
      return { index: i, angle, factor };
    });
  }, []);

  // Update volume smoothly on animation frame for waveform bars
  useAnimationFrame((time) => {
    const group = waveformGroupRef.current;
    if (!group) return;

    if (isReducedMotion) {
      group.style.setProperty('--vol', '0');
      return;
    }

    if (state === 'listening') {
      smoothVolRef.current += (micVolume - smoothVolRef.current) * 0.18;
      group.style.setProperty('--vol', smoothVolRef.current.toFixed(3));
    } else if (state === 'speaking') {
      const speechEnv =
        0.2 +
        0.35 * Math.abs(Math.sin(time * 0.007)) +
        0.25 * Math.abs(Math.sin(time * 0.014 + 1.5));
      group.style.setProperty('--vol', speechEnv.toFixed(3));
    } else {
      group.style.setProperty('--vol', '0');
    }
  });

  const isDone = state === 'done';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isWorking = state === 'working';
  const isSpeaking = state === 'speaking';

  // Ring colors
  const primaryRingColor = isDone
    ? '#3FB68B'
    : isListening
    ? '#FFD269'
    : isThinking
    ? '#4DE3FF'
    : isSpeaking
    ? '#6EE7B7'
    : '#C8A24A';

  const secondaryRingColor = isThinking
    ? '#8B7CFF'
    : isWorking
    ? '#4DE3FF'
    : isDone
    ? '#DFBE6E'
    : '#7FB5FF';

  if (compact) {
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke={primaryRingColor}
            strokeWidth="1.2"
            strokeDasharray="4 8"
            className={isReducedMotion ? '' : 'animate-orb-orbit'}
            style={{ transformOrigin: '50px 50px' }}
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
      {/* 1. Animated Conic Rim Light Glow (Modern AI Border Shimmer) */}
      <div
        className="absolute inset-[3%] rounded-full opacity-65 mix-blend-screen pointer-events-none"
        style={{
          background: isDone
            ? 'conic-gradient(from 0deg, #3FB68B, #DFBE6E, #4DE3FF, #3FB68B)'
            : isListening
            ? 'conic-gradient(from 0deg, #FFD269, #4DE3FF, #E0A93B, #FFD269)'
            : isThinking
            ? 'conic-gradient(from 0deg, #4DE3FF, #8B7CFF, #7FB5FF, #4DE3FF)'
            : 'conic-gradient(from 0deg, #DFBE6E, #4DE3FF, #8B7CFF, #DFBE6E)',
          padding: '1px',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          animation: isReducedMotion ? 'none' : 'spin 14s linear infinite',
        }}
      />

      {/* 2. SVG Concentric HUD Rings & Satellites */}
      <svg
        viewBox="0 0 300 300"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hudArcCyanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4DE3FF" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#8B7CFF" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#4DE3FF" stopOpacity="0.1" />
          </linearGradient>

          <linearGradient id="hudArcGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DFBE6E" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#C8A24A" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#C8A24A" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* Ring 1: Inner Segmented Track with Ticks (r = 108) */}
        <circle
          cx="150"
          cy="150"
          r="108"
          fill="none"
          stroke={secondaryRingColor}
          strokeWidth="1"
          strokeDasharray="3 7"
          opacity={isThinking ? '0.75' : '0.45'}
          className={isReducedMotion ? '' : 'animate-orb-orbit-reverse'}
          style={{ transformOrigin: '150px 150px', animationDuration: '18s' }}
        />

        {/* Ring 2: Middle HUD Fine Line with Coordinate Marks (r = 124) */}
        <circle
          cx="150"
          cy="150"
          r="124"
          fill="none"
          stroke={primaryRingColor}
          strokeWidth="1"
          strokeDasharray="18 42"
          opacity={isDone ? '0.85' : '0.55'}
          className={isReducedMotion ? '' : 'animate-orb-orbit'}
          style={{ transformOrigin: '150px 150px', animationDuration: '24s' }}
        />

        {/* Dynamic Sweeping Arc in Thinking / Working (r = 124) */}
        {(isThinking || isWorking) && (
          <circle
            cx="150"
            cy="150"
            r="124"
            fill="none"
            stroke="url(#hudArcCyanGrad)"
            strokeWidth="2.2"
            strokeDasharray="60 188"
            strokeLinecap="round"
            className={isReducedMotion ? '' : 'animate-arc-orbit-smooth'}
            style={{ transformOrigin: '150px 150px', animationDuration: isThinking ? '2.5s' : '4s' }}
          />
        )}

        {/* Done State Harmonic Ring */}
        {isDone && (
          <circle
            cx="150"
            cy="150"
            r="124"
            fill="none"
            stroke="#3FB68B"
            strokeWidth="2"
            strokeDasharray="40 80"
            strokeLinecap="round"
            opacity="0.8"
            className={isReducedMotion ? '' : 'animate-orb-orbit'}
            style={{ transformOrigin: '150px 150px', animationDuration: '10s' }}
          />
        )}

        {/* Ring 3: Outer Audio Waveform in Listening State (64 Bars, r = 136) */}
        <g
          ref={waveformGroupRef}
          style={{ '--vol': '0' } as React.CSSProperties}
          opacity={isListening ? 0.95 : isSpeaking ? 0.85 : 0.28}
        >
          {waveBars.map(({ index, angle, factor }) => {
            const yStart = 150 - 134;
            const yEnd = 150 - 134 - (isListening ? 4 : 2.5);

            return (
              <g
                key={index}
                style={{
                  transform: `rotate(${angle}deg)`,
                  transformOrigin: '150px 150px',
                }}
              >
                <line
                  x1="150"
                  y1={yStart}
                  x2="150"
                  y2={yEnd}
                  stroke={isListening ? '#FFD269' : isSpeaking ? '#6EE7B7' : '#7FB5FF'}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  style={{
                    transform: `scaleY(calc(1 + var(--vol, 0) * ${factor * 3.8}))`,
                    transformOrigin: `150px ${yStart}px`,
                    transition: 'transform 50ms linear',
                  }}
                />
              </g>
            );
          })}
        </g>

        {/* 3. Orbiting Satellites with Trails (Layer 5) */}
        {!isReducedMotion && (
          <g>
            {/* Satellite 1: Gold Node on 25deg Orbit */}
            <g
              className="animate-orb-orbit"
              style={{ transformOrigin: '150px 150px', animationDuration: '8s' }}
            >
              {/* Trail Arc */}
              <path
                d="M 150 14 A 136 136 0 0 1 185 22"
                fill="none"
                stroke="#DFBE6E"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.6"
              />
              <circle
                cx="150"
                cy="14"
                r="3"
                fill="#FFF5D6"
                stroke="#C8A24A"
                strokeWidth="1"
                style={{ filter: 'drop-shadow(0 0 6px #C8A24A)' }}
              />
            </g>

            {/* Satellite 2: Cyan Node on -35deg Orbit */}
            <g
              className="animate-orb-orbit-reverse"
              style={{ transformOrigin: '150px 150px', animationDuration: '11s' }}
            >
              <path
                d="M 150 286 A 136 136 0 0 1 115 278"
                fill="none"
                stroke="#4DE3FF"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.5"
              />
              <circle
                cx="150"
                cy="286"
                r="2.5"
                fill="#FFFFFF"
                stroke="#4DE3FF"
                strokeWidth="1"
                style={{ filter: 'drop-shadow(0 0 6px #4DE3FF)' }}
              />
            </g>

            {/* Satellite 3: Violet Node on Faster Inclined Orbit */}
            <g
              className="animate-orb-orbit"
              style={{ transformOrigin: '150px 150px', animationDuration: '6s' }}
            >
              <circle
                cx="276"
                cy="150"
                r="2.2"
                fill="#8B7CFF"
                stroke="#FFFFFF"
                strokeWidth="0.8"
                style={{ filter: 'drop-shadow(0 0 5px #8B7CFF)' }}
              />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
};
