"use client";

import React, { useEffect, useState } from "react";
import { CHAMBERS_CONFIG } from "@/config";

interface LetterheadProps {
  audioSpeechEnabled: boolean;
  onToggleSpeech: () => void;
}

export const Letterhead: React.FC<LetterheadProps> = ({
  audioSpeechEnabled,
  onToggleSpeech,
}) => {
  const [timeStr, setTimeStr] = useState<string>("");
  const [dateStr, setDateStr] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString("en-PK", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
      setDateStr(
        now.toLocaleDateString("en-GB", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const { lawyer } = CHAMBERS_CONFIG;

  return (
    <header className="w-full pt-3 pb-2 select-none">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-8 flex items-center justify-between">
        {/* Left: Date & Time in High-Contrast Ivory & Brass */}
        <div className="text-left w-64 hidden md:block">
          <div className="text-[11px] font-sans tracking-[0.22em] text-ivory-muted uppercase">
            SESSION DATE & TIME
          </div>
          <div className="text-sm font-display tracking-widest text-brass font-medium">
            {dateStr || "Court Session"} · <span className="font-mono text-ivory">{timeStr || "00:00:00"}</span>
          </div>
        </div>

        {/* Center: Centered Nameplate */}
        <div className="text-center flex-1">
          <div className="inline-block tracking-[0.32em] uppercase text-[10px] text-brass font-sans font-semibold border-b border-brass/40 pb-0.5 px-3">
            {lawyer.chambersLabel}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl md:text-4xl text-ivory font-semibold tracking-[0.16em] uppercase mt-1">
            {lawyer.name}
          </h1>
          <div className="text-[12px] sm:text-[13px] font-serif text-ivory-muted tracking-[0.18em] uppercase mt-0.5">
            {lawyer.practiceArea} · {lawyer.city}
          </div>
        </div>

        {/* Right: Audio Speech Toggle with clear visible label & high contrast */}
        <div className="text-right w-64 flex justify-end items-center">
          <button
            type="button"
            onClick={onToggleSpeech}
            className={`min-h-[44px] px-4 py-1.5 rounded-[2px] text-xs font-sans tracking-wider uppercase border transition-colors flex items-center gap-2 ${
              audioSpeechEnabled
                ? "border-brass bg-[#0D1526] text-brass-glow hover:bg-brass/20"
                : "border-brass/35 bg-[#0D1526] text-ivory-muted hover:border-brass hover:text-ivory"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                audioSpeechEnabled ? "bg-brass animate-pulse" : "bg-ivory-faint"
              }`}
            />
            <span>{audioSpeechEnabled ? "Awaaz On (Voice Output)" : "Awaaz Off (Silent)"}</span>
          </button>
        </div>
      </div>

      {/* Thin double rule in antique brass, exactly as required */}
      <div className="rule-brass-double max-w-[1720px] mx-auto mt-2.5 opacity-80" />
    </header>
  );
};
