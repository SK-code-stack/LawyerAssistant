"use client";

import React, { useState } from "react";
import { Waveform } from "./Waveform";
import { CHAMBERS_CONFIG } from "@/config";

interface LeftPanelsProps {
  isListening: boolean;
  onVolumeChange?: (volume: number) => void;
}

export const LeftPanels: React.FC<LeftPanelsProps> = ({ isListening, onVolumeChange }) => {
  const { schedule, matters } = CHAMBERS_CONFIG;
  // Restrict to max 3 items to enforce strict zero-scroll
  const visibleSchedule = schedule.slice(0, 3);
  const visibleMatters = matters.slice(0, 3);

  return (
    <aside className="w-full flex flex-col justify-between h-full space-y-2">
      {/* Panel 1: Aaj ka Ijlaas / Today's Schedule (Strict 3 items) */}
      <div className="panel-console p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1.5 mb-1.5">
          <div>
            <div className="text-[9px] font-sans tracking-[0.2em] text-brass uppercase font-semibold">
              COURT CAUSE LIST
            </div>
            <h3 className="font-display text-sm sm:text-base text-ivory tracking-wide font-medium leading-none">
              Aaj ka Ijlaas{" "}
              <span className="font-urdu-clean text-xs text-ivory-muted mr-1">/ آج کا اجلاس</span>
            </h3>
          </div>
          <span className="text-[9px] font-mono px-1.5 py-0.5 border border-brass/40 bg-[#070B14] text-brass rounded-[2px]">
            {visibleSchedule.length} Causes
          </span>
        </div>

        <div className="space-y-1.5">
          {visibleSchedule.map((item, idx) => (
            <div
              key={idx}
              className="p-1.5 bg-[#070B14]/80 border border-brass/25 rounded-[2px] text-xs space-y-0.5"
            >
              <div className="flex justify-between items-baseline">
                <span className="font-mono text-brass-glow text-[10px] font-semibold">{item.time}</span>
                <span className="text-[9px] text-ivory-muted truncate max-w-[130px] font-sans">{item.court}</span>
              </div>
              <div className="text-ivory font-serif text-[11px] leading-tight font-medium truncate">{item.cause}</div>
              <div className="text-[9px] text-ivory-muted italic font-serif truncate">Stage: {item.stage}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Panel 2: Zer-e-Gor Muqadmay / Matters in Hand (Strict 3 items) */}
      <div className="panel-console p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1.5 mb-1.5">
          <div>
            <div className="text-[9px] font-sans tracking-[0.2em] text-brass uppercase font-semibold">
              ACTIVE DOCKET
            </div>
            <h3 className="font-display text-sm sm:text-base text-ivory tracking-wide font-medium leading-none">
              Zer-e-Gor Muqadmay{" "}
              <span className="font-urdu-clean text-xs text-ivory-muted mr-1">/ زیرِ غور مقدمات</span>
            </h3>
          </div>
          <span className="text-[9px] font-sans text-ivory-muted uppercase">Family Law</span>
        </div>

        <div className="space-y-1.5">
          {visibleMatters.map((item, idx) => (
            <div
              key={idx}
              className="p-1.5 bg-[#070B14]/80 border border-brass/25 rounded-[2px] text-xs flex items-center justify-between"
            >
              <div className="truncate mr-2">
                <div className="font-serif text-[11px] font-semibold text-ivory truncate">{item.category}</div>
                <div className="font-urdu-clean text-[10px] text-brass truncate leading-none">{item.urduCategory}</div>
              </div>
              <span className="font-mono text-brass-glow text-xs font-bold shrink-0">{item.activeCount}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Panel 3: Awaaz ki Lehar / Voice Waveform */}
      <div className="panel-console p-2.5 sm:p-3">
        <Waveform isListening={isListening} onVolumeChange={onVolumeChange} />
      </div>
    </aside>
  );
};
