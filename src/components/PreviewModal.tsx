import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SocialJob } from '../types';
import { voiceService } from '../services/voiceStub';
import confetti from 'canvas-confetti';
import {
  Share2,
  Heart,
  MessageCircle,
  Bookmark,
  Send,
  CheckCircle2,
  Play,
  Pause,
  Edit2,
  RefreshCw,
  Calendar,
  Volume2,
  Globe,
  ThumbsUp,
} from 'lucide-react';

interface PreviewModalProps {
  job: SocialJob;
  onPublishNow: () => void;
  onEditCaption: (newCaption: string) => void;
  onMakeDifferent: () => void;
  onSchedule: () => void;
  onDismiss: () => void;
  onLanguageSwitch?: (language: 'urdu' | 'english') => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  job,
  onPublishNow,
  onEditCaption,
  onMakeDifferent,
  onSchedule,
  onDismiss,
  onLanguageSwitch,
}) => {
  const [activePlatformTab, setActivePlatformTab] = useState<'instagram' | 'facebook'>(
    job.platform === 'facebook' ? 'facebook' : 'instagram'
  );
  const [isPlayingReel, setIsPlayingReel] = useState(false);
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [editableCaption, setEditableCaption] = useState(job.caption);
  const [isPublishedSuccess, setIsPublishedSuccess] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  // Sync state if job.caption changes
  React.useEffect(() => {
    setEditableCaption(job.caption);
  }, [job.caption]);

  const isReel = job.format === 'reel' || job.format === 'both';
  const currentLang = job.reelLanguage || 'english';
  const isUrdu = currentLang === 'urdu';

  const toggleReelPlayback = () => {
    if (!isPlayingReel) {
      setIsPlayingReel(true);
      // Play the spoken voiceover audio in the selected language
      const scriptToSpeak = job.voiceoverScript || (
        isUrdu
          ? 'السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔ فیملی عدالت کے متعلق اپنے حقوق سے باخبر رہیں۔'
          : 'Greetings, I am Rana Shujaa Farooq, Advocate High Court. Know your legal rights under statutory law.'
      );
      voiceService.speak(scriptToSpeak, () => {
        setIsPlayingReel(false);
      });
    } else {
      setIsPlayingReel(false);
      voiceService.speak(''); // Stop speech
    }
  };

  const triggerPublish = () => {
    setIsPublishing(true);
    setTimeout(() => {
      setIsPublishing(false);
      setIsPublishedSuccess(true);

      // Trigger Confetti Celebration
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#C8A24A', '#DFBE6E', '#3FB68B', '#FFFFFF'],
      });

      // Spoken voice confirmation
      voiceService.speak(
        isUrdu ? 'حضور، آپ کی پوسٹ لائیو نشر ہو چکی ہے۔' : 'Done, sir. Your post is live.'
      );
      onPublishNow();
    }, 1000);
  };

  const handleSaveCaption = () => {
    onEditCaption(editableCaption);
    setIsEditingCaption(false);
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-2 sm:px-4">
      <div className="bg-[#111A2E] border border-white/[0.1] rounded-2xl p-4 sm:p-5 shadow-[0_15px_40px_rgba(0,0,0,0.5)] relative overflow-hidden">
        {/* Subtle decorative gold hairline top border */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-60" />

        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 mb-4 border-b border-white/[0.08] gap-2.5">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#3FB68B]" />
              <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#F3EEE3]">
                Publication Review & Verification
              </h3>
            </div>
            <p className="text-xs text-[#9AA4B8] mt-0.5">
              Rana Shujaa Farooq Adv High Court · Advocates and Legal Consult
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {/* Reel Voiceover Language Switcher (English labels only) */}
            {isReel && onLanguageSwitch && (
              <div className="flex items-center bg-[#0A1020] p-1 rounded-xl border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onLanguageSwitch('urdu')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                    isUrdu
                      ? 'bg-[#16223A] text-[#DFBE6E] border border-[#C8A24A]/40 shadow-[0_0_8px_rgba(200,162,74,0.15)]'
                      : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <Volume2 className="w-3 h-3 text-[#C8A24A]" />
                  <span>Urdu Voiceover</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageSwitch('english')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                    !isUrdu
                      ? 'bg-[#16223A] text-[#4DE3FF] border border-[#4DE3FF]/40 shadow-[0_0_8px_rgba(77,227,255,0.15)]'
                      : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <Globe className="w-3 h-3 text-[#4DE3FF]" />
                  <span>English Voiceover</span>
                </button>
              </div>
            )}

            {/* Platform Switcher Tabs if "both" */}
            {job.platform === 'both' && (
              <div className="flex items-center bg-[#0A1020] p-1 rounded-xl border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setActivePlatformTab('instagram')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    activePlatformTab === 'instagram'
                      ? 'bg-[#16223A] text-[#C8A24A] border border-[#C8A24A]/40 shadow-[0_0_8px_rgba(200,162,74,0.15)]'
                      : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  Instagram
                </button>
                <button
                  type="button"
                  onClick={() => setActivePlatformTab('facebook')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    activePlatformTab === 'facebook'
                      ? 'bg-[#16223A] text-[#C8A24A] border border-[#C8A24A]/40 shadow-[0_0_8px_rgba(200,162,74,0.15)]'
                      : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  Facebook
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Main 2-Column Desktop Grid / Stacked Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Realistic Smartphone Mockup (5 cols) */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-[270px] sm:w-[290px] bg-[#050811] rounded-[32px] p-2.5 border-4 border-[#22314E] shadow-[0_20px_50px_rgba(0,0,0,0.8)] relative select-none">
              {/* Dynamic Island / Notch */}
              <div className="w-24 h-4 bg-black rounded-full mx-auto mb-2 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-[#16223A] ml-8" />
              </div>

              {/* Instagram Styling */}
              {activePlatformTab === 'instagram' && (
                <div className="bg-[#0A1020] rounded-[24px] overflow-hidden border border-white/[0.06] text-[#F3EEE3]">
                  {/* Instagram Top Bar */}
                  <div className="px-3 py-2 flex items-center justify-between border-b border-white/[0.06] text-xs">
                    <div className="flex items-center space-x-2">
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-[#C8A24A]/70 flex items-center justify-center bg-[#16223A] shrink-0">
                        <img
                          src="/assets/logo.jpg"
                          alt="Rana Shujaa Farooq Adv High Court"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1 font-semibold text-[11px] truncate">
                          <span className="truncate">rana_shujaa_farooq_adv_hc</span>
                          <span className="text-[#C8A24A] text-[10px] shrink-0">★</span>
                        </div>
                        <span className="text-[9px] text-[#9AA4B8] block truncate">Lahore High Court · Advocates and Legal Consult</span>
                      </div>
                    </div>
                    <span className="text-white/40 text-xs">•••</span>
                  </div>

                  {/* Post Visual Content */}
                  {isReel ? (
                    // 9:16 Simulated Reel Player (Strictly English on-screen text)
                    <div className="relative aspect-[4/5] bg-gradient-to-b from-[#111A2E] via-[#0A1020] to-[#050811] flex flex-col justify-between p-4 overflow-hidden border-y border-white/[0.04]">
                      {/* Reel Video Simulation Background Artwork */}
                      <div className="absolute inset-0 opacity-25">
                        <div className="w-full h-full bg-[radial-gradient(circle_at_50%_40%,#C8A24A_0%,transparent_60%)]" />
                      </div>

                      {/* Top Reel Badge (English Only in both modes) */}
                      <div className="relative flex items-center justify-between z-10">
                        <span className="px-2 py-0.5 rounded bg-black/60 text-[9px] font-semibold text-[#DFBE6E] border border-[#C8A24A]/30">
                          {isUrdu ? 'REEL · 0:58 (UR VOICEOVER)' : 'REEL · 0:58 (EN VOICEOVER)'}
                        </span>
                        <button
                          type="button"
                          onClick={toggleReelPlayback}
                          aria-label={isPlayingReel ? 'Pause Audio Preview' : 'Play Audio Preview'}
                          className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-[#F3EEE3] hover:text-[#C8A24A] transition-colors"
                        >
                          {isPlayingReel ? <Pause className="w-3 h-3 text-[#3FB68B]" /> : <Play className="w-3 h-3" />}
                        </button>
                      </div>

                      {/* Kinetic Center Title & Citation (Strictly English in both modes) */}
                      <div className="relative z-10 my-auto text-center px-1">
                        <span className="text-[10px] uppercase tracking-widest text-[#C8A24A] font-semibold block mb-1">
                          {job.previewGraphic.subtitle || 'Statutory Analysis'}
                        </span>
                        <h4 className="font-serif text-base sm:text-lg font-bold text-[#F3EEE3] leading-snug drop-shadow-md">
                          {job.previewGraphic.title}
                        </h4>
                        <div className="mt-2.5 inline-block px-2.5 py-1 rounded bg-[#16223A]/85 border border-[#C8A24A]/40 text-[10px] text-[#DFBE6E] max-w-[90%] truncate">
                          {job.statuteReference || job.previewGraphic.courtCitation}
                        </div>
                      </div>

                      {/* Reel Bottom Details (English Only in both modes) */}
                      <div className="relative z-10 text-[9px] text-[#9AA4B8] flex items-center justify-between">
                        <span className="flex items-center space-x-1 truncate max-w-[75%]">
                          <Volume2 className="w-3 h-3 text-[#C8A24A] shrink-0" />
                          <span className="truncate">
                            {job.voiceoverAudioLabel || (isUrdu ? 'Urdu Voiceover · Rana Shujaa Farooq Adv High Court' : 'English Voiceover · Rana Shujaa Farooq Adv High Court')}
                          </span>
                        </span>
                        <span className="text-[#3FB68B] shrink-0">1080p 60fps</span>
                      </div>
                    </div>
                  ) : (
                    // Editorial Square Post Graphic (Strictly English)
                    <div className="aspect-[1/1] bg-[#111A2E] p-4 flex flex-col justify-between relative border-y border-white/[0.04] overflow-hidden">
                      <div className="absolute top-0 right-0 w-24 h-24 bg-[#C8A24A]/10 rounded-full blur-xl pointer-events-none" />
                      
                      {/* Chambers Header */}
                      <div className="flex items-center justify-between border-b border-[#C8A24A]/25 pb-2">
                        <span className="text-[9px] uppercase tracking-wider text-[#C8A24A] font-semibold">
                          Legal Public Notice
                        </span>
                        <span className="text-[9px] text-[#9AA4B8] truncate">Rana Shujaa Farooq Adv High Court</span>
                      </div>

                      {/* Title & Statutory Highlights */}
                      <div className="my-auto py-2">
                        <h4 className="font-serif text-sm sm:text-base font-semibold text-[#F3EEE3] leading-snug mb-2">
                          {job.previewGraphic.title}
                        </h4>
                        <ul className="space-y-1 text-[10px] text-[#F3EEE3]/80">
                          {job.previewGraphic.points.map((pt, i) => (
                            <li key={i} className="flex items-start space-x-1.5">
                              <span className="text-[#C8A24A] font-bold">▪</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Footer Badge */}
                      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[8px] text-[#9AA4B8]">
                        <span>{job.previewGraphic.courtCitation}</span>
                        <span className="text-[#3FB68B]">Trust | Privacy | Completion</span>
                      </div>
                    </div>
                  )}

                  {/* Instagram Action Bar */}
                  <div className="px-3 py-2 flex items-center justify-between text-xs border-b border-white/[0.04]">
                    <div className="flex items-center space-x-3 text-[#F3EEE3]">
                      <Heart className="w-4 h-4 text-[#E0A93B]" />
                      <MessageCircle className="w-4 h-4" />
                      <Send className="w-4 h-4" />
                    </div>
                    <Bookmark className="w-4 h-4 text-[#9AA4B8]" />
                  </div>

                  {/* Likes & Short Caption (English only) */}
                  <div className="px-3 py-2 text-[10px] space-y-1">
                    <p className="font-semibold text-[#F3EEE3]">3,820 likes</p>
                    <p className="text-[#9AA4B8] line-clamp-2">
                      <span className="font-semibold text-[#F3EEE3] mr-1">rana_shujaa_farooq_adv_hc</span>
                      {editableCaption.slice(0, 75)}...
                    </p>
                  </div>
                </div>
              )}

              {/* Facebook Styling (Strictly English) */}
              {activePlatformTab === 'facebook' && (
                <div className="bg-[#0A1020] rounded-[24px] overflow-hidden border border-white/[0.06] text-[#F3EEE3]">
                  {/* Facebook Page Header */}
                  <div className="px-3 py-2.5 flex items-center space-x-2.5 border-b border-white/[0.06]">
                    <div className="w-8 h-8 rounded-full overflow-hidden border border-[#C8A24A] flex items-center justify-center shrink-0">
                      <img
                        src="/assets/logo.jpg"
                        alt="Rana Shujaa Farooq Adv High Court"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1 font-semibold text-[11px] text-[#F3EEE3] truncate">
                        <span className="truncate">Rana Shujaa Farooq Adv High Court</span>
                        <span className="text-[#3FB68B] text-[10px] shrink-0">✔</span>
                      </div>
                      <span className="text-[9px] text-[#9AA4B8] block truncate">Advocates and Legal Consult · Just now · 🌍 Public</span>
                    </div>
                  </div>

                  {/* Facebook Post Preview Graphic */}
                  <div className="aspect-[4/3] bg-[#16223A] p-4 flex flex-col justify-between border-y border-white/[0.04]">
                    <div>
                      <span className="text-[9px] uppercase tracking-wider text-[#C8A24A] font-bold block mb-1">
                        High Court Bar Association Lahore
                      </span>
                      <h4 className="font-serif text-base font-semibold text-[#F3EEE3] leading-snug">
                        {job.previewGraphic.title}
                      </h4>
                    </div>
                    <div className="text-[9px] text-[#9AA4B8] border-t border-white/[0.08] pt-2 flex items-center justify-between">
                      <span>{job.statuteReference || 'Statutory Advisory'}</span>
                      <span className="text-[#DFBE6E]">Trust | Privacy | Completion</span>
                    </div>
                  </div>

                  {/* Facebook Reaction Bar */}
                  <div className="px-3 py-2 flex items-center justify-between text-[10px] border-b border-white/[0.04] text-[#9AA4B8]">
                    <span className="flex items-center space-x-1">
                      <span className="text-[#C8A24A]">👍 ❤️</span>
                      <span>1,240 reactions</span>
                    </span>
                    <span>285 shares</span>
                  </div>

                  <div className="px-3 py-2 flex items-center justify-around text-xs text-[#9AA4B8]">
                    <span className="flex items-center space-x-1 hover:text-[#F3EEE3] cursor-pointer">
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Like</span>
                    </span>
                    <span className="flex items-center space-x-1 hover:text-[#F3EEE3] cursor-pointer">
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Comment</span>
                    </span>
                    <span className="flex items-center space-x-1 hover:text-[#F3EEE3] cursor-pointer">
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Share</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Quick Action Bar under mockup on mobile */}
              <div className="lg:hidden mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onMakeDifferent}
                  className="px-3 py-2.5 rounded-xl border border-white/10 bg-[#16223A] text-xs text-[#9AA4B8] hover:text-[#F3EEE3]"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={triggerPublish}
                  disabled={isPublishing}
                  className="flex-1 py-2.5 px-4 rounded-xl font-semibold text-xs text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_15px_rgba(200,162,74,0.3)] flex items-center justify-center space-x-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish now</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Caption, Legal Citation, & Action Controls (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            {/* Compliance Badge & Selected Language Indicator (English text only) */}
            <div className="bg-[#16223A]/60 border border-[#3FB68B]/30 rounded-xl p-3 flex items-center justify-between">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-7 h-7 rounded-full bg-[#3FB68B]/15 border border-[#3FB68B]/40 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-[#3FB68B]" />
                </div>
                <div className="text-xs min-w-0">
                  <span className="font-semibold text-[#3FB68B] block truncate">
                    Punjab Bar Council Canons Verified
                  </span>
                  <span className="text-[#9AA4B8] text-[11px] block truncate">
                    Trust | Privacy | Completion guaranteed
                  </span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#C8A24A]/20 text-[#DFBE6E] border border-[#C8A24A]/30 shrink-0">
                {isUrdu ? 'Urdu Voiceover (Asian Reach)' : 'English Voiceover (Global Reach)'}
              </span>
            </div>

            {/* Caption Card with Edit capability (Strictly English LTR font-sans) */}
            <div className="bg-[#0A1020] border border-white/[0.08] rounded-xl p-4 relative text-left" dir="ltr">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06]">
                <span className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8]">
                  Post Caption & Pakistani Law Advisory
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingCaption(!isEditingCaption)}
                  className="text-xs text-[#C8A24A] hover:text-[#DFBE6E] flex items-center space-x-1 focus:outline-none"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>{isEditingCaption ? 'Close' : 'Edit caption'}</span>
                </button>
              </div>

              {isEditingCaption ? (
                <div className="space-y-3">
                  <textarea
                    rows={8}
                    dir="ltr"
                    value={editableCaption}
                    onChange={(e) => setEditableCaption(e.target.value)}
                    className="w-full bg-[#111A2E] border border-white/10 rounded-lg p-3 text-xs sm:text-sm text-[#F3EEE3] focus:border-[#C8A24A] focus:outline-none resize-none font-sans text-left"
                  />
                  <div className="flex justify-end space-x-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingCaption(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-[#9AA4B8] hover:text-[#F3EEE3] border border-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveCaption}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E]"
                    >
                      Save Caption
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  dir="ltr"
                  className="text-xs sm:text-sm text-[#F3EEE3] leading-relaxed max-h-52 overflow-y-auto whitespace-pre-wrap pr-2 font-sans select-text text-left"
                >
                  {editableCaption}
                </div>
              )}
            </div>

            {/* Distribution Meta Summary */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#111A2E] p-2.5 rounded-lg border border-white/[0.06]">
                <span className="text-[#9AA4B8] text-[10px] block">Target Channels:</span>
                <span className="font-semibold text-[#F3EEE3] capitalize">
                  {job.platform === 'both' ? 'Instagram & Facebook' : job.platform}
                </span>
              </div>
              <div className="bg-[#111A2E] p-2.5 rounded-lg border border-white/[0.06]">
                <span className="text-[#9AA4B8] text-[10px] block">Format & Schedule:</span>
                <span className="font-semibold text-[#F3EEE3] capitalize">
                  {job.format} · {job.schedule === 'now' ? 'Immediate' : 'Scheduled'}
                </span>
              </div>
            </div>

            {/* Actions Bar */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              {/* Secondary Buttons */}
              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onMakeDifferent}
                  className="flex-1 sm:flex-initial px-3.5 py-3 rounded-xl border border-white/[0.08] hover:border-[#C8A24A]/40 bg-[#16223A] text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3] min-h-[48px] flex items-center justify-center space-x-1.5 transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#C8A24A]" />
                  <span>Make it different</span>
                </button>
                <button
                  type="button"
                  onClick={onSchedule}
                  className="flex-1 sm:flex-initial px-3.5 py-3 rounded-xl border border-white/[0.08] hover:border-[#C8A24A]/40 bg-[#16223A] text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3] min-h-[48px] flex items-center justify-center space-x-1.5 transition-all"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#C8A24A]" />
                  <span>Schedule</span>
                </button>
              </div>

              {/* Primary Gold Action: Publish Now */}
              <button
                type="button"
                onClick={triggerPublish}
                disabled={isPublishing}
                className="w-full sm:flex-1 py-3 px-6 rounded-xl font-semibold text-sm text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_25px_rgba(200,162,74,0.35)] transition-all min-h-[48px] flex items-center justify-center space-x-2 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
              >
                {isPublishing ? (
                  <span>Distributing to Meta...</span>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Publish now</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Success Modal Overlay */}
        <AnimatePresence>
          {isPublishedSuccess && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#0A1020]/95 backdrop-blur-md flex items-center justify-center p-6 z-20"
            >
              <motion.div
                initial={{ scale: 0.9, y: 10 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-[#111A2E] border border-[#3FB68B]/40 rounded-2xl p-6 sm:p-8 max-w-md w-full text-center shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
              >
                <div className="w-16 h-16 rounded-full bg-[#3FB68B]/20 border-2 border-[#3FB68B] flex items-center justify-center mx-auto mb-4 shadow-[0_0_20px_rgba(63,182,139,0.3)]">
                  <CheckCircle2 className="w-8 h-8 text-[#3FB68B]" />
                </div>
                
                <h4 className="font-serif text-2xl font-bold text-[#F3EEE3] mb-2">
                  Done, sir. Your post is live.
                </h4>
                <p className="text-sm text-[#9AA4B8] mb-6 leading-relaxed">
                  Successfully broadcast across {job.platform === 'both' ? 'Instagram and Facebook' : job.platform}. Rana Shujaa Farooq Adv High Court — Advocates and Legal Consult.
                </p>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="w-full py-3 px-6 rounded-xl font-semibold text-sm text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_20px_rgba(200,162,74,0.3)] transition-all min-h-[48px]"
                  >
                    Return to Command Desk
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
