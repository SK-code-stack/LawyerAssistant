import React, { useEffect, useMemo, useRef } from 'react';
import { useMotionValue, useSpring, useAnimationFrame } from 'framer-motion';
import { OrbState } from '../../types';

interface WaveformRingProps {
  state: OrbState;
  micVolume: number;
  compact?: boolean;
  isReducedMotion?: boolean;
}

const BAR_COUNT = 48;

export const WaveformRing: React.FC<WaveformRingProps> = ({
  state,
  micVolume,
  compact = false,
  isReducedMotion = false,
}) => {
  const containerRef = useRef<SVGSVGElement>(null);
  const barsGroupRef = useRef<SVGGElement>(null);

  // Framer-motion spring for silky-smooth volume tracking without jank
  const rawVolume = useMotionValue(0);
  const smoothVolume = useSpring(rawVolume, {
    stiffness: 280,
    damping: 22,
    mass: 0.4,
  });

  // Feed incoming micVolume into motion value
  useEffect(() => {
    if (state === 'listening') {
      rawVolume.set(micVolume);
    } else {
      rawVolume.set(0);
    }
  }, [micVolume, state, rawVolume]);

  // Pre-calculate 48 bar angles and natural variation factors
  const bars = useMemo(() => {
    return Array.from({ length: BAR_COUNT }, (_, i) => {
      const angle = (i * 360) / BAR_COUNT;
      // Per-bar natural variation factor (0.65 to 1.35)
      const factor = 0.7 + 0.65 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.8));
      return { index: i, angle, factor };
    });
  }, []);

  // 60fps compositor driver for volume and fake speech envelope
  useAnimationFrame((time) => {
    const group = barsGroupRef.current;
    if (!group) return;

    if (isReducedMotion) {
      group.style.setProperty('--vol', '0');
      return;
    }

    if (state === 'listening') {
      const currentVol = smoothVolume.get();
      group.style.setProperty('--vol', currentVol.toFixed(3));
    } else if (state === 'speaking') {
      // Natural multi-frequency vocal cadence simulation (0.15 to 0.85)
      const speechEnvelope =
        0.2 +
        0.35 * Math.abs(Math.sin(time * 0.007)) +
        0.25 * Math.abs(Math.sin(time * 0.013 + 1.2)) +
        0.15 * Math.abs(Math.cos(time * 0.021));
      group.style.setProperty('--vol', speechEnvelope.toFixed(3));
    } else {
      group.style.setProperty('--vol', '0');
    }
  });

  // Colors per state
  const isDone = state === 'done';
  const isSpeaking = state === 'speaking';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isWorking = state === 'working';

  const barBaseColor = isDone
    ? '#3FB68B'
    : isSpeaking
    ? '#6EE7B7'
    : isListening
    ? '#DFBE6E'
    : '#C8A24A';

  const baseOpacity = isDone ? 0.75 : isListening ? 0.95 : isSpeaking ? 0.88 : 0.32;

  // Orbit radius relative to 240x240 coordinate space
  const baseRadius = compact ? 78 : 86;
  const baseLen = compact ? 2.5 : 3.5;

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      <svg
        ref={containerRef}
        viewBox="0 0 240 240"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="orbitArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DFBE6E" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#5FD0C4" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#C8A24A" stopOpacity="0.1" />
          </linearGradient>

          <linearGradient id="emeraldArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3FB68B" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#3FB68B" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* 1. Thinking / Working Orbital Arc Ring */}
        {(isThinking || isWorking) && (
          <circle
            cx="120"
            cy="120"
            r={baseRadius + 6}
            fill="none"
            stroke="url(#orbitArcGrad)"
            strokeWidth={isThinking ? 2.2 : 1.6}
            strokeDasharray={isThinking ? '55 130' : '40 150'}
            strokeLinecap="round"
            className={
              isReducedMotion
                ? ''
                : isThinking
                ? 'animate-arc-orbit-smooth'
                : 'animate-orb-orbit'
            }
            style={{ transformOrigin: '120px 120px' }}
          />
        )}

        {/* 2. Done State Completed Ring */}
        {isDone && (
          <circle
            cx="120"
            cy="120"
            r={baseRadius + 5}
            fill="none"
            stroke="#3FB68B"
            strokeWidth="1.5"
            strokeDasharray="4 8"
            opacity="0.65"
            className={isReducedMotion ? '' : 'animate-orb-orbit'}
            style={{ transformOrigin: '120px 120px' }}
          />
        )}

        {/* 3. Radial Audio Waveform Bars */}
        <g
          ref={barsGroupRef}
          style={{ '--vol': '0' } as React.CSSProperties}
          opacity={baseOpacity}
        >
          {bars.map(({ index, angle, factor }) => {
            const yStart = 120 - baseRadius;
            const yEnd = 120 - baseRadius - baseLen;
            const multiplier = compact ? 2.2 : 3.8;

            return (
              <g
                key={index}
                style={{
                  transform: `rotate(${angle}deg)`,
                  transformOrigin: '120px 120px',
                }}
              >
                <line
                  x1="120"
                  y1={yStart}
                  x2="120"
                  y2={yEnd}
                  stroke={barBaseColor}
                  strokeWidth={compact ? 1.4 : 1.8}
                  strokeLinecap="round"
                  style={{
                    transform: `scaleY(calc(1 + var(--vol, 0) * ${factor * multiplier}))`,
                    transformOrigin: `120px ${yStart}px`,
                    transition: 'transform 60ms linear',
                  }}
                />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
};
