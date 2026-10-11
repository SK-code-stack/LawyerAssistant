"use client";

import React, { useState } from "react";

interface PatientTranscriptBoxProps {
  originalUrdu: string;
  romanUrdu: string;
  silenceState: "normal" | "patient" | "prompt";
  onSend: (text: string) => void;
  onContinueSpeaking: () => void;
  onCancel: () => void;
  isProcessing: boolean;
}

export const PatientTranscriptBox: React.FC<PatientTranscriptBoxProps> = ({
  originalUrdu,
  romanUrdu,
  silenceState,
  onSend,
  onContinueSpeaking,
  onCancel,
  isProcessing,
}) => {
  const [editableUrdu, setEditableUrdu] = useState<string>(originalUrdu);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  React.useEffect(() => {
    setEditableUrdu(originalUrdu);
  }, [originalUrdu]);

  if (!originalUrdu && !romanUrdu && silenceState === "normal") return null;

  return (
    <div className="w-full max-w-[620px] mx-auto panel-console p-2.5 sm:p-3 bg-[#0D1526] border border-brass/55 shadow-[0_8px_30px_rgba(0,0,0,0.95)] animate-fadeIn">
      {/* Header with silence state indicator */}
      <div className="flex items-center justify-between border-b border-brass/30 pb-1.5 mb-1.5 text-xs">
        <span className="font-sans text-[11px] tracking-widest uppercase text-brass font-bold">
          {silenceState === "prompt"
            ? "MUKAMMAL HO GAYA? / CONFIRMATION"
            : silenceState === "patient"
            ? "INTEZAR / LISTENING PATIENTLY"
            : "LIVE RECOGNITION / اصل الفاظ"}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="text-[10px] font-sans text-ivory-muted hover:text-oxblood transition-colors uppercase"
          >
            [Ruk Jayein / Cancel]
          </button>
        </div>
      </div>

      {/* Recognized text preview (truncated to fit zero-scroll viewport) */}
      <div className="mb-2">
        {isEditing ? (
          <textarea
            value={editableUrdu}
            onChange={(e) => setEditableUrdu(e.target.value)}
            rows={2}
            dir="rtl"
            className="w-full p-2 bg-[#070B14] border border-brass text-ivory font-urdu-clean text-base focus:outline-none rounded-[2px]"
          />
        ) : (
          <div
            dir="rtl"
            className="p-2 bg-[#070B14] border border-brass/35 rounded-[2px] font-urdu-clean text-base sm:text-lg text-ivory line-clamp-2"
          >
            {editableUrdu || "Sun raha hoon…"}
          </div>
        )}

        {romanUrdu && !isEditing && (
          <div className="text-[11px] font-serif italic text-ivory-muted truncate mt-1">
            "{romanUrdu}"
          </div>
        )}
      </div>

      {/* Silence Prompt Dialog if paused > 10s */}
      {silenceState === "prompt" ? (
        <div className="p-2.5 bg-[#070B14] border border-brass/50 rounded-[2px] space-y-2">
          <div className="text-xs text-brass-glow text-center font-serif">
            Kya aap ki baat mukammal ho gayi? / Is that all?
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSend(editableUrdu || originalUrdu)}
              className="min-h-[44px] bg-[#C9A24B] hover:bg-[#E8C979] text-[#070B14] font-serif font-bold text-xs uppercase tracking-wider rounded-[2px]"
            >
              Haan, Bhejein
            </button>
            <button
              type="button"
              onClick={onContinueSpeaking}
              className="min-h-[44px] bg-[#0D1526] hover:bg-brass/20 text-ivory border border-brass/40 font-serif font-medium text-xs uppercase tracking-wider rounded-[2px]"
            >
              Nahi, Aur Boliye
            </button>
          </div>
        </div>
      ) : (
        /* Action buttons during active listening */
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="text-[11px] font-serif text-ivory-muted hover:text-ivory underline decoration-brass/40 uppercase"
          >
            {isEditing ? "Done" : "Tashheeh (Edit)"}
          </button>

          <button
            type="button"
            onClick={() => onSend(editableUrdu || originalUrdu)}
            disabled={isProcessing || !originalUrdu.trim()}
            className="min-h-[42px] px-5 py-1.5 bg-[#C9A24B] hover:bg-[#E8C979] text-[#070B14] font-serif font-bold text-xs uppercase tracking-wider rounded-[2px] disabled:opacity-40"
          >
            Mukammal / Bhejein
          </button>
        </div>
      )}
    </div>
  );
};
