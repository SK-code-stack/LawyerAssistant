import React, { useState, useEffect } from 'react';
import { History, Volume2, VolumeX, Scale, Settings } from 'lucide-react';
import { voiceService } from '../services/voiceStub';

interface HeaderProps {
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  historyCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenHistory,
  onOpenSettings,
  historyCount,
  isMuted,
  onToggleMute,
}) => {
  const [lahoreTime, setLahoreTime] = useState('');
  const [lahoreDate, setLahoreDate] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      // Format in Lahore / PK time (UTC+5)
      const timeStr = now.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Karachi',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      const dateStr = now.toLocaleDateString('en-US', {
        timeZone: 'Asia/Karachi',
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      setLahoreTime(timeStr);
      setLahoreDate(dateStr);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="w-full border-b border-white/[0.08] bg-[#0A1020]/80 backdrop-blur-md sticky top-0 z-30 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-18 flex items-center justify-between">
        {/* Left: Advocate Chambers Letterhead */}
        <div className="flex items-center space-x-3.5">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#C8A24A]/40 bg-[#16223A] flex items-center justify-center shadow-[0_0_15px_rgba(200,162,74,0.15)] shrink-0">
            <Scale className="w-4 h-4 sm:w-5 sm:h-5 text-[#C8A24A]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h1 className="font-serif text-base sm:text-2xl font-semibold tracking-wide text-[#F3EEE3] whitespace-nowrap">
                Rana Shujaa Farooq Adv.
              </h1>
              <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold bg-[#C8A24A]/15 text-[#C8A24A] rounded border border-[#C8A24A]/30 shrink-0">
                Chambers
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-[#9AA4B8] font-sans tracking-wide whitespace-nowrap">
              Advocates and Legal Consultants
            </p>
          </div>
        </div>

        {/* Right: Clock (Desktop only) + Audio Mute + History Button */}
        <div className="flex items-center space-x-3 sm:space-x-4">
          {/* Desktop Clock */}
          <div className="hidden lg:flex flex-col items-end pr-3 border-r border-white/[0.08] text-right">
            <span className="text-xs font-medium text-[#F3EEE3] tabular-nums tracking-wider">
              {lahoreTime} <span className="text-[10px] text-[#C8A24A]">PKT</span>
            </span>
            <span className="text-[11px] text-[#9AA4B8] tracking-normal">
              {lahoreDate}
            </span>
          </div>

          {/* Voice Mute Toggle */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
            title={isMuted ? 'AI Voice Muted (Click to unmute)' : 'AI Voice On (Click to mute & stop speaking)'}
            className={`p-2.5 rounded-lg border transition-all text-xs flex items-center space-x-1.5 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/50 ${
              isMuted
                ? 'bg-[#111A2E] border-white/10 text-[#9AA4B8] hover:text-[#F3EEE3]'
                : 'bg-[#16223A] border-[#C8A24A]/40 text-[#C8A24A] shadow-[0_0_10px_rgba(200,162,74,0.15)]'
            }`}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden md:inline text-xs font-medium">
              {isMuted ? 'Muted' : 'Audio On'}
            </span>
          </button>

          {/* Settings Trigger */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Chambers Video Settings"
            title="Video Outro Card Settings"
            className="p-2.5 rounded-lg border border-white/[0.08] bg-[#111A2E] hover:bg-[#16223A] hover:border-[#C8A24A]/40 transition-all text-[#F3EEE3] flex items-center space-x-2 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/50 group"
          >
            <Settings className="w-4 h-4 text-[#9AA4B8] group-hover:text-[#C8A24A] transition-colors" />
            <span className="hidden sm:inline text-xs font-medium text-[#F3EEE3]">Settings</span>
          </button>

          {/* History Drawer Trigger */}
          <button
            onClick={onOpenHistory}
            aria-label="Open Activity History"
            className="p-2.5 rounded-lg border border-white/[0.08] bg-[#111A2E] hover:bg-[#16223A] hover:border-[#C8A24A]/40 transition-all text-[#F3EEE3] flex items-center space-x-2 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/50 group"
          >
            <History className="w-4 h-4 text-[#9AA4B8] group-hover:text-[#C8A24A] transition-colors" />
            <span className="hidden sm:inline text-xs font-medium text-[#F3EEE3]">History</span>
            {historyCount > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] font-semibold bg-[#C8A24A]/20 text-[#C8A24A] rounded-full border border-[#C8A24A]/30">
                {historyCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
