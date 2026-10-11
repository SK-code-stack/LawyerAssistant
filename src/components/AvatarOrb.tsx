import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { OrbState } from '../types';
import { Mic, X, Check, Volume2, Sparkles, Loader2 } from 'lucide-react';

interface AvatarOrbProps {
  state: OrbState;
  micVolume: number;
  transcript: string;
  isSilentWarning?: boolean;
  onTap: () => void;
  onCancel?: () => void;
  compact?: boolean;
}

export const AvatarOrb: React.FC<AvatarOrbProps> = ({
  state,
  micVolume,
  transcript,
  isSilentWarning,
  onTap,
  onCancel,
  compact = false,
}) => {
  // Caption text mapping based on exact user specification
  const getCaption = () => {
    switch (state) {
      case 'idle':
        return 'Tap to speak';
      case 'listening':
        return isSilentWarning
          ? 'Still listening, tap when you are done'
          : 'Listening... tap when you are done';
      case 'thinking':
        return 'Understanding your request';
      case 'working':
        return 'Work in progress · Tiny Office active';
      case 'speaking':
        return 'Speaking...';
      case 'done':
        return 'Completed';
    }
  };

  // Ring expansion based on volume during listening
  const reactiveScale = state === 'listening' ? 1 + micVolume * 0.45 : 1;
  const reactiveRingOpacity = state === 'listening' ? 0.3 + micVolume * 0.7 : 0.2;

  const orbSizeClass = compact ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-40 h-40 sm:w-48 sm:h-48';

  return (
    <div className="flex flex-col items-center justify-center select-none">
      {/* Orb Container */}
      <div className={`relative flex items-center justify-center ${compact ? 'p-1' : 'p-3 sm:p-4'}`}>
        {/* Outer Volume Reactive Glow Wave */}
        {state === 'listening' && (
          <motion.div
            className="absolute rounded-full pointer-events-none"
            style={{
              width: compact ? '80px' : '260px',
              height: compact ? '80px' : '260px',
              background: 'radial-gradient(circle, rgba(200, 162, 74, 0.35) 0%, rgba(200, 162, 74, 0) 70%)',
            }}
            animate={{
              scale: [reactiveScale * 0.95, reactiveScale * 1.08, reactiveScale * 0.95],
              opacity: [reactiveRingOpacity * 0.7, reactiveRingOpacity, reactiveRingOpacity * 0.7],
            }}
            transition={{
              duration: 0.8,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        )}

        {/* Orbiting Celestial Particles (Thinking State) */}
        {state === 'thinking' && (
          <div
            className={`absolute pointer-events-none animate-orb-orbit-fast ${
              compact ? 'w-32 h-32' : 'w-64 h-64'
            }`}
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#DFBE6E] shadow-[0_0_12px_#C8A24A]" />
            <div className="absolute bottom-4 left-1/4 w-2 h-2 rounded-full bg-[#3FB68B] shadow-[0_0_8px_#3FB68B]" />
            <div className="absolute top-1/3 right-1 w-2.5 h-2.5 rounded-full bg-[#C8A24A] shadow-[0_0_10px_#C8A24A]" />
          </div>
        )}

        {/* Main Interactive Button / Orb */}
        <button
          onClick={onTap}
          type="button"
          aria-label={`${getCaption()}. Click or tap avatar to trigger action.`}
          className={`relative rounded-full focus:outline-none focus:ring-4 focus:ring-[#C8A24A]/40 transition-all duration-300 group cursor-pointer ${orbSizeClass}`}
        >
          {/* SVG Luminous Face / Astrolabe Geometry */}
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full overflow-visible drop-shadow-[0_10px_25px_rgba(0,0,0,0.5)]"
          >
            <defs>
              {/* Radial Core Gradients */}
              <radialGradient id="orbCoreGradient" cx="50%" cy="40%" r="55%">
                <stop offset="0%" stopColor={state === 'done' ? '#3FB68B' : state === 'listening' ? '#DFBE6E' : '#C8A24A'} stopOpacity="0.9" />
                <stop offset="60%" stopColor="#16223A" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#0A1020" stopOpacity="1" />
              </radialGradient>

              <radialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#C8A24A" stopOpacity={state === 'idle' ? '0.25' : '0.45'} />
                <stop offset="100%" stopColor="#C8A24A" stopOpacity="0" />
              </radialGradient>

              <linearGradient id="goldRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#DFBE6E" />
                <stop offset="50%" stopColor="#C8A24A" />
                <stop offset="100%" stopColor="#7E6024" />
              </linearGradient>

              <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Background Halo */}
            <circle cx="100" cy="100" r="92" fill="url(#orbGlow)" />

            {/* Outermost Ring */}
            <circle
              cx="100"
              cy="100"
              r="88"
              fill="none"
              stroke="url(#goldRingGrad)"
              strokeWidth={state === 'listening' ? '2.5' : '1.5'}
              strokeDasharray={state === 'thinking' ? '6 8' : 'none'}
              className={state === 'thinking' ? 'animate-orb-orbit' : ''}
              style={{
                transformOrigin: '100px 100px',
                opacity: state === 'listening' ? 0.9 : 0.6,
              }}
            />

            {/* Secondary Concentric Orbital Ring */}
            <circle
              cx="100"
              cy="100"
              r="74"
              fill="none"
              stroke="#C8A24A"
              strokeWidth="1"
              strokeDasharray="4 6"
              className={state === 'thinking' ? 'animate-orb-orbit-reverse' : ''}
              style={{
                transformOrigin: '100px 100px',
                opacity: 0.4,
              }}
            />

            {/* Central Luminous Sphere Core */}
            <circle
              cx="100"
              cy="100"
              r="62"
              fill="url(#orbCoreGradient)"
              stroke="url(#goldRingGrad)"
              strokeWidth="1.5"
              className={state === 'idle' ? 'animate-orb-breathe' : state === 'done' ? 'animate-gold-pulse' : ''}
              style={{
                transformOrigin: '100px 100px',
                filter: 'url(#softGlow)',
              }}
            />

            {/* Inner Sacred Geometry / Astrolabe Lines */}
            <g opacity="0.45" stroke="#DFBE6E" strokeWidth="0.8">
              <ellipse cx="100" cy="100" rx="46" ry="18" fill="none" />
              <ellipse cx="100" cy="100" rx="18" ry="46" fill="none" />
              <circle cx="100" cy="100" r="30" fill="none" strokeDasharray="3 3" />
            </g>

            {/* Center Symbol / Icon based on state */}
            {state === 'idle' && (
              <g transform="translate(86, 86)">
                <circle cx="14" cy="14" r="8" fill="#C8A24A" opacity="0.9" />
                <circle cx="14" cy="14" r="13" fill="none" stroke="#DFBE6E" strokeWidth="1" opacity="0.6" />
              </g>
            )}

            {state === 'listening' && (
              <g transform="translate(86, 84)">
                {/* Visual mic icon inside orb */}
                <rect x="9" y="4" width="10" height="15" rx="5" fill="#DFBE6E" />
                <path d="M5 14 A 9 9 0 0 0 23 14" fill="none" stroke="#DFBE6E" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="14" y1="23" x2="14" y2="28" stroke="#DFBE6E" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="9" y1="28" x2="19" y2="28" stroke="#DFBE6E" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            )}

            {state === 'speaking' && (
              <g transform="translate(76, 90)">
                {/* Waveform bars */}
                <rect x="6" y="5" width="4" height="18" rx="2" fill="#C8A24A" className="animate-pulse" />
                <rect x="16" y="0" width="4" height="28" rx="2" fill="#DFBE6E" className="animate-pulse" style={{ animationDelay: '150ms' }} />
                <rect x="26" y="8" width="4" height="14" rx="2" fill="#C8A24A" className="animate-pulse" style={{ animationDelay: '300ms' }} />
                <rect x="36" y="2" width="4" height="24" rx="2" fill="#DFBE6E" className="animate-pulse" style={{ animationDelay: '450ms' }} />
              </g>
            )}

            {state === 'done' && (
              <g transform="translate(86, 86)">
                <circle cx="14" cy="14" r="14" fill="#3FB68B" opacity="0.25" />
                <path d="M8 14 L12 18 L20 10" fill="none" stroke="#3FB68B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
          </svg>

          {/* Hover highlight overlay */}
          <div className="absolute inset-0 rounded-full border border-[#C8A24A]/0 group-hover:border-[#C8A24A]/40 transition-colors pointer-events-none" />
        </button>
      </div>

      {/* State Caption Badge */}
      <div className="flex items-center space-x-2 mt-2">
        <div
          className={`w-2 h-2 rounded-full ${
            state === 'listening'
              ? 'bg-[#E0A93B] animate-ping'
              : state === 'thinking'
              ? 'bg-[#C8A24A] animate-pulse'
              : state === 'speaking'
              ? 'bg-[#3FB68B] animate-pulse'
              : state === 'done'
              ? 'bg-[#3FB68B]'
              : 'bg-[#C8A24A]/60'
          }`}
        />
        <span
          className={`text-xs sm:text-sm font-medium tracking-wide transition-colors ${
            state === 'listening'
              ? 'text-[#E0A93B]'
              : state === 'done'
              ? 'text-[#3FB68B]'
              : 'text-[#F3EEE3]'
          }`}
        >
          {getCaption()}
        </span>
      </div>

      {/* Live Verbatim Spoken Transcript Box */}
      <AnimatePresence>
        {(state === 'listening' || state === 'thinking') && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-xl mt-4 px-4"
          >
            <div className="bg-[#111A2E]/90 border border-white/[0.08] shadow-[0_8px_30px_rgba(0,0,0,0.4)] rounded-xl p-4 relative backdrop-blur-md">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06]">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-[#E0A93B] animate-pulse" />
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#9AA4B8]">
                    Live Voice Transcript
                  </span>
                </div>
                {onCancel && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCancel();
                    }}
                    className="text-xs text-[#9AA4B8] hover:text-[#F3EEE3] flex items-center space-x-1 px-2 py-0.5 rounded hover:bg-white/5 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              {/* Transcript Text Body */}
              <p
                aria-live="polite"
                className="text-sm sm:text-base text-[#F3EEE3] font-sans leading-relaxed min-h-[44px] break-words"
              >
                {transcript ? (
                  <span>
                    &ldquo;{transcript}&rdquo;
                  </span>
                ) : (
                  <span className="text-[#9AA4B8]/60 italic">
                    Speaking in Roman Urdu or English... take your time.
                  </span>
                )}
              </p>

              {/* Patient Listening Reminder */}
              <div className="mt-2.5 pt-2 border-t border-white/[0.04] flex items-center justify-between text-[11px] text-[#9AA4B8]">
                <span>Silence will not cut you off. Pauses are ignored.</span>
                <span className="text-[#C8A24A] font-medium">Tap orb to submit</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
