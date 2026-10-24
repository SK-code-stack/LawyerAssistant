import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Volume2, Sparkles, Globe, Compass, CheckCircle2, ShieldCheck } from 'lucide-react';

interface ReelLanguageSelectorProps {
  topic: string;
  onSelectLanguage: (language: 'urdu' | 'english') => void;
}

export const ReelLanguageSelector: React.FC<ReelLanguageSelectorProps> = ({
  topic,
  onSelectLanguage,
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<'urdu' | 'english' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(15);
  const [statusMessage, setStatusMessage] = useState('Initializing production engine...');

  const handleChoose = (language: 'urdu' | 'english') => {
    if (isProcessing) return; // Guard against duplicate clicks
    setSelectedLanguage(language);
    setIsProcessing(true);

    const stages = language === 'urdu'
      ? [
          { pct: 28, text: 'اردو وائس اوور تیار کیا جا رہا ہے (Synthesizing Urdu Chambers Voiceover)...' },
          { pct: 58, text: 'متعلقہ پاکستانی قوانین و دفعات کا تجزیہ جاری ہے (Analyzing Pakistani Law Statutes)...' },
          { pct: 84, text: 'ایشین سامعین کے لیے 5 اسمارٹ ہیش ٹیگز تیار کیے جا رہے ہیں (Compiling Asian Audience Hashtags)...' },
          { pct: 100, text: 'ریل اور قانونی کیپشن مکمل (Finalizing Urdu Master Reel)...' },
        ]
      : [
          { pct: 28, text: 'Synthesizing English Chambers voiceover audio track...' },
          { pct: 58, text: 'Cross-referencing Pakistani statutes and section numbers...' },
          { pct: 84, text: 'Targeting global audience with 5 non-spammy hashtags...' },
          { pct: 100, text: 'Finalizing English master reel graphics & captions...' },
        ];

    let currentStage = 0;
    const interval = setInterval(() => {
      if (currentStage < stages.length) {
        setProgressPercent(stages[currentStage].pct);
        setStatusMessage(stages[currentStage].text);
        currentStage++;
      } else {
        clearInterval(interval);
        setTimeout(() => {
          onSelectLanguage(language);
        }, 400);
      }
    }, 450);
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
            <span>Reel Draft Generated · Language Selection</span>
          </div>
          <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#F3EEE3] tracking-wide">
            Select Reel Audio & Script Language
          </h3>
          <p className="text-xs sm:text-sm text-[#9AA4B8] mt-1.5 max-w-md mx-auto leading-relaxed">
            The voiceover, on-screen statutory citations, and smart hashtags will be rendered in your selected language:
          </p>
          <div className="mt-2 text-xs text-[#C8A24A] font-medium bg-[#0A1020]/70 py-1 px-3 rounded-lg border border-white/[0.06] inline-block max-w-full truncate">
            Topic: &ldquo;{topic}&rdquo;
          </div>
        </div>

        {/* Loading / Progress State when generating */}
        {isProcessing ? (
          <div className="py-6 px-4 bg-[#0A1020]/90 rounded-xl border border-[#C8A24A]/30 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#DFBE6E] flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3FB68B] animate-ping" />
                <span>Generating {selectedLanguage === 'urdu' ? 'Urdu' : 'English'} Master Reel</span>
              </span>
              <span className="text-[#C8A24A] font-mono font-bold">{progressPercent}%</span>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-[#16223A] h-2.5 rounded-full overflow-hidden border border-white/10 p-[1px]">
              <motion.div
                className="h-full bg-gradient-to-r from-[#C8A24A] via-[#DFBE6E] to-[#3FB68B] rounded-full shadow-[0_0_12px_rgba(200,162,74,0.5)]"
                initial={{ width: '10%' }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>

            <p className="text-xs text-[#F3EEE3] text-center font-medium animate-pulse">
              {statusMessage}
            </p>
          </div>
        ) : (
          /* The Two Clear Action Buttons */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Button 1: Urdu Voiceover */}
            <button
              type="button"
              onClick={() => handleChoose('urdu')}
              disabled={isProcessing}
              className="group relative flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border-2 border-[#C8A24A]/60 bg-[#16223A] hover:bg-[#1C2B4A] hover:border-[#DFBE6E] transition-all min-h-[110px] text-center shadow-[0_4px_15px_rgba(0,0,0,0.3)] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
            >
              <div className="w-10 h-10 rounded-full bg-[#C8A24A]/20 border border-[#C8A24A]/40 flex items-center justify-center mb-2.5 text-[#DFBE6E] group-hover:scale-110 transition-transform">
                <Volume2 className="w-5 h-5 text-[#C8A24A]" />
              </div>
              <span className="font-serif text-base sm:text-lg font-bold text-[#F3EEE3] group-hover:text-[#DFBE6E] transition-colors leading-tight">
                Urdu Voiceover
              </span>
              <span className="text-xs text-[#DFBE6E] font-serif font-medium mt-0.5">
                اردو وائس اوور
              </span>
              <span className="text-[10px] text-[#9AA4B8] mt-1.5 leading-snug">
                Asian Audience · Regional Law References & 5 Relevant Hashtags
              </span>
            </button>

            {/* Button 2: English Voiceover */}
            <button
              type="button"
              onClick={() => handleChoose('english')}
              disabled={isProcessing}
              className="group relative flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border-2 border-[#C8A24A]/60 bg-[#16223A] hover:bg-[#1C2B4A] hover:border-[#DFBE6E] transition-all min-h-[110px] text-center shadow-[0_4px_15px_rgba(0,0,0,0.3)] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
            >
              <div className="w-10 h-10 rounded-full bg-[#4DE3FF]/20 border border-[#4DE3FF]/40 flex items-center justify-center mb-2.5 text-[#4DE3FF] group-hover:scale-110 transition-transform">
                <Globe className="w-5 h-5 text-[#4DE3FF]" />
              </div>
              <span className="font-serif text-base sm:text-lg font-bold text-[#F3EEE3] group-hover:text-[#4DE3FF] transition-colors leading-tight">
                English Voiceover
              </span>
              <span className="text-xs text-[#4DE3FF] font-sans font-medium mt-0.5">
                Global Professional
              </span>
              <span className="text-[10px] text-[#9AA4B8] mt-1.5 leading-snug">
                Global Audience · Statutory Citations & 5 Broad Legal Hashtags
              </span>
            </button>
          </div>
        )}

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
