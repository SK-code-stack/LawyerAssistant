"use client";

import React, { useState } from "react";
import { LanguageMode } from "@/lib/types";

interface DockProps {
  isListening: boolean;
  onToggleMic: () => void;
  onSubmitText: (text: string) => void;
  languageMode: LanguageMode;
  onChangeLanguage: (mode: LanguageMode) => void;
  audioSpeechEnabled: boolean;
  onToggleSpeech: () => void;
  isLoading: boolean;
}

export const Dock: React.FC<DockProps> = ({
  isListening,
  onToggleMic,
  onSubmitText,
  languageMode,
  onChangeLanguage,
  audioSpeechEnabled,
  onToggleSpeech,
  isLoading,
}) => {
  const [inputText, setInputText] = useState("");

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isLoading) return;
    onSubmitText(inputText.trim());
    setInputText("");
  };

  const cycleLanguage = () => {
    const modes: LanguageMode[] = ["auto", "ur-PK", "roman", "en-IN"];
    const currentIndex = modes.indexOf(languageMode);
    const nextIndex = (currentIndex + 1) % modes.length;
    onChangeLanguage(modes[nextIndex]);
  };

  const getLanguageLabel = (mode: LanguageMode) => {
    switch (mode) {
      case "auto":
        return "Auto";
      case "ur-PK":
        return "اردو";
      case "roman":
        return "Roman";
      case "en-IN":
        return "English";
    }
  };

  return (
    <footer className="w-full pb-3 pt-2 select-none">
      <div className="max-w-[1240px] mx-auto px-4">
        <div className="panel-console p-2 sm:p-2.5 rounded-[3px] flex flex-col md:flex-row items-stretch md:items-center gap-2.5 bg-[#0D1526] border border-brass/50 shadow-[0_6px_30px_rgba(0,0,0,0.9)]">
          {/* 1. Large Clearly Labelled Mic Button */}
          <button
            type="button"
            onClick={onToggleMic}
            disabled={isLoading}
            aria-label={isListening ? "Ruk jayein" : "Bol kar likhwayein"}
            className={`min-h-[52px] px-6 py-2.5 rounded-[2px] text-sm sm:text-base font-serif font-bold tracking-wide flex items-center justify-center gap-2.5 border transition-all duration-200 shrink-0 ${
              isListening
                ? "bg-[#8B2A31] text-[#F1EBDD] border-red-500/60 shadow-[0_0_15px_rgba(139,42,49,0.7)]"
                : "bg-[#070B14] hover:bg-[#0A101D] text-[#C9A24B] border-brass hover:border-brass-glow hover:shadow-[0_0_15px_rgba(201,162,75,0.25)]"
            } ${isLoading ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isListening ? "bg-[#F1EBDD] animate-ping" : "bg-[#C9A24B]"
              }`}
            />
            <span className="uppercase tracking-wider">
              {isListening ? "Rukiye (Stop)" : "Bol kar likhwayein"}
            </span>
          </button>

          {/* 2. Text Input & 3. Bhejein / Send Button */}
          <form onSubmit={handleFormSubmit} className="flex-1 flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Yahan apna hukum likhein… (English, اردو ya Roman Urdu)"
              disabled={isLoading}
              className="w-full min-h-[52px] px-4 py-2 bg-[#0D1526] border border-brass/50 text-[#F1EBDD] placeholder:text-[#B8AE98]/65 rounded-[2px] text-sm sm:text-base font-body focus:border-[#C9A24B] focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              className="min-h-[52px] px-7 py-2 bg-[#C9A24B] hover:bg-[#E8C979] text-[#070B14] font-serif font-bold text-base tracking-wider uppercase rounded-[2px] transition-all shrink-0 border border-brass-dark disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Bhejein
            </button>
          </form>

          {/* 4. Language Selector & 5. Awaaz On/Off Controls */}
          <div className="flex items-center gap-2 shrink-0 justify-between md:justify-start pt-1 md:pt-0 border-t md:border-t-0 border-brass/25">
            {/* Language Selector: Auto | اردو | Roman | English */}
            <button
              type="button"
              onClick={cycleLanguage}
              title="Zubaan tabdeel karein (Switch language)"
              className="min-h-[52px] px-4 py-1.5 border border-brass/40 hover:border-brass bg-[#070B14] text-xs font-sans tracking-wider uppercase text-[#B8AE98] hover:text-[#C9A24B] transition-colors rounded-[2px] flex flex-col justify-center items-center"
            >
              <span className="text-[10px] text-ivory-faint block">Zubaan:</span>
              <span className="font-bold text-[#C9A24B]">{getLanguageLabel(languageMode)}</span>
            </button>

            {/* Awaaz On/Off Toggle */}
            <button
              type="button"
              onClick={onToggleSpeech}
              title="Awaaz on ya off karein"
              className={`min-h-[52px] px-4 py-1.5 border rounded-[2px] text-xs font-sans tracking-wider uppercase transition-colors flex flex-col justify-center items-center ${
                audioSpeechEnabled
                  ? "border-brass bg-[#070B14] text-brass-glow"
                  : "border-brass/35 bg-[#070B14] text-ivory-muted"
              }`}
            >
              <span className="text-[10px] text-ivory-faint block">Awaaz:</span>
              <span className="font-bold">{audioSpeechEnabled ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
