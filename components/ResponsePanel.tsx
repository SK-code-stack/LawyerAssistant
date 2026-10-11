"use client";

import React, { useState } from "react";
import { ChatMessage } from "@/lib/types";

interface ResponsePanelProps {
  latestMessage?: ChatMessage;
  messages?: ChatMessage[];
  voiceNote?: string;
}

export const ResponsePanel: React.FC<ResponsePanelProps> = ({ latestMessage, messages, voiceNote }) => {
  const [showModal, setShowModal] = useState(false);

  const displayMessage =
    latestMessage || (messages && messages.length > 0 ? messages[messages.length - 1] : undefined);

  if (!displayMessage) return null;

  const isUrdu = /[\u0600-\u06FF]/.test(displayMessage.text);

  return (
    <>
      <div className="w-full max-w-[620px] mx-auto my-1.5 panel-console p-3 bg-[#0D1526] border border-brass/50 shadow-[0_6px_24px_rgba(0,0,0,0.95)]">
        <div className="flex items-center justify-between border-b border-brass/30 pb-1 mb-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brass-glow animate-pulse" />
            <span className="font-sans text-[11px] tracking-widest uppercase text-brass font-bold">
              JAWAB-E-CHAMBERS
            </span>
          </div>
          <div className="flex items-center gap-2">
            {voiceNote && (
              <span className="text-[10px] text-brass-glow italic font-serif">
                {voiceNote}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="text-[10px] font-sans text-ivory-muted hover:text-brass-glow uppercase tracking-wider"
            >
              [Poora Jawab]
            </button>
          </div>
        </div>

        {/* Display max 5 lines with line-clamp to enforce zero scroll */}
        <div
          dir={isUrdu ? "rtl" : "ltr"}
          className={`${
            isUrdu ? "font-urdu-clean text-[15px]" : "font-serif text-[14px]"
          } text-ivory line-clamp-5 leading-relaxed overflow-hidden font-medium`}
        >
          {displayMessage.text}
          {displayMessage.isStreaming && (
            <span className="inline-block w-1.5 h-3 ml-1 bg-brass animate-pulse align-middle" />
          )}
        </div>
      </div>

      {/* Full Modal View if user clicks 'Poora Jawab' */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="panel-console max-w-xl w-full p-5 bg-[#0D1526] border border-brass shadow-[0_12px_40px_rgba(0,0,0,0.95)] space-y-3">
            <div className="flex items-center justify-between border-b border-brass/30 pb-2">
              <span className="font-sans text-xs tracking-widest uppercase text-brass font-bold">
                MUKAMMAL JAWAB-E-CHAMBERS
              </span>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs font-sans text-ivory-muted hover:text-brass uppercase"
              >
                [Band Karein]
              </button>
            </div>
            <div
              dir={isUrdu ? "rtl" : "ltr"}
              className={`${
                isUrdu ? "font-urdu-clean text-lg" : "font-serif text-base"
              } text-ivory max-h-[60vh] overflow-y-auto pr-2 whitespace-pre-line leading-relaxed`}
            >
              {displayMessage.text}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
