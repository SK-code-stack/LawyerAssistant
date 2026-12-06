import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Volume2, Sparkles, Globe, ShieldCheck, Loader2 } from 'lucide-react';
import { VideoLanguage } from '../types';

interface ReelLanguageSelectorProps {
  promptText: string;
  onSelectLanguage: (language: VideoLanguage) => void;
  onCancel?: () => void;
}

export const ReelLanguageSelector: React.FC<ReelLanguageSelectorProps> = ({
  promptText,
  onSelectLanguage,
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<VideoLanguage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleChoose = (language: VideoLanguage) => {
    if (isProcessing) return; // Prevent double clicks
    setIsProcessing(true);
    setSelectedLanguage(language);

    // Give visual tactile feedback then kick off pipeline with chosen language
    setTimeout(() => {
      onSelectLanguage(language);
    }, 350);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -16, scale: 0.98 }}
      transition={{ duration: 0.3 }}
      className="w-full max-w-xl mx-auto px-3 sm:px-4"
    >
      <div className="bg-[#111A2E] border border-[#C8A24A]/40 rounded-2xl p-5 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.65)] relative overflow-hidden backdrop-blur-md">
        {/* Subtle decorative gold top highlight */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-80" />

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#16223A] border border-[#C8A24A]/30 text-[#DFBE6E] text-[11px] font-semibold uppercase tracking-wider mb-2.5">
            <Sparkles className="w-3.5 h-3.5 text-[#C8A24A]" />
            <span>Chambers Production Setup · زبان کا انتخاب</span>
          </div>

          {/* The Exact Question Required */}
          <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#F3EEE3] tracking-wide">
            Aap video kis language mein banwana chahte hain?
          </h3>
          <p className="text-xs sm:text-sm text-[#9AA4B8] mt-1.5 max-w-md mx-auto leading-relaxed">
            Please choose your video delivery language before the AI agents start drafting:
          </p>

          {/* User's Prompt Preview */}
          {promptText && (
            <div className="mt-2.5 text-xs text-[#DFBE6E] font-medium bg-[#0A1020]/75 py-1.5 px-3.5 rounded-lg border border-white/[0.08] inline-block max-w-full truncate">
              Prompt: &ldquo;{promptText}&rdquo;
            </div>
          )}
        </div>

        {/* Action Buttons: English and Urdu */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          {/* Button 1: English */}
          <button
            type="button"
            onClick={() => handleChoose('English')}
            disabled={isProcessing}
            className={`group relative flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border-2 transition-all min-h-[120px] text-center shadow-[0_4px_15px_rgba(0,0,0,0.3)] ${
              selectedLanguage === 'English'
                ? 'border-[#4DE3FF] bg-[#16223A] ring-2 ring-[#4DE3FF]/50 scale-[0.99]'
                : isProcessing
                ? 'opacity-40 cursor-not-allowed border-white/10 bg-[#16223A]/50'
                : 'border-[#C8A24A]/60 bg-[#16223A] hover:bg-[#1C2B4A] hover:border-[#DFBE6E] active:scale-[0.98]'
            } focus:outline-none focus:ring-2 focus:ring-[#C8A24A]`}
          >
            <div className="w-10 h-10 rounded-full bg-[#4DE3FF]/20 border border-[#4DE3FF]/40 flex items-center justify-center mb-2 text-[#4DE3FF] group-hover:scale-110 transition-transform">
              <Globe className="w-5 h-5 text-[#4DE3FF]" />
            </div>
            <span className="font-serif text-base sm:text-lg font-bold text-[#F3EEE3] group-hover:text-[#4DE3FF] transition-colors leading-tight">
              English
            </span>
            <span className="text-xs text-[#4DE3FF] font-sans font-medium mt-0.5">
              Global Reach
            </span>
            <span className="text-[11px] text-[#9AA4B8] mt-1.5 leading-snug">
              English spoken dialogue &bull; All text in English &bull; Global hashtags
            </span>
            {isProcessing && selectedLanguage === 'English' && (
              <div className="mt-2 flex items-center space-x-1.5 text-xs text-[#4DE3FF]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Starting pipeline...</span>
              </div>
            )}
          </button>

          {/* Button 2: Urdu */}
          <button
            type="button"
            onClick={() => handleChoose('Urdu')}
            disabled={isProcessing}
            className={`group relative flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border-2 transition-all min-h-[120px] text-center shadow-[0_4px_15px_rgba(0,0,0,0.3)] ${
              selectedLanguage === 'Urdu'
                ? 'border-[#DFBE6E] bg-[#16223A] ring-2 ring-[#DFBE6E]/50 scale-[0.99]'
                : isProcessing
                ? 'opacity-40 cursor-not-allowed border-white/10 bg-[#16223A]/50'
                : 'border-[#C8A24A]/60 bg-[#16223A] hover:bg-[#1C2B4A] hover:border-[#DFBE6E] active:scale-[0.98]'
            } focus:outline-none focus:ring-2 focus:ring-[#C8A24A]`}
          >
            <div className="w-10 h-10 rounded-full bg-[#C8A24A]/20 border border-[#C8A24A]/40 flex items-center justify-center mb-2 text-[#DFBE6E] group-hover:scale-110 transition-transform">
              <Volume2 className="w-5 h-5 text-[#C8A24A]" />
            </div>
            <span className="font-serif text-base sm:text-lg font-bold text-[#F3EEE3] group-hover:text-[#DFBE6E] transition-colors leading-tight">
              Urdu
            </span>
            <span className="text-xs text-[#DFBE6E] font-serif font-medium mt-0.5">
              اردو وائس اوور &bull; Asian Reach
            </span>
            <span className="text-[11px] text-[#9AA4B8] mt-1.5 leading-snug">
              Urdu spoken voiceover &bull; English post text &bull; Asian audience tags
            </span>
            {isProcessing && selectedLanguage === 'Urdu' && (
              <div className="mt-2 flex items-center space-x-1.5 text-xs text-[#DFBE6E]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Starting pipeline...</span>
              </div>
            )}
          </button>
        </div>

        {/* Chambers Trust Footer */}
        <div className="mt-5 pt-3.5 border-t border-white/[0.08] flex items-center justify-between text-[10px] text-[#9AA4B8]">
          <span className="flex items-center space-x-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#3FB68B]" />
            <span>Punjab Bar Council Standards Verified</span>
          </span>
          <span className="text-[#DFBE6E] font-medium">
            Trust | Privacy | Completion
          </span>
        </div>
      </div>
    </motion.div>
  );
};
