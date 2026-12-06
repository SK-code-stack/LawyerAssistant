import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { OrbState, LanguageMode } from '../types';
import { X, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { GlobeCanvas } from './avatar/GlobeCanvas';
import { HudRings } from './avatar/HudRings';
import { getOrbPalette } from './avatar/useOrbPalette';
import { translateLegalCommand, isUrduScript } from '../services/mockData';

export interface AvatarOrbProps {
  state: OrbState;
  micVolume: number;
  transcript: string;
  isSilentWarning?: boolean;
  onTap: () => void;
  onCancel?: () => void;
  compact?: boolean;
  languageMode?: LanguageMode;
  onLanguageChange?: (mode: LanguageMode) => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
}

export const AvatarOrb: React.FC<AvatarOrbProps> = ({
  state,
  micVolume,
  transcript,
  isSilentWarning,
  onTap,
  onCancel,
  compact = false,
  languageMode = 'auto',
  onLanguageChange,
  isMuted = false,
  onToggleMute,
}) => {
  const isReducedMotion = useReducedMotion() ?? false;
  const [rippleKey, setRippleKey] = useState<number>(0);
  const palette = getOrbPalette(state);

  // Time-aware dignified micro-greeting for idle state
  const getGreeting = (): string => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning, Advocate';
    if (hour >= 12 && hour < 17) return 'Good afternoon, Advocate';
    return 'Good evening, Advocate';
  };

  // Caption text mapping based on exact user specification
  const getCaption = (): string => {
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

  // Tap handler triggering spring response and expanding shockwave
  const handleOrbClick = () => {
    setRippleKey((prev) => prev + 1);
    onTap();
  };

  return (
    <div className="flex flex-col items-center justify-center select-none w-full relative">
      {/* Central Interactive Orb Container */}
      <div className="relative flex items-center justify-center w-full">
        {/* 1. Main Interactive Button Assembly (Single Tappable Button) */}
        <div className={`relative flex items-center justify-center ${compact ? 'p-1' : 'p-2 sm:p-4'}`}>
          {/* Layer 1: Ambient Radial Aura Bloom (Scales proportionally with container) */}
          <motion.div
            className="absolute inset-[-20%] rounded-full pointer-events-none"
            style={{
              background: palette.aura,
              filter: 'blur(18px)',
            }}
            animate={
              isReducedMotion
                ? { opacity: 0.85 }
                : {
                    opacity: [0.75, 1, 0.75],
                    scale: state === 'listening' ? [1.02, 1.12, 1.02] : [0.96, 1.04, 0.96],
                  }
            }
            transition={{
              duration: state === 'listening' ? 1.5 : 4,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />

          {/* Interactive Button Wrapping Globe, HUD, Satellites & Rim Light */}
          <motion.button
            onClick={handleOrbClick}
            type="button"
            aria-label={`${getCaption()}. Click or tap avatar to trigger action.`}
            whileTap={isReducedMotion ? {} : { scale: 0.95 }}
            whileHover={isReducedMotion ? {} : { scale: 1.02 }}
            transition={{ type: 'spring', stiffness: 450, damping: 25 }}
            className={`relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4DE3FF]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#0A1020] cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center transition-all duration-300 ${
              compact
                ? 'w-14 h-14 sm:w-16 sm:h-16'
                : state === 'listening' || state === 'thinking'
                ? 'w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32'
                : 'w-[clamp(150px,38vw,190px)] h-[clamp(150px,38vw,190px)] lg:w-[190px] lg:h-[190px]'
            }`}
          >
            {/* Layer 4, 5 & 6: HUD Concentric Rings, Satellites & Conic Rim Shimmer */}
            <HudRings
              state={state}
              micVolume={micVolume}
              compact={compact}
              isReducedMotion={isReducedMotion}
            />

            {/* Layer 2 & 3: 3D Particle Globe & Plasma Core (Canvas 2D) */}
            <GlobeCanvas
              state={state}
              micVolume={micVolume}
              compact={compact}
              isReducedMotion={isReducedMotion}
            />

            {/* Layer 7: Tap Shockwave Ring Feedback */}
            {rippleKey > 0 && !isReducedMotion && (
              <div
                key={rippleKey}
                className="absolute inset-0 rounded-full border border-[#4DE3FF]/80 pointer-events-none animate-tap-ripple"
              />
            )}
          </motion.button>
        </div>
      </div>

      {/* 2. Micro-Greeting & State Caption (hidden in compact mode) */}
      {!compact && (
        <div className="flex flex-col items-center justify-center mt-2 sm:mt-2.5 space-y-1">
          {/* Time-Aware Micro-Greeting (Idle only with zero vertical layout shift) */}
          <div
            className="h-4 flex items-center justify-center pointer-events-none"
            aria-hidden={state !== 'idle'}
          >
            <span
              className={`text-[11px] sm:text-xs font-sans tracking-[0.24em] uppercase text-[#DFBE6E] font-medium transition-opacity duration-300 ${
                state === 'idle' ? 'opacity-90' : 'opacity-0'
              }`}
            >
              {getGreeting()}
            </span>
          </div>

          {/* Modern Polished Caption Badge with Animated State Indicator */}
          <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-[#111A2E]/80 border border-[#4DE3FF]/20 shadow-[0_4px_20px_rgba(0,0,0,0.5)] backdrop-blur-md">
            {/* State Indicator */}
            {state === 'listening' ? (
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E0A93B] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#FFD269]" />
              </span>
            ) : state === 'thinking' ? (
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#4DE3FF] border-t-transparent animate-spin inline-block" />
            ) : state === 'speaking' ? (
              <span className="flex items-center space-x-0.5">
                <span className="w-0.5 h-2 bg-[#3FB68B] animate-pulse" />
                <span
                  className="w-0.5 h-3.5 bg-[#6EE7B7] animate-pulse"
                  style={{ animationDelay: '120ms' }}
                />
                <span
                  className="w-0.5 h-2 bg-[#4DE3FF] animate-pulse"
                  style={{ animationDelay: '240ms' }}
                />
              </span>
            ) : state === 'done' ? (
              <span className="w-2.5 h-2.5 rounded-full bg-[#3FB68B] shadow-[0_0_10px_#3FB68B]" />
            ) : state === 'working' ? (
              <span className="w-2.5 h-2.5 rounded-full bg-[#4DE3FF] animate-pulse shadow-[0_0_8px_#4DE3FF]" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#C8A24A] shadow-[0_0_6px_#C8A24A]" />
            )}

            {/* Gradient Shimmer Caption Text */}
            <span
              className={`text-xs sm:text-sm font-sans font-semibold tracking-wide bg-gradient-to-r ${palette.textGradient} bg-clip-text text-transparent`}
            >
              {getCaption()}
            </span>

            {onToggleMute && state === 'speaking' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
                aria-label={isMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
                title="Stop AI speaking"
                className="ml-1 px-2 py-0.5 rounded-full bg-[#16223A] border border-[#C8A24A]/40 text-[#C8A24A] hover:bg-[#C8A24A]/20 text-[10px] font-semibold flex items-center space-x-1 transition-colors"
              >
                {isMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                <span>{isMuted ? 'Muted' : 'Mute'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Live Verbatim Spoken Transcript Box (Listening & Thinking) */}
      <AnimatePresence>
        {!compact && (state === 'listening' || state === 'thinking') && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-lg mt-2 sm:mt-2.5 px-3 sm:px-4 z-20"
          >
            {(() => {
              const isUrdu = isUrduScript(transcript);
              const { translation, targetLang } = translateLegalCommand(transcript);

              return (
                <div className="bg-[#111A2E]/95 border border-[#4DE3FF]/25 shadow-[0_12px_32px_rgba(0,0,0,0.6)] rounded-xl p-3 sm:p-3.5 relative backdrop-blur-md">
                  {/* Header with status, language mode switch & Cancel button */}
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.08]">
                    <div className="flex items-center space-x-1.5 min-w-0 pr-2">
                      <span className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${isUrdu ? 'bg-[#3FB68B] shadow-[0_0_6px_#3FB68B]' : 'bg-[#E0A93B] shadow-[0_0_6px_#E0A93B]'}`} />
                      <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-semibold text-[#DFBE6E] truncate">
                        {isUrdu ? 'اردو صوتی ٹرانسکرپٹ (Live Urdu Script)' : 'Live English / Roman Urdu Transcript'}
                      </span>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      {/* In-box fast language switcher */}
                      {onLanguageChange && (
                        <div className="flex items-center bg-[#0A1020] border border-white/[0.08] rounded-lg p-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLanguageChange('auto');
                            }}
                            className={`px-1.5 py-0.5 rounded font-medium transition-colors ${
                              languageMode !== 'urdu'
                                ? 'bg-[#16223A] text-[#C8A24A] font-semibold border border-[#C8A24A]/30'
                                : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                            }`}
                          >
                            Roman / EN
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLanguageChange('urdu');
                            }}
                            className={`px-1.5 py-0.5 rounded font-serif transition-colors ${
                              languageMode === 'urdu'
                                ? 'bg-[#16223A] text-[#C8A24A] font-semibold border border-[#C8A24A]/30'
                                : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                            }`}
                          >
                            اردو
                          </button>
                        </div>
                      )}

                      {onCancel && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onCancel();
                          }}
                          type="button"
                          className="text-xs text-[#9AA4B8] hover:text-[#F3EEE3] flex items-center space-x-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors focus:outline-none focus:ring-1 focus:ring-[#4DE3FF]/50"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Transcript Text Body: Spoken voice */}
                  <div
                    dir={isUrdu ? 'rtl' : 'ltr'}
                    className={`min-h-[40px] flex items-center justify-center text-center px-1 sm:px-2 ${
                      isUrdu ? 'font-serif' : 'font-sans'
                    }`}
                  >
                    {transcript ? (
                      <p
                        aria-live="polite"
                        className={`text-[#F3EEE3] break-words ${
                          isUrdu
                            ? 'text-base sm:text-xl leading-relaxed sm:leading-loose text-[#DFBE6E] font-medium'
                            : 'text-sm sm:text-base leading-relaxed font-medium'
                        }`}
                        style={
                          isUrdu
                            ? { fontFamily: "'Noto Nastaliq Urdu', 'Noto Sans Arabic', Cormorant Garamond, serif" }
                            : undefined
                        }
                      >
                        &ldquo;{transcript}&rdquo;
                      </p>
                    ) : (
                      <p aria-live="polite" className="text-xs sm:text-sm text-[#9AA4B8]/70 italic leading-relaxed text-center">
                        Listening... Speak in English, Roman Urdu, or <bdi dir="rtl" className="not-italic font-serif text-[#DFBE6E]">اردو</bdi>
                      </p>
                    )}
                  </div>

                  {/* Real-time Bidirectional Translation */}
                  {transcript.trim() && translation && (
                    <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex flex-col items-center w-full">
                      <div className="flex items-center space-x-1 mb-1">
                        <Sparkles className={`w-3 h-3 ${targetLang === 'urdu' ? 'text-[#DFBE6E]' : 'text-[#4DE3FF]'}`} />
                        <span className={`text-[10px] uppercase tracking-wider font-semibold ${targetLang === 'urdu' ? 'text-[#DFBE6E]' : 'text-[#4DE3FF]'}`}>
                          {targetLang === 'urdu' ? 'اردو ترجمہ (Live Urdu Translation)' : 'Live English Translation'}
                        </span>
                      </div>
                      <p
                        dir={targetLang === 'urdu' ? 'rtl' : 'ltr'}
                        className={`text-xs sm:text-sm leading-relaxed text-center ${
                          targetLang === 'urdu'
                            ? 'text-[#DFBE6E]/95 font-serif'
                            : 'text-[#F3EEE3]/95 font-sans font-medium'
                        }`}
                        style={
                          targetLang === 'urdu'
                            ? { fontFamily: "'Noto Nastaliq Urdu', 'Noto Sans Arabic', Cormorant Garamond, serif" }
                            : undefined
                        }
                      >
                        &ldquo;{translation}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
