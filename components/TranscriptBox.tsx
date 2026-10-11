"use client";

import React, { useState } from "react";

interface TranscriptBoxProps {
  originalUrdu: string;
  romanUrdu: string;
  onSend: (text: string) => void;
  onReset: () => void;
  isProcessing: boolean;
}

export const TranscriptBox: React.FC<TranscriptBoxProps> = ({
  originalUrdu,
  romanUrdu,
  onSend,
  onReset,
  isProcessing,
}) => {
  const [editableUrdu, setEditableUrdu] = useState<string>(originalUrdu);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  React.useEffect(() => {
    setEditableUrdu(originalUrdu);
  }, [originalUrdu]);

  if (!originalUrdu && !romanUrdu) return null;

  return (
    <div className="w-full max-w-[640px] mx-auto my-2 panel-console p-3 sm:p-4 bg-[#0D1526] border border-brass/50 shadow-[0_8px_30px_rgba(0,0,0,0.95)]">
      <div className="flex items-center justify-between border-b border-brass/30 pb-2 mb-2 text-xs">
        <span className="font-sans text-[11px] tracking-widest uppercase text-brass font-bold">
          DARYAFT-SHUDA HUKM / RECOGNITION
        </span>
        <button
          type="button"
          onClick={onReset}
          className="text-[11px] font-sans text-ivory-muted hover:text-brass-glow transition-colors uppercase tracking-wider"
        >
          Dobara Boliye / Reset
        </button>
      </div>

      {/* Urdu Script Recognised (Nastaliq, RTL) */}
      <div className="mb-2">
        <div className="text-[10px] font-sans tracking-wider uppercase text-ivory-muted mb-1 font-semibold">
          URDU SCRIPT (اصل آواز):
        </div>
        {isEditing ? (
          <textarea
            value={editableUrdu}
            onChange={(e) => setEditableUrdu(e.target.value)}
            rows={2}
            dir="rtl"
            className="w-full p-2 bg-[#070B14] border border-brass text-[#F1EBDD] font-urdu-clean text-lg focus:outline-none rounded-[2px]"
          />
        ) : (
          <div
            dir="rtl"
            className="p-3 bg-[#070B14] border border-brass/35 rounded-[2px] font-urdu-clean text-lg sm:text-xl text-[#F1EBDD]"
          >
            {editableUrdu}
          </div>
        )}
      </div>

      {/* Transliterated Roman Urdu */}
      {romanUrdu && (
        <div className="mb-3">
          <div className="text-[10px] font-sans tracking-wider uppercase text-brass mb-1 font-semibold">
            ROMAN URDU CONVERSION:
          </div>
          <div className="p-2.5 bg-[#070B14] border border-brass/25 rounded-[2px] font-serif italic text-sm text-[#F1EBDD]">
            "{romanUrdu}"
          </div>
        </div>
      )}

      {/* Action Controls */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => setIsEditing(!isEditing)}
          className="text-xs font-serif text-[#B8AE98] hover:text-[#F1EBDD] underline decoration-brass/40 uppercase tracking-wider"
        >
          {isEditing ? "Tarmeem Mukammal (Done)" : "Tashheeh Karein (Edit)"}
        </button>

        <button
          type="button"
          onClick={() => onSend(editableUrdu || originalUrdu)}
          disabled={isProcessing}
          className="min-h-[44px] px-6 py-2 bg-[#C9A24B] hover:bg-[#E8C979] text-[#070B14] font-serif font-bold text-sm tracking-wider uppercase rounded-[2px] border border-brass-dark transition-all disabled:opacity-50"
        >
          {isProcessing ? "Tayyari jari hai…" : "Bhejein (Send)"}
        </button>
      </div>
    </div>
  );
};
