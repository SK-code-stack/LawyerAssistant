import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { PlatformChoice, FormatChoice, ScheduleChoice, AudioLanguage } from '../types';
import { Check, Edit3, Clock, Share2, Video, FileText, ArrowRight, X, Volume2, VolumeX } from 'lucide-react';

interface ConfirmationCardProps {
  avatarReply: string;
  initialTopic: string;
  initialPlatform: PlatformChoice;
  initialFormat: FormatChoice;
  initialDuration?: number;
  initialAudioLanguage?: AudioLanguage;
  initialSchedule: ScheduleChoice;
  isUserUploaded?: boolean;
  outroAddsExtra?: boolean;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onApprove: (data: {
    topic: string;
    platform: PlatformChoice;
    format: FormatChoice;
    duration?: number;
    audioLanguage?: AudioLanguage;
    schedule: ScheduleChoice;
    customDate?: string;
    customTime?: string;
  }) => void;
  onChange: () => void;
  onClose?: () => void;
}

export const ConfirmationCard: React.FC<ConfirmationCardProps> = ({
  avatarReply,
  initialTopic,
  initialPlatform,
  initialFormat,
  initialDuration = 10,
  initialAudioLanguage = 'english',
  initialSchedule,
  isUserUploaded = false,
  outroAddsExtra = true,
  isMuted = false,
  onToggleMute,
  onApprove,
  onChange,
  onClose,
}) => {
  const [topic, setTopic] = useState(initialTopic);
  const [platform, setPlatform] = useState<PlatformChoice>(initialPlatform);
  const [format, setFormat] = useState<FormatChoice>(initialFormat);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [audioLanguage, setAudioLanguage] = useState<AudioLanguage>(initialAudioLanguage);
  const [schedule, setSchedule] = useState<ScheduleChoice>(initialSchedule);
  const [customDate, setCustomDate] = useState(() => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now);
    return parts; // YYYY-MM-DD
  });
  const [customTime, setCustomTime] = useState('18:00');

  const handleApprove = () => {
    onApprove({
      topic: topic.trim() || initialTopic,
      platform,
      format,
      duration: format === 'post' ? undefined : duration,
      audioLanguage: format === 'post' ? undefined : audioLanguage,
      schedule,
      customDate: schedule === 'pick_time' ? customDate : undefined,
      customTime: schedule === 'pick_time' ? customTime : undefined,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ duration: 0.3 }}
      className="w-full max-w-xl mx-auto px-3 sm:px-4"
    >
      <div className="bg-[#111A2E] border border-white/[0.1] rounded-2xl p-4 sm:p-6 shadow-[0_15px_40px_rgba(0,0,0,0.5)] relative overflow-hidden">
        {/* Subtle decorative gold hairline top border */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-60" />

        {/* Chief of Staff Voice Reply Quote */}
        <div className="mb-4 pb-3.5 border-b border-white/[0.08]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#C8A24A]" />
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8A24A]">
                Personal Chief of Staff
              </span>
            </div>

            <div className="flex items-center space-x-1.5">
              {onToggleMute && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
                  title={isMuted ? 'AI Voice Muted (Click to unmute)' : 'Mute AI Voice (Stop speaking)'}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center space-x-1 transition-all focus:outline-none focus:ring-1 focus:ring-[#C8A24A]/50 ${
                    isMuted
                      ? 'bg-[#0A1020] border-white/10 text-[#9AA4B8] hover:text-[#F3EEE3]'
                      : 'bg-[#16223A] border-[#C8A24A]/40 text-[#C8A24A] hover:bg-[#C8A24A]/15'
                  }`}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'Muted' : 'Mute'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose || onChange}
                aria-label="Close without saving"
                title="Close without proceeding or saving"
                className="p-1.5 rounded-lg bg-[#0A1020] border border-white/10 text-[#9AA4B8] hover:text-[#F3EEE3] hover:border-white/25 transition-colors focus:outline-none focus:ring-1 focus:ring-[#C8A24A]/50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="font-serif text-base sm:text-lg text-[#F3EEE3] leading-snug">
            &ldquo;{avatarReply}&rdquo;
          </p>
        </div>

        {/* Big Simple Controls */}
        <div className="space-y-3.5">
          {/* 1. Where: Segmented Control */}
          <div>
            <label className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-2">
              Where to publish
            </label>
            <div className="grid grid-cols-3 gap-2 bg-[#0A1020] p-1.5 rounded-xl border border-white/[0.06]">
              {(
                [
                  { id: 'instagram', label: 'Instagram' },
                  { id: 'facebook', label: 'Facebook' },
                  { id: 'both', label: 'Both' },
                ] as const
              ).map((item) => {
                const isActive = platform === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPlatform(item.id)}
                    className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all min-h-[44px] flex items-center justify-center space-x-1.5 ${
                      isActive
                        ? 'bg-[#16223A] text-[#C8A24A] shadow-[0_0_12px_rgba(200,162,74,0.18)] border border-[#C8A24A]/40'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/[0.03]'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. What: Segmented Control (or Custom Uploaded Media Notice) */}
          {isUserUploaded ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#3FB68B]/10 border border-[#3FB68B]/30 text-xs text-[#3FB68B] font-medium">
              Custom Uploaded {format === 'post' ? 'Image' : 'Video'} · AI will generate caption &amp; hashtags only (0 AI daily quota used).
            </div>
          ) : (
            <div>
              <label className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-2">
                What format
              </label>
              <div className="grid grid-cols-3 gap-2 bg-[#0A1020] p-1.5 rounded-xl border border-white/[0.06]">
                {(
                  [
                    { id: 'post', label: 'Post' },
                    { id: 'reel', label: 'Reel' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((item) => {
                  const isActive = format === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFormat(item.id)}
                      className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all min-h-[44px] flex items-center justify-center space-x-1.5 ${
                        isActive
                          ? 'bg-[#16223A] text-[#C8A24A] shadow-[0_0_12px_rgba(200,162,74,0.18)] border border-[#C8A24A]/40'
                          : 'text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/[0.03]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2b. Reel Duration & Audio Language Control (10s to 90s, default 10s) */}
          {!isUserUploaded && (format === 'reel' || format === 'both') && (
            <div className="bg-[#0A1020] p-3 sm:p-3.5 rounded-xl border border-white/[0.06] space-y-3">
              {/* Audio Language Selector (Urdu / English) */}
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] flex items-center space-x-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#C8A24A]" />
                  <span>Reel Audio Language</span>
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#111A2E] rounded-xl border border-white/[0.06]">
                  {(
                    [
                      { id: 'english', label: 'English Audio' },
                      { id: 'urdu', label: 'Urdu Audio (اردو)' },
                    ] as const
                  ).map((lang) => {
                    const isActive = audioLanguage === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setAudioLanguage(lang.id)}
                        className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all min-h-[40px] flex items-center justify-center ${
                          isActive
                            ? 'bg-[#16223A] text-[#C8A24A] shadow-[0_0_12px_rgba(200,162,74,0.18)] border border-[#C8A24A]/40'
                            : 'text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/[0.03]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                <label className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] flex items-center space-x-1.5">
                  <Video className="w-3.5 h-3.5 text-[#C8A24A]" />
                  <span>Video Duration:</span>
                  <span className="text-[#DFBE6E] font-bold text-sm">{duration}s</span>
                </label>
                <span className="text-[10px] text-[#3FB68B] font-medium bg-[#3FB68B]/10 px-2 py-0.5 rounded border border-[#3FB68B]/20">
                  {outroAddsExtra
                    ? `${duration}s AI + 3s Card = ${duration + 3}s Total`
                    : `${Math.max(5, duration - 3)}s AI + 3s Card = ${duration}s Total`}
                </span>
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-5 gap-1.5">
                {[10, 20, 30, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDuration(sec)}
                    className={`py-1.5 text-xs font-semibold rounded-lg transition-all text-center ${
                      duration === sec
                        ? 'bg-[#16223A] text-[#C8A24A] border border-[#C8A24A]/50 shadow-[0_0_8px_rgba(200,162,74,0.2)]'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3] bg-white/[0.02] border border-transparent'
                    }`}
                  >
                    {sec === 10 ? (outroAddsExtra ? '10s (+3s)' : '10s (7+3)') : sec === 90 ? '90s (Max)' : `${sec}s`}
                  </button>
                ))}
              </div>

              {/* Slider */}
              <div className="space-y-1 pt-1">
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={5}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full h-1.5 bg-[#16223A] rounded-lg appearance-none cursor-pointer accent-[#C8A24A]"
                />
                <div className="flex justify-between text-[10px] text-[#9AA4B8]">
                  <span>{outroAddsExtra ? 'Min: 10s (13s w/ Card)' : 'Min: 10s (7+3s)'}</span>
                  <span className="text-[#C8A24A]">{outroAddsExtra ? '+3s Outro Card Auto-Added' : 'Includes 3s Outro Card'}</span>
                  <span>{outroAddsExtra ? 'Max: 90s (93s w/ Card)' : 'Max: 90s Total'}</span>
                </div>
              </div>
            </div>
          )}

          {/* 3. Topic: Editable Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="topic-input" className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8]">
                Topic & Focus
              </label>
              <span className="text-[11px] text-[#C8A24A]/80 flex items-center space-x-1">
                <Edit3 className="w-3 h-3" />
                <span>Editable</span>
              </span>
            </div>
            <div className="relative">
              <input
                id="topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Khula Decrees & Procedure under Family Courts Act 1964"
                className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-4 py-3 text-sm sm:text-base text-[#F3EEE3] placeholder-[#9AA4B8]/40 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/25 transition-all"
              />
            </div>
          </div>

          {/* 4. When: Segmented Control */}
          <div>
            <label className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-2">
              When to publish
            </label>
            <div className="grid grid-cols-3 gap-2 bg-[#0A1020] p-1.5 rounded-xl border border-white/[0.06]">
              {(
                [
                  { id: 'now', label: 'Now' },
                  { id: 'evening', label: 'Today evening' },
                  { id: 'pick_time', label: 'Pick time' },
                ] as const
              ).map((item) => {
                const isActive = schedule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSchedule(item.id)}
                    className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all min-h-[44px] flex items-center justify-center space-x-1.5 ${
                      isActive
                        ? 'bg-[#16223A] text-[#C8A24A] shadow-[0_0_12px_rgba(200,162,74,0.18)] border border-[#C8A24A]/40'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/[0.03]'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Date & Time Picker if Pick Time is active */}
            {schedule === 'pick_time' && (
              <div className="mt-3 flex flex-wrap items-center gap-2.5 bg-[#0A1020] p-3 rounded-xl border border-white/[0.08]">
                <Clock className="w-4 h-4 text-[#C8A24A] shrink-0" />
                <span className="text-xs text-[#9AA4B8]">Lahore Date & Time:</span>
                <input
                  type="date"
                  value={customDate}
                  min={new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="bg-[#16223A] text-[#F3EEE3] text-xs sm:text-sm px-2.5 py-1.5 rounded-lg border border-white/10 focus:outline-none focus:border-[#C8A24A]"
                />
                <input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="bg-[#16223A] text-[#F3EEE3] text-xs sm:text-sm px-2.5 py-1.5 rounded-lg border border-white/10 focus:outline-none focus:border-[#C8A24A]"
                />
              </div>
            )}

            {schedule !== 'now' && (
              <p className="mt-2 text-[11px] text-[#DFBE6E]/90 bg-[#C8A24A]/10 border border-[#C8A24A]/25 rounded-lg px-3 py-2">
                Once you approve this schedule, the reel will be generated and published automatically at the scheduled time without further approval.
              </p>
            )}
          </div>
        </div>

        {/* Buttons: Primary Gold Approve & Change */}
        <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onChange}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/[0.05] border border-white/[0.08] transition-all min-h-[44px] flex items-center justify-center"
          >
            Change
          </button>
          <button
            type="button"
            onClick={handleApprove}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_20px_rgba(200,162,74,0.35)] transition-all min-h-[44px] flex items-center justify-center space-x-2 group focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
          >
            <span>{schedule === 'now' ? 'Approve' : 'Approve Schedule'}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
