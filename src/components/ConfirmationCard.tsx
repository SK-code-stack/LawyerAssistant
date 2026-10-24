import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { PlatformChoice, FormatChoice, ScheduleChoice, VideoLanguage } from '../types';
import { Check, Edit3, Clock, Share2, Video, FileText, ArrowRight, X, Globe } from 'lucide-react';

interface ConfirmationCardProps {
  avatarReply: string;
  initialTopic: string;
  initialPlatform: PlatformChoice;
  initialFormat: FormatChoice;
  initialSchedule: ScheduleChoice;
  videoLanguage?: VideoLanguage;
  onApprove: (data: {
    topic: string;
    platform: PlatformChoice;
    format: FormatChoice;
    schedule: ScheduleChoice;
    customTime?: string;
  }) => void;
  onChange: () => void;
}

export const ConfirmationCard: React.FC<ConfirmationCardProps> = ({
  avatarReply,
  initialTopic,
  initialPlatform,
  initialFormat,
  initialSchedule,
  videoLanguage = 'English',
  onApprove,
  onChange,
}) => {
  const [topic, setTopic] = useState(initialTopic);
  const [platform, setPlatform] = useState<PlatformChoice>(initialPlatform);
  const [format, setFormat] = useState<FormatChoice>(initialFormat);
  const [schedule, setSchedule] = useState<ScheduleChoice>(initialSchedule);
  const [customTime, setCustomTime] = useState('18:00');

  const handleApprove = () => {
    onApprove({
      topic: topic.trim() || initialTopic,
      platform,
      format,
      schedule,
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
          <div className="flex items-center space-x-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-[#C8A24A]" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8A24A]">
              Personal Chief of Staff
            </span>
          </div>
          <p className="font-serif text-base sm:text-lg text-[#F3EEE3] leading-snug">
            &ldquo;{avatarReply}&rdquo;
          </p>

          <div className="mt-2.5 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0A1020]/80 border border-[#C8A24A]/20 text-xs">
            <span className="text-[#9AA4B8] flex items-center space-x-1.5">
              <Globe className="w-3.5 h-3.5 text-[#C8A24A]" />
              <span>Selected Video Language:</span>
            </span>
            <span className="font-semibold text-[#DFBE6E] bg-[#16223A] px-2 py-0.5 rounded border border-[#C8A24A]/30">
              {videoLanguage === 'Urdu' ? 'Urdu Voiceover (Asian Reach)' : 'English (Global Reach)'}
            </span>
          </div>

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

          {/* 2. What: Segmented Control */}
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

            {/* Custom Time Picker if Pick Time is active */}
            {schedule === 'pick_time' && (
              <div className="mt-3 flex items-center space-x-3 bg-[#0A1020] p-3 rounded-xl border border-white/[0.08]">
                <Clock className="w-4 h-4 text-[#C8A24A]" />
                <span className="text-xs text-[#9AA4B8]">Select Lahore Time:</span>
                <input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="bg-[#16223A] text-[#F3EEE3] text-sm px-3 py-1.5 rounded-lg border border-white/10 focus:outline-none focus:border-[#C8A24A]"
                />
              </div>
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
            <span>Approve</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
