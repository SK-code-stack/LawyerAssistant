import React, { useState, useEffect } from 'react';
import { History, Volume2, VolumeX } from 'lucide-react';
import { voiceService } from '../services/voiceStub';

interface HeaderProps {
  onOpenHistory: () => void;
  historyCount: number;
}

export const Header: React.FC<HeaderProps> = ({ onOpenHistory, historyCount }) => {
  const [isMuted, setIsMuted] = useState(false);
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

  const toggleSound = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    voiceService.setSoundMuted(nextMuted);
  };

  return (
    <header className="w-full border-b border-white/[0.08] bg-[#0A1020]/90 backdrop-blur-md sticky top-0 z-30 transition-colors">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        {/* Left: Advocate Chambers Letterhead + Official Logo */}
        <div className="flex items-center space-x-2.5 sm:space-x-3.5 min-w-0">
          {/* Logo with proper aspect ratio and crisp circular frame */}
          <div className="relative shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-full overflow-hidden border-2 border-[#C8A24A]/70 shadow-[0_0_15px_rgba(200,162,74,0.3)] bg-[#050811] flex items-center justify-center ring-1 ring-white/10">
            <img
              src="/assets/logo.jpg"
              alt="Rana Shujaa Farooq Adv High Court Official Seal"
              width={48}
              height={48}
              className="w-full h-full object-cover object-center select-none"
              loading="eager"
            />
          </div>

          <div className="min-w-0 flex flex-col justify-center">
            {/* Main Name with Responsive Font and Graceful Mobile Wrapping */}
            <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2">
              <h1 className="font-serif text-sm sm:text-lg md:text-xl font-bold tracking-wide text-[#F3EEE3] leading-tight">
                Rana Shujaa Farooq Adv High Court
              </h1>
              <span className="hidden xl:inline-block px-1.5 py-0.2 text-[9px] uppercase tracking-wider font-semibold bg-[#C8A24A]/15 text-[#C8A24A] rounded border border-[#C8A24A]/30 shrink-0">
                Chambers
              </span>
            </div>

            {/* Sub-line */}
            <p className="text-[10px] sm:text-xs text-[#9AA4B8] font-sans tracking-wide leading-tight mt-0.5 font-medium truncate">
              Advocates and Legal Consult
            </p>

            {/* Profile Assurance: Trust | Privacy | Completion */}
            <div className="flex items-center text-[9px] sm:text-[10px] text-[#DFBE6E] font-medium tracking-normal mt-0.5 space-x-1 sm:space-x-1.5 leading-none">
              <span>Trust</span>
              <span className="text-[#C8A24A]/40 font-light">|</span>
              <span>Privacy</span>
              <span className="text-[#C8A24A]/40 font-light">|</span>
              <span>Completion</span>
            </div>
          </div>
        </div>

        {/* Right: Clock (Desktop only) + Audio Mute + History Button */}
        <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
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
            onClick={toggleSound}
            aria-label={isMuted ? 'Unmute Assistant Voice' : 'Mute Assistant Voice'}
            title={isMuted ? 'Voice Muted (Click to enable)' : 'Voice Enabled (Click to mute)'}
            className={`p-2 sm:p-2.5 rounded-lg border transition-all text-xs flex items-center space-x-1.5 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/50 ${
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

          {/* History Drawer Trigger */}
          <button
            onClick={onOpenHistory}
            aria-label="Open Activity History"
            className="p-2 sm:p-2.5 rounded-lg border border-white/[0.08] bg-[#111A2E] hover:bg-[#16223A] hover:border-[#C8A24A]/40 transition-all text-[#F3EEE3] flex items-center space-x-1.5 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/50 group"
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
