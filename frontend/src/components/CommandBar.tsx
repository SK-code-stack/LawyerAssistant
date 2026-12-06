import React, { useState } from 'react';
import { LanguageMode, OrbState } from '../types';
import { Mic, MicOff, Send, X, Globe, Sparkles } from 'lucide-react';
import { voiceService } from '../services/voiceStub';

interface CommandBarProps {
  orbState: OrbState;
  languageMode: LanguageMode;
  hasActiveJob?: boolean;
  onLanguageChange: (mode: LanguageMode) => void;
  onStartListening: () => void;
  onSubmitListening: () => void;
  onCancelListening: () => void;
  onSubmitTextCommand: (text: string) => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  orbState,
  languageMode,
  hasActiveJob = false,
  onLanguageChange,
  onStartListening,
  onSubmitListening,
  onCancelListening,
  onSubmitTextCommand,
}) => {
  const [textInput, setTextInput] = useState('');

  const isListening = orbState === 'listening';
  const isBusy = orbState === 'thinking' || orbState === 'working';

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || isBusy) return;
    onSubmitTextCommand(textInput.trim());
    setTextInput('');
  };

  const handleChipClick = (promptText: string) => {
    if (isBusy) return;
    onSubmitTextCommand(promptText);
  };

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-30 bg-[#0A1020]/90 backdrop-blur-xl border-t border-white/[0.08] p-2.5 sm:p-3.5 select-none">
      <div className="max-w-3xl mx-auto space-y-2">
        {/* Quick Voice / Typed Prompt Chips for effortless testing */}
        {/* Quick Voice / Typed Prompt Chips for effortless testing */}
        {!isListening && orbState === 'idle' && !hasActiveJob && (
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar text-[11px]">
            <span className="text-[#9AA4B8] font-medium flex items-center space-x-1 shrink-0">
              <Sparkles className="w-3 h-3 text-[#C8A24A]" />
              <span className="hidden xs:inline">Suggested:</span>
            </span>
            {[
              { text: 'Instagram aur Facebook dono pe aik reel banao khula pe', isUrdu: false },
              { text: 'انسٹاگرام اور فیس بک پر خلع کے بارے میں ریل بنائیں', isUrdu: true },
              { text: 'Child custody guidelines awareness post on Facebook', isUrdu: false },
              { text: 'حق مہر اور نان نفقہ پر فیس بک کے لیے آگاہی پوسٹ', isUrdu: true },
            ].map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleChipClick(chip.text)}
                dir={chip.isUrdu ? 'rtl' : 'ltr'}
                className={`px-2.5 py-1 rounded-full bg-[#16223A] border border-white/[0.06] hover:border-[#C8A24A]/40 text-[#9AA4B8] hover:text-[#F3EEE3] transition-colors whitespace-nowrap text-left ${
                  chip.isUrdu ? 'font-serif text-[#DFBE6E]' : ''
                }`}
              >
                &ldquo;{chip.text}&rdquo;
              </button>
            ))}
          </div>
        )}

        {/* Spoken quick chips when listening */}
        {isListening && (
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 no-scrollbar text-[11px]">
            <span className="text-[#E0A93B] font-medium flex items-center space-x-1 shrink-0">
              <Mic className="w-3 h-3 text-[#E0A93B] animate-pulse" />
              <span>Tap phrase:</span>
            </span>
            {[
              { text: 'Instagram aur Facebook dono pe aik reel banao khula pe', isUrdu: false },
              { text: 'انسٹاگرام اور فیس بک پر خلع کے بارے میں ریل بنائیں', isUrdu: true },
              { text: 'Child custody awareness post on Facebook', isUrdu: false },
              { text: 'طلاق تفویض اور کلوز 18 پر آگاہی پوسٹ', isUrdu: true },
            ].map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  voiceService.setTranscript(chip.text);
                }}
                dir={chip.isUrdu ? 'rtl' : 'ltr'}
                className={`px-2.5 py-1 rounded-full bg-[#16223A] border border-[#E0A93B]/40 hover:border-[#C8A24A] text-[#DFBE6E] hover:text-[#F3EEE3] transition-colors whitespace-nowrap text-left ${
                  chip.isUrdu ? 'font-serif' : ''
                }`}
              >
                &ldquo;{chip.text}&rdquo;
              </button>
            ))}
          </div>
        )}

        {/* Main Controls Row */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Language Mode Selector Dropdown/Toggle */}
          <div className="relative shrink-0">
            <div className="flex items-center bg-[#111A2E] border border-white/[0.08] rounded-xl p-1 text-xs">
              <Globe className="w-3.5 h-3.5 text-[#C8A24A] ml-2 mr-1 hidden sm:inline" />
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'urdu', label: 'اردو' },
                  { id: 'english', label: 'EN' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onLanguageChange(mode.id)}
                  title={mode.id === 'urdu' ? 'Urdu Voice Recognition (ur-PK)' : mode.id === 'english' ? 'English Voice Recognition' : 'Auto Detect'}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    languageMode === mode.id
                      ? 'bg-[#16223A] text-[#C8A24A] font-semibold border border-[#C8A24A]/30'
                      : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text Input Field */}
          <form onSubmit={handleTextSubmit} className="flex-1 relative">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={isListening || isBusy}
              placeholder={
                isListening
                  ? 'Listening... tap gold mic or orb when finished'
                  : 'Type command in English or اردو...'
              }
              className="w-full bg-[#111A2E] border border-white/[0.08] focus:border-[#C8A24A]/60 rounded-xl px-4 py-3 text-xs sm:text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:ring-1 focus:ring-[#C8A24A]/30 transition-all disabled:opacity-60 pr-10"
            />
            {textInput.trim() && (
              <button
                type="submit"
                aria-label="Submit command"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#C8A24A] hover:bg-white/5 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Large Thumb-Reachable Primary Action Button (Min 48px target) */}
          <div className="flex items-center space-x-1.5 shrink-0">
            {isListening ? (
              <>
                {/* Cancel Listening Button */}
                <button
                  type="button"
                  onClick={onCancelListening}
                  aria-label="Cancel voice recording"
                  className="w-12 h-12 rounded-xl bg-[#16223A] border border-white/10 hover:border-red-400/40 text-[#9AA4B8] hover:text-red-400 flex items-center justify-center transition-all focus:outline-none"
                  title="Discard recording"
                >
                  <X className="w-5 h-5" />
                </button>

                {/* Deliberate Stop & Submit Mic Button */}
                <button
                  type="button"
                  onClick={onSubmitListening}
                  aria-label="Submit recorded command"
                  className="w-12 h-12 rounded-xl bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] flex items-center justify-center shadow-[0_0_20px_rgba(200,162,74,0.4)] transition-all animate-pulse focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
                  title="Tap when finished speaking to submit"
                >
                  <Send className="w-5 h-5" />
                </button>
              </>
            ) : textInput.trim() ? (
              /* When user typed text, big button becomes gold SEND */
              <button
                type="button"
                onClick={handleTextSubmit}
                disabled={isBusy}
                aria-label="Submit typed command"
                className="w-12 h-12 rounded-xl bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] flex items-center justify-center shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all font-semibold focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
                title="Send command"
              >
                <Send className="w-5 h-5" />
              </button>
            ) : (
              /* Idle state: primary mic button */
              <button
                type="button"
                onClick={onStartListening}
                disabled={isBusy}
                aria-label="Start voice command recording"
                className="w-12 h-12 rounded-xl bg-[#16223A] border border-[#C8A24A]/40 hover:border-[#C8A24A] text-[#C8A24A] hover:bg-[#C8A24A]/10 flex items-center justify-center shadow-[0_0_15px_rgba(200,162,74,0.15)] transition-all disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
                title="Tap to speak"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
