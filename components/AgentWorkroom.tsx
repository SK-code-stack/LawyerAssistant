"use client";

import React from "react";
import { PlatformTarget, PostFormat } from "@/lib/agents";

interface AgentWorkroomProps {
  platform: PlatformTarget;
  format: PostFormat;
  contentStep: string;
  creativeStep: string;
  contentProgress: number;
  creativeProgress: number;
  activePlatform: "instagram" | "facebook";
  onCancel: () => void;
}

export const AgentWorkroom: React.FC<AgentWorkroomProps> = ({
  platform,
  format,
  contentStep,
  creativeStep,
  contentProgress,
  creativeProgress,
  activePlatform,
  onCancel,
}) => {
  const platformLabel =
    platform === "both"
      ? `Instagram aur Facebook (${activePlatform.toUpperCase()} faal)`
      : platform === "facebook"
      ? "Facebook Page"
      : "Instagram";

  return (
    <div className="w-full max-w-[620px] mx-auto panel-console p-3 bg-[#0D1526] border border-brass/55 shadow-[0_8px_32px_rgba(0,0,0,0.95)] animate-fadeIn">
      {/* Platform & Format Indicator */}
      <div className="flex items-center justify-between border-b border-brass/30 pb-2 mb-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-brass-glow animate-pulse" />
          <span className="font-sans text-[11px] tracking-widest uppercase text-brass font-bold">
            AGENT WORKROOM / ڈرافٹنگ و ڈیزائن
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-ivory px-2 py-0.5 border border-brass/40 bg-[#070B14] rounded-[2px] uppercase">
            {format.toUpperCase()} · {platformLabel}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="text-[10px] text-ivory-muted hover:text-brass text-sans uppercase tracking-wider"
          >
            [Ruk Jayein]
          </button>
        </div>
      </div>

      {/* Concurrent 2-Lane Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Lane 1: Content Agent */}
        <div className="p-2.5 bg-[#070B14] border border-brass/35 rounded-[2px] space-y-1.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[11px] font-sans font-bold text-brass uppercase">
              <span>CONTENT AGENT</span>
              <span className="font-mono text-ivory text-[10px]">{contentProgress}%</span>
            </div>
            <div className="text-[10px] font-urdu-clean text-ivory-muted">مضمون نگار کارکُن</div>
          </div>

          <div className="text-xs font-serif text-ivory leading-tight min-h-[32px] flex items-center">
            {contentStep || "Tashreeh shuru ho rahi hai…"}
          </div>

          {/* Progress bar */}
          <div className="w-full h-1 bg-[#0D1526] rounded-full overflow-hidden border border-brass/25">
            <div
              className="h-full bg-brass transition-all duration-300"
              style={{ width: `${contentProgress}%` }}
            />
          </div>
        </div>

        {/* Lane 2: Creative Agent */}
        <div className="p-2.5 bg-[#070B14] border border-brass/35 rounded-[2px] space-y-1.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[11px] font-sans font-bold text-brass-glow uppercase">
              <span>CREATIVE AGENT</span>
              <span className="font-mono text-ivory text-[10px]">{creativeProgress}%</span>
            </div>
            <div className="text-[10px] font-urdu-clean text-ivory-muted">ڈیزائن و کمپوزیشن</div>
          </div>

          <div className="text-xs font-serif text-ivory leading-tight min-h-[32px] flex items-center">
            {creativeStep || "Visual template set ho raha hai…"}
          </div>

          {/* Progress bar */}
          <div className="w-full h-1 bg-[#0D1526] rounded-full overflow-hidden border border-brass/25">
            <div
              className="h-full bg-brass-glow transition-all duration-300"
              style={{ width: `${creativeProgress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
