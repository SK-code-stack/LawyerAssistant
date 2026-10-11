"use client";

import React, { useState } from "react";
import { InstagramDraft, RegisterEntry } from "@/lib/types";
import { CHAMBERS_CONFIG } from "@/config";
import { publishPost } from "@/lib/social";

interface RightPanelsProps {
  instagramDraft: InstagramDraft;
  registerEntries: RegisterEntry[];
  onApproveDraft?: () => void;
  onModifyDraft?: () => void;
}

export const RightPanels: React.FC<RightPanelsProps> = ({
  instagramDraft,
  registerEntries,
  onApproveDraft,
  onModifyDraft,
}) => {
  const [publishMessage, setPublishMessage] = useState<string>("");
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [draftStatus, setDraftStatus] = useState<"pending" | "approved" | "modifying">("pending");

  const handlePublishClick = async () => {
    setIsPublishing(true);
    setPublishMessage("");
    const res = await publishPost(instagramDraft);
    setIsPublishing(false);
    setPublishMessage(res.message);
    setTimeout(() => setPublishMessage(""), 5000);
  };

  const handleApprove = () => {
    setDraftStatus("approved");
    setPublishMessage("Manzoor Shuda: Draft schedule list mein shamil kar diya gaya hai.");
    if (onApproveDraft) onApproveDraft();
    setTimeout(() => setPublishMessage(""), 5000);
  };

  const handleModify = () => {
    setDraftStatus("modifying");
    setPublishMessage("Tabdeeli mode faal hai: Mic par nayi hidayat bolein.");
    if (onModifyDraft) onModifyDraft();
    setTimeout(() => setPublishMessage(""), 5000);
  };

  const getStatusBadge = (status: RegisterEntry["status"]) => {
    switch (status) {
      case "Published":
        return "text-brass-glow border-brass/60 bg-brass/15";
      case "Scheduled":
        return "text-ivory border-brass/40 bg-[#070B14]";
      case "Drafted":
      case "Awaiting Approval":
        return "text-brass border-brass/50 bg-brass/10";
      default:
        return "text-ivory-muted border-brass/30 bg-[#070B14]";
    }
  };

  // Clamped strictly to max 4 rows to prevent any vertical scrollbars
  const displayedEntries = registerEntries.slice(0, 4);

  return (
    <aside className="w-full flex flex-col justify-between h-full gap-2 overflow-hidden">
      {/* Panel 1: Instagram / Social Draft */}
      <div className="panel-console p-2.5 sm:p-3 flex-shrink-0">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1.5 mb-2">
          <div>
            <div className="text-[10px] font-sans tracking-[0.2em] text-brass uppercase font-semibold">
              INSTAGRAM: NEXT POST DRAFT
            </div>
            <h3 className="font-display text-sm sm:text-base text-ivory tracking-wide font-medium">
              Nashriyat-e-Chambers{" "}
              <span className="font-urdu-clean text-xs text-ivory-muted mr-1">/ انسٹاگرام ڈرافٹ</span>
            </h3>
          </div>
          <span className="text-[9px] font-sans tracking-wider px-1.5 py-0.5 border border-brass/40 text-brass-glow bg-[#070B14] rounded-[2px] uppercase font-semibold">
            Jald Faal
          </span>
        </div>

        {/* Post Mock Frame */}
        <div className="p-2 bg-[#070B14] border border-brass/30 rounded-[2px] space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-[10px] font-serif text-ivory-muted">
            <span className="font-semibold text-ivory">@advocate_ranashujha</span>
            <span className="text-[10px] text-brass font-medium">{instagramDraft.scheduledTime}</span>
          </div>

          <div className="p-2 bg-[#0D1526] border border-brass/20 rounded-[2px] font-serif text-[11px] leading-snug text-ivory line-clamp-3 whitespace-pre-line">
            {instagramDraft.caption}
          </div>

          {/* Action Row: Manzoor Hai & Tabdeeli Karein */}
          <div className="flex items-center justify-between pt-1 border-t border-brass/20 gap-1.5">
            <span className="text-[9px] text-ivory-muted italic font-serif truncate">
              {draftStatus === "approved" ? "Manzoor Shuda ✓" : "Bar compliant · 4:5"}
            </span>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={handleModify}
                className="px-2 py-0.5 text-[10px] font-serif border border-brass/40 hover:border-brass bg-[#070B14] text-ivory hover:text-brass rounded-[2px] transition-colors"
                title="Tabdeeli Karein"
              >
                Tabdeeli
              </button>
              <button
                type="button"
                onClick={handleApprove}
                className="px-2 py-0.5 text-[10px] font-serif font-bold border border-brass bg-brass text-[#070B14] hover:bg-brass-glow rounded-[2px] transition-colors"
                title="Manzoor Hai"
              >
                Manzoor Hai
              </button>
            </div>
          </div>
        </div>

        {publishMessage && (
          <div className="mt-1 text-[10px] font-serif italic text-brass-glow px-2 py-1 border border-brass/30 bg-[#070B14] rounded-[2px] truncate">
            {publishMessage}
          </div>
        )}
      </div>

      {/* Panel 2: Hukm ka Register / Register of Instructions (Strictly 4 Rows max) */}
      <div className="panel-console p-2.5 sm:p-3 flex-shrink-0">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1.5 mb-1.5">
          <div>
            <div className="text-[10px] font-sans tracking-[0.2em] text-brass uppercase font-semibold">
              LEDGER TABLE
            </div>
            <h3 className="font-display text-sm sm:text-base text-ivory tracking-wide font-medium">
              Hukm ka Register{" "}
              <span className="font-urdu-clean text-xs text-ivory-muted mr-1">/ رجسٹر احکامات</span>
            </h3>
          </div>
          <span className="text-[10px] font-mono text-brass font-semibold">{displayedEntries.length} Records</span>
        </div>

        {/* Ledger Table - No inner scroll */}
        <div className="overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-brass/25 text-[9px] font-sans tracking-widest text-ivory-muted uppercase">
                <th className="py-1 px-1 font-semibold w-8">No.</th>
                <th className="py-1 px-1 font-semibold">Instruction</th>
                <th className="py-1 px-1 font-semibold w-20">Status</th>
                <th className="py-1 px-1 text-right font-semibold w-12">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brass/15 text-ivory font-serif">
              {displayedEntries.map((row) => (
                <tr key={row.id} className="hover:bg-brass/5 transition-colors">
                  <td className="py-1 px-1 font-mono text-brass text-[10px]">{row.serialNumber}</td>
                  <td className="py-1 px-1 text-ivory text-[10px] truncate max-w-[130px]" title={row.instruction}>
                    {row.instruction}
                  </td>
                  <td className="py-1 px-1">
                    <span className={`text-[8px] font-sans uppercase px-1 py-0.2 border rounded-[2px] inline-block ${getStatusBadge(row.status)}`}>
                      {row.status}
                    </span>
                  </td>
                  <td className="py-1 px-1 text-right font-mono text-ivory-muted text-[10px]">{row.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Panel 3: Adaab-e-Pesha / Professional Conduct */}
      <div className="panel-console p-2.5 sm:p-3 flex-shrink-0">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1 mb-1.5">
          <div className="text-[10px] font-sans tracking-[0.2em] text-brass uppercase font-semibold">
            ADAAB-E-PESHA
          </div>
          <span className="font-urdu-clean text-xs text-brass font-medium">آدابِ وکالت</span>
        </div>
        <p className="text-[10px] font-serif leading-snug text-ivory-muted line-clamp-3">
          {CHAMBERS_CONFIG.professionalConduct.body}
        </p>
      </div>
    </aside>
  );
};
