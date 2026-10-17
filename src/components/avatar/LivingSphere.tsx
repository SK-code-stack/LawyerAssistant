import React from 'react';
import { motion } from 'framer-motion';
import { OrbState } from '../../types';

interface LivingSphereProps {
  state: OrbState;
  compact?: boolean;
  isReducedMotion?: boolean;
  children?: React.ReactNode;
}

export const LivingSphere: React.FC<LivingSphereProps> = ({
  state,
  compact = false,
  isReducedMotion = false,
  children,
}) => {
  const isDone = state === 'done';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const isWorking = state === 'working';

  // Ambient aura color behind the sphere
  const getAuraBackground = () => {
    if (isDone) {
      return 'radial-gradient(circle, rgba(63, 182, 139, 0.38) 0%, rgba(63, 182, 139, 0.12) 40%, transparent 72%)';
    }
    if (isListening) {
      return 'radial-gradient(circle, rgba(224, 169, 59, 0.42) 0%, rgba(200, 162, 74, 0.18) 45%, transparent 72%)';
    }
    if (isThinking) {
      return 'radial-gradient(circle, rgba(200, 162, 74, 0.3) 0%, rgba(95, 208, 196, 0.2) 45%, transparent 72%)';
    }
    if (isSpeaking) {
      return 'radial-gradient(circle, rgba(223, 190, 110, 0.35) 0%, rgba(63, 182, 139, 0.18) 45%, transparent 72%)';
    }
    if (isWorking) {
      return 'radial-gradient(circle, rgba(200, 162, 74, 0.32) 0%, rgba(224, 169, 59, 0.15) 45%, transparent 72%)';
    }
    // Idle
    return 'radial-gradient(circle, rgba(200, 162, 74, 0.22) 0%, rgba(95, 208, 196, 0.08) 45%, transparent 72%)';
  };

  // Breathing animation configuration for idle / listening
  const sphereScale = isReducedMotion
    ? 1
    : state === 'idle'
    ? [1, 1.025, 1]
    : isListening
    ? [1, 1.04, 1]
    : 1;

  const sphereDuration = state === 'idle' ? 5 : isListening ? 1.6 : 3;

  return (
    <div
      className={`relative flex items-center justify-center select-none ${
        compact ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48'
      }`}
    >
      {/* 1. Soft Ambient Aura Bloom behind the sphere (scales proportionally) */}
      <motion.div
        className="absolute inset-[-24%] rounded-full pointer-events-none transition-opacity duration-700"
        style={{
          background: getAuraBackground(),
          filter: 'blur(16px)',
        }}
        animate={
          isReducedMotion
            ? { opacity: 0.85 }
            : {
                opacity: [0.75, 1, 0.75],
                scale: [0.96, 1.04, 0.96],
              }
        }
        transition={{
          duration: isListening ? 2 : 4.5,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      {/* 2. Glass Sphere Container with Apple-Intelligence depth */}
      <motion.div
        className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center cursor-pointer"
        style={{
          background: 'radial-gradient(circle at 45% 40%, #16223A 0%, #0D1627 65%, #050811 100%)',
          boxShadow: compact
            ? 'inset 0 1px 1px 0 rgba(255,255,255,0.3), inset 0 -2px 6px 0 rgba(0,0,0,0.7), 0 8px 20px -4px rgba(0,0,0,0.6)'
            : 'inset 0 1.5px 2px 0 rgba(255,255,255,0.35), inset 0 -5px 18px 0 rgba(0,0,0,0.85), inset 0 0 24px 0 rgba(200,162,74,0.18), 0 16px 36px -8px rgba(0,0,0,0.75)',
        }}
        animate={{ scale: sphereScale }}
        transition={{
          duration: sphereDuration,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        {/* 3. Internal Drifting Aurora Gradient Blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {/* Blob 1: Warm Brass Gold */}
          <div
            className={`absolute top-[-15%] left-[-15%] w-[85%] h-[85%] rounded-full opacity-60 ${
              isReducedMotion
                ? ''
                : isThinking
                ? 'animate-aurora-drift-1-fast'
                : 'animate-aurora-drift-1'
            }`}
            style={{
              background: isDone
                ? 'radial-gradient(circle, rgba(63, 182, 139, 0.6) 0%, transparent 65%)'
                : 'radial-gradient(circle, rgba(200, 162, 74, 0.65) 0%, transparent 65%)',
              filter: 'blur(14px)',
            }}
          />

          {/* Blob 2: Champagne / Warm Gold Light */}
          <div
            className={`absolute bottom-[-15%] right-[-15%] w-[90%] h-[90%] rounded-full opacity-55 ${
              isReducedMotion
                ? ''
                : isThinking
                ? 'animate-aurora-drift-2-fast'
                : 'animate-aurora-drift-2'
            }`}
            style={{
              background: isDone
                ? 'radial-gradient(circle, rgba(110, 231, 183, 0.55) 0%, transparent 65%)'
                : isListening
                ? 'radial-gradient(circle, rgba(224, 169, 59, 0.6) 0%, transparent 65%)'
                : 'radial-gradient(circle, rgba(223, 190, 110, 0.5) 0%, transparent 65%)',
              filter: 'blur(16px)',
            }}
          />

          {/* Blob 3: Soft Teal-Aqua Depth in lower quadrant */}
          <div
            className="absolute bottom-[5%] left-[10%] w-[65%] h-[65%] rounded-full opacity-40 animate-aurora-drift-1"
            style={{
              background: 'radial-gradient(circle, rgba(95, 208, 196, 0.5) 0%, transparent 60%)',
              filter: 'blur(18px)',
              animationDuration: '24s',
            }}
          />

          {/* Blob 4: Emerald Bloom when Speaking or Done */}
          {(isSpeaking || isDone) && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 0.65, scale: 1 }}
              transition={{ duration: 0.6 }}
              className="absolute inset-[15%] rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(63, 182, 139, 0.7) 0%, transparent 65%)',
                filter: 'blur(16px)',
              }}
            />
          )}

          {/* Diagonal Glass Gleam / Light Sweep */}
          {!isReducedMotion && (
            <div
              className="absolute -inset-full w-[250%] h-[250%] pointer-events-none animate-glass-sweep"
              style={{
                background:
                  'linear-gradient(105deg, transparent 40%, rgba(255, 255, 255, 0.18) 48%, rgba(223, 190, 110, 0.22) 50%, transparent 56%)',
              }}
            />
          )}
        </div>

        {/* 4. Top-Left Specular Glass Arc Highlight */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 32% 24%, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.1) 28%, transparent 55%)',
          }}
        />

        {/* 5. Delicate Inner Rim Hairline */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            border: isDone
              ? '1px solid rgba(63, 182, 139, 0.35)'
              : isListening
              ? '1px solid rgba(224, 169, 59, 0.4)'
              : '1px solid rgba(200, 162, 74, 0.28)',
          }}
        />

        {/* 6. Children: Scales of Justice Emblem */}
        <div className="relative z-10 flex items-center justify-center">
          {children}
        </div>
      </motion.div>
    </div>
  );
};
