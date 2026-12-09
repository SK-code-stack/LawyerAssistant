import React, { useState, useRef, useEffect } from 'react';
import { LanguageMode, OrbState } from '../types';
import { Mic, Send, X, Globe, Sparkles, Plus, Upload, Film, Image as ImageIcon } from 'lucide-react';
import { voiceService } from '../services/voiceStub';

interface CommandBarProps {
  orbState: OrbState;
  languageMode: LanguageMode;
  hasActiveJob?: boolean;
  textInput: string;
  onTextInputChange: (val: string) => void;
  selectedFile: File | null;
  onSelectFile: (file: File | null) => void;
  onLanguageChange: (mode: LanguageMode) => void;
  onStartListening: () => void;
  onSubmitListening: () => void;
  onCancelListening: () => void;
  onSubmitTextCommand: (text: string, mediaFile?: File | null) => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  orbState,
  languageMode,
  hasActiveJob = false,
  textInput,
  onTextInputChange,
  selectedFile,
  onSelectFile,
  onLanguageChange,
  onStartListening,
  onSubmitListening,
  onCancelListening,
  onSubmitTextCommand,
}) => {
  const [showDropBox, setShowDropBox] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasText = textInput.trim().length > 0;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxH = Math.floor(window.innerHeight * 0.5);
    el.style.height = `${Math.min(el.scrollHeight, maxH)}px`;
  }, [textInput]);

  const isListening = orbState === 'listening';
  const isBusy = orbState === 'thinking' || orbState === 'working';

  const handleFileSelect = (file: File | null | undefined) => {
    if (!file) return;
    onSelectFile(file);
    setShowDropBox(false);
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!textInput.trim() && !selectedFile) || isBusy) return;
    const prompt = textInput.trim() || `Create caption and hashtags for ${selectedFile?.name || 'uploaded media'}`;
    onSubmitTextCommand(prompt, selectedFile);
    onTextInputChange('');
    onSelectFile(null);
    setShowDropBox(false);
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

        {/* Drop Box Modal/Popover for User Media Upload (Does NOT count toward AI daily limit) */}
        {showDropBox && !isBusy && (
          <div className="mb-2.5 p-3.5 rounded-2xl bg-[#111A2E] border border-[#C8A24A]/40 shadow-[0_12px_35px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#DFBE6E]">
                Upload Your Own Video or Image (0 AI Video Quota Used)
              </span>
              <button
                type="button"
                onClick={() => setShowDropBox(false)}
                className="p-1 rounded-lg text-[#9AA4B8] hover:text-[#F3EEE3]"
                aria-label="Close upload drop box"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFileSelect(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#C8A24A] bg-[#C8A24A]/10'
                  : 'border-white/15 hover:border-[#C8A24A]/60 bg-[#0A1020]/70'
              }`}
            >
              <Upload className="w-6 h-6 text-[#C8A24A] mx-auto mb-1.5" />
              <p className="text-xs text-[#F3EEE3] font-medium">
                Drop your video or image here, or tap to browse
              </p>
              <p className="text-[11px] text-[#9AA4B8] mt-0.5">
                Supports MP4, MOV, WebM, JPG, PNG · AI generates caption &amp; hashtags only
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,image/*"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </div>
          </div>
        )}

        {/* Selected Custom Media Chip */}
        {selectedFile && (
          <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#16223A] border border-[#3FB68B]/40 text-xs">
            <div className="flex items-center space-x-2 min-w-0">
              {selectedFile.type.startsWith('video/') ? (
                <Film className="w-3.5 h-3.5 text-[#3FB68B] shrink-0" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 text-[#3FB68B] shrink-0" />
              )}
              <span className="text-[#F3EEE3] font-medium truncate">{selectedFile.name}</span>
              <span className="text-[10px] text-[#3FB68B] shrink-0 hidden sm:inline">
                (Caption &amp; Hashtags Only · 0 AI Quota)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectFile(null)}
              className="text-[#9AA4B8] hover:text-rose-400 p-0.5 shrink-0"
              aria-label="Remove attached media"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Expanded Prompt Box (grows up to 80vw wide and 50dvh tall, scrollable) */}
        {hasText && !isListening && (
          <div className="w-full max-w-[80vw] mx-auto mb-2.5">
            <div className="bg-[#111A2E] border border-[#C8A24A]/40 rounded-2xl p-2.5 sm:p-3 shadow-[0_10px_30px_rgba(0,0,0,0.55)]">
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8A24A]">
                  Your Prompt (Editable)
                </span>
                <button
                  type="button"
                  onClick={() => onTextInputChange('')}
                  className="text-[11px] text-[#9AA4B8] hover:text-rose-400"
                >
                  Clear
                </button>
              </div>
              <textarea
                ref={textareaRef}
                value={textInput}
                onChange={(e) => onTextInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleTextSubmit(e);
                  }
                }}
                disabled={isBusy}
                rows={2}
                placeholder={
                  selectedFile
                    ? 'Describe your video/image for caption & hashtags...'
                    : 'Type command in English or اردو...'
                }
                className="w-full bg-[#0A1020] border border-white/[0.08] focus:border-[#C8A24A]/60 rounded-xl px-3.5 py-2.5 text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:ring-1 focus:ring-[#C8A24A]/30 resize-none max-h-[50dvh] overflow-y-auto leading-relaxed"
              />
            </div>
          </div>
        )}

        {/* Main Controls Row */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* + Button to open Media Upload Drop Box */}
          <button
            type="button"
            disabled={isListening || isBusy}
            onClick={() => setShowDropBox((prev) => !prev)}
            title="Upload your own video or image (does not count toward daily limit)"
            aria-label="Upload custom media"
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 transition-all disabled:opacity-40 ${
              showDropBox || selectedFile
                ? 'bg-[#16223A] border-[#C8A24A] text-[#C8A24A]'
                : 'bg-[#111A2E] border-white/[0.08] text-[#9AA4B8] hover:text-[#C8A24A] hover:border-[#C8A24A]/40'
            }`}
          >
            <Plus className="w-5 h-5" />
          </button>
          {/* Compact Language Mode Dropdown */}
          <div className="relative shrink-0">
            <select
              value={languageMode}
              onChange={(e) => onLanguageChange(e.target.value as LanguageMode)}
              disabled={isListening || isBusy}
              aria-label="Voice recognition language"
              title="Voice recognition language"
              className="bg-[#111A2E] border border-white/[0.08] focus:border-[#C8A24A]/60 text-[#C8A24A] text-[11px] font-semibold rounded-xl px-2 py-2.5 sm:px-2.5 focus:outline-none cursor-pointer disabled:opacity-50"
            >
              <option value="auto">Auto</option>
              <option value="urdu">اردو</option>
              <option value="english">EN</option>
            </select>
          </div>

          {/* Text Input Field (Compact when empty; expands above up to 80vw x 50dvh when typing/spoken) */}
          <form onSubmit={handleTextSubmit} className="flex-1 relative">
            <input
              type="text"
              value={hasText ? '' : textInput}
              onChange={(e) => onTextInputChange(e.target.value)}
              disabled={isListening || isBusy}
              placeholder={
                isListening
                  ? 'Listening... tap green button when finished'
                  : hasText
                  ? 'Editing prompt above · tap Send when ready'
                  : selectedFile
                  ? 'Describe your video/image for caption & hashtags...'
                  : 'Type command in English or اردو...'
              }
              className="w-full bg-[#111A2E] border border-white/[0.08] focus:border-[#C8A24A]/60 rounded-xl px-4 py-3 text-xs sm:text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:ring-1 focus:ring-[#C8A24A]/30 transition-all disabled:opacity-60"
            />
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

                {/* Deliberate Stop & Preview Voice Prompt Button */}
                <button
                  type="button"
                  onClick={onSubmitListening}
                  aria-label="Preview recorded prompt"
                  className="w-12 h-12 rounded-xl bg-[#3FB68B] text-[#0A1020] hover:bg-[#5eead4] flex items-center justify-center shadow-[0_0_20px_rgba(63,182,139,0.4)] transition-all animate-pulse focus:outline-none focus:ring-2 focus:ring-[#3FB68B]"
                  title="Stop & review prompt before continuing"
                >
                  <Send className="w-5 h-5" />
                </button>
              </>
            ) : (
              <>
                {/* Always keep Mic available so user can speak instead of typing */}
                <button
                  type="button"
                  onClick={onStartListening}
                  disabled={isBusy}
                  aria-label="Start voice command recording"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#16223A] border border-[#C8A24A]/40 hover:border-[#C8A24A] text-[#C8A24A] hover:bg-[#C8A24A]/10 flex items-center justify-center shadow-[0_0_15px_rgba(200,162,74,0.15)] transition-all disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
                  title={selectedFile ? 'Tap to speak description for your uploaded media' : 'Tap to speak'}
                >
                  <Mic className="w-5 h-5" />
                </button>
                {(textInput.trim() || selectedFile) && (
                  <button
                    type="button"
                    onClick={handleTextSubmit}
                    disabled={isBusy}
                    aria-label="Submit typed command"
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] flex items-center justify-center shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all font-semibold focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
                    title="Send command"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
