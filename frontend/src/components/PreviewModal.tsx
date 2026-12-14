import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SocialJob, PlatformChoice } from '../types';
import { voiceService } from '../services/voiceStub';
import { api } from '../services/api';
import { stitchOutroInBrowser } from '../services/videoStitcher';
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
  Clock,
  Sparkles,
  Edit2,
  RefreshCw,
  Calendar,
  ExternalLink,
  Scale,
  ThumbsUp,
  X,
  Volume2,
} from 'lucide-react';

interface PreviewModalProps {
  job: SocialJob;
  outroAddsExtra?: boolean;
  onPublishNow: () => Promise<boolean> | boolean | void;
  onEditCaption: (newCaption: string) => void;
  onMakeDifferent: () => void;
  onSchedule: (customDate: string, customTime: string) => Promise<void> | void;
  onDismiss: () => void;
  onJobUpdated?: (updatedJob: SocialJob) => void;
  onDirtyStateChange?: (isDirty: boolean, isBusy: boolean) => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  job,
  outroAddsExtra = true,
  onPublishNow,
  onEditCaption,
  onMakeDifferent,
  onSchedule,
  onDismiss,
  onJobUpdated,
  onDirtyStateChange,
}) => {
  const [activePlatformTab, setActivePlatformTab] = useState<'instagram' | 'facebook'>(
    job.platform === 'facebook' ? 'facebook' : 'instagram'
  );
  const [isPlayingReel, setIsPlayingReel] = useState(true);
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [editableCaption, setEditableCaption] = useState(job.caption);
  const [isPublishedSuccess, setIsPublishedSuccess] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isStitchingOutro, setIsStitchingOutro] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())
  );
  const [scheduleTime, setScheduleTime] = useState('18:00');
  const [activeOutroUrl, setActiveOutroUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!onDirtyStateChange) return;
    const isDirty = isEditingCaption && editableCaption !== job.caption;
    onDirtyStateChange(isDirty, isPublishing || isScheduling);
  }, [isEditingCaption, editableCaption, job.caption, isPublishing, isScheduling, onDirtyStateChange]);
  const [showOutroOverlay, setShowOutroOverlay] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const outroTimerRef = useRef<number | null>(null);
  const stitchedUrlsRef = useRef<Set<string>>(new Set());

  const isReel = job.format === 'reel' || job.format === 'both';

  useEffect(() => {
    if (!isReel) return;
    let cancelled = false;
    api.getOutroCard().then((res) => {
      if (cancelled || !res?.active_outro_card_url) return;
      const base = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');
      const resolved = res.active_outro_card_url.startsWith('/') && base
        ? `${base}${res.active_outro_card_url}`
        : res.active_outro_card_url;
      setActiveOutroUrl(resolved);
    }).catch(() => {});
    return () => {
      cancelled = true;
      if (outroTimerRef.current) {
        window.clearTimeout(outroTimerRef.current);
      }
    };
  }, [isReel]);

  const handleVideoLoadedMetadata = async (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const videoEl = e.currentTarget;
    if (!job.mediaUrl || !activeOutroUrl || isStitchingOutro) return;
    if (job.mediaUrl.includes('_stitched.mp4') || stitchedUrlsRef.current.has(job.mediaUrl)) return;

    const baseDur = job.videoDuration || job.duration || 10;
    const alreadyStitched = Number.isFinite(videoEl.duration) && videoEl.duration >= baseDur + 2;
    if (alreadyStitched) return;

    stitchedUrlsRef.current.add(job.mediaUrl);
    setIsStitchingOutro(true);
    try {
      const stitchedBlob = await stitchOutroInBrowser(job.mediaUrl, activeOutroUrl);
      const updatedJob = await api.uploadStitchedVideo(job.id, stitchedBlob);
      if (updatedJob?.mediaUrl) {
        stitchedUrlsRef.current.add(updatedJob.mediaUrl);
      }
      onJobUpdated?.(updatedJob);
    } catch (err) {
      console.warn('Browser outro stitching fallback to preview overlay:', err);
    } finally {
      setIsStitchingOutro(false);
    }
  };

  const handleVideoEnded = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const videoEl = e.currentTarget;
    const baseDur = job.videoDuration || job.duration || 10;
    const alreadyStitched = Number.isFinite(videoEl.duration) && videoEl.duration >= baseDur + 2;

    if (activeOutroUrl && !alreadyStitched) {
      setShowOutroOverlay(true);
      if (outroTimerRef.current) {
        window.clearTimeout(outroTimerRef.current);
      }
      outroTimerRef.current = window.setTimeout(() => {
        setShowOutroOverlay(false);
        if (videoRef.current) {
          videoRef.current.currentTime = 0;
          videoRef.current.play().catch(() => {});
        }
      }, 3000);
    } else {
      videoEl.currentTime = 0;
      videoEl.play().catch(() => {});
    }
  };

  const triggerPublish = async () => {
    setIsPublishing(true);
    try {
      const result = await onPublishNow();
      if (result === false) {
        setIsPublishing(false);
        return;
      }

      setIsPublishing(false);
      setIsPublishedSuccess(true);

      // Trigger Confetti Celebration
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#C8A24A', '#DFBE6E', '#3FB68B', '#FFFFFF'],
      });

      // Avatar voice confirmation
      voiceService.speak('Done, sir. Your post is live.');
    } catch {
      setIsPublishing(false);
    }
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
              Approved by Bar Council Compliance Agent · Ready for Meta distribution
            </p>
          </div>

          {/* Platform Switcher Tabs if "both" */}
          {job.platform === 'both' && (
            <div className="flex items-center bg-[#0A1020] p-1 rounded-xl border border-white/[0.06] self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActivePlatformTab('instagram')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  activePlatformTab === 'instagram'
                    ? 'bg-[#16223A] text-[#C8A24A] border border-[#C8A24A]/40 shadow-[0_0_8px_rgba(200,162,74,0.15)]'
                    : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                }`}
              >
                Instagram Feed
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
                Facebook Page
              </button>
            </div>
          )}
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
                      <div className="w-7 h-7 rounded-full bg-[#16223A] border border-[#C8A24A]/60 flex items-center justify-center">
                        <Scale className="w-3.5 h-3.5 text-[#C8A24A]" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-1 font-semibold text-[11px]">
                          <span>rana_shujaa_farooq_adv</span>
                          <span className="text-[#C8A24A] text-[10px]">★</span>
                        </div>
                        <span className="text-[9px] text-[#9AA4B8] block">Lahore, Pakistan</span>
                      </div>
                    </div>
                    <span className="text-white/40 text-xs">•••</span>
                  </div>

                  {/* Post Visual Content */}
                  {isReel ? (
                    // 9:16 Reel Player (Exact 10 Seconds: 7s Prompt + 3s Chambers Outro)
                    <div className="relative aspect-[4/5] bg-gradient-to-b from-[#111A2E] via-[#0A1020] to-[#050811] flex flex-col justify-between p-4 overflow-hidden border-y border-white/[0.04]">
                      {/* Reel Video Simulation Background Artwork or Real Media */}
                      {job.mediaUrl && job.mediaUrl.endsWith('.mp4') ? (
                        <>
                          <video
                            ref={videoRef}
                            src={job.mediaUrl}
                            autoPlay={isPlayingReel}
                            controls
                            muted
                            playsInline
                            onLoadedMetadata={handleVideoLoadedMetadata}
                            onEnded={handleVideoEnded}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          {isStitchingOutro && (
                            <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-lg bg-black/80 border border-[#C8A24A]/50 text-[11px] font-medium text-[#DFBE6E]">
                              Attaching 3s Chambers Outro...
                            </div>
                          )}
                          {showOutroOverlay && activeOutroUrl && (
                            <div className="absolute inset-0 z-20 bg-[#0A1020] flex items-center justify-center animate-fadeIn">
                              <img
                                src={activeOutroUrl}
                                alt="Chambers 3-Second Outro Card"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </>
                      ) : job.mediaUrl ? (
                        <div className="absolute inset-0">
                          <img src={job.mediaUrl} alt="10s Reel Preview" className="w-full h-full object-cover opacity-60" />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1020] via-transparent to-black/60" />
                        </div>
                      ) : (
                        <div className="absolute inset-0 opacity-25">
                          <div className="w-full h-full bg-[radial-gradient(circle_at_50%_40%,#C8A24A_0%,transparent_60%)]" />
                        </div>
                      )}

                      {/* Fallback overlays only when no real MP4 video is loaded */}
                      {(!job.mediaUrl || !job.mediaUrl.endsWith('.mp4')) && (
                        <>
                          {/* Top Reel Badge */}
                          <div className="relative flex items-center justify-between z-10">
                            <span className="px-2 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-[#DFBE6E] border border-[#C8A24A]/30">
                              {(() => {
                                const sel = job.duration || job.videoDuration || 10;
                                const aiSec = outroAddsExtra ? sel : Math.max(5, sel - 3);
                                const total = outroAddsExtra ? sel + 3 : sel;
                                const mins = Math.floor(total / 60);
                                const secs = total % 60;
                                const timeStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
                                return `REEL · ${timeStr} (${aiSec}s AI + 3s Outro)`;
                              })()}
                            </span>
                            <button
                              onClick={() => setIsPlayingReel(!isPlayingReel)}
                              className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-[#F3EEE3]"
                            >
                              {isPlayingReel ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            </button>
                          </div>

                          {/* Kinetic Center Quote */}
                          <div className="relative z-10 my-auto text-center px-2">
                            <span className="text-[10px] uppercase tracking-widest text-[#C8A24A] font-semibold block mb-1">
                              {job.statuteReference || 'Family Courts Act 1964'}
                            </span>
                            <h4 className="font-serif text-lg font-bold text-[#F3EEE3] leading-tight drop-shadow-md">
                              {job.previewGraphic.title}
                            </h4>
                            <div className="mt-2.5 inline-block px-2.5 py-1 rounded bg-[#16223A]/90 border border-[#C8A24A]/40 text-[10px] text-[#DFBE6E]">
                              {(() => {
                                const sel = job.duration || job.videoDuration || 10;
                                const aiSec = outroAddsExtra ? sel : Math.max(5, sel - 3);
                                const total = outroAddsExtra ? sel + 3 : sel;
                                return `${aiSec}s Scenario + 3s Chambers Bumper (${total}s Total)`;
                              })()}
                            </div>
                          </div>

                          {/* Reel Bottom Details */}
                          <div className="relative z-10 text-[9px] text-[#9AA4B8] flex items-center justify-between">
                            <span className="flex items-center space-x-1">
                              <Volume2 className="w-3 h-3 text-[#C8A24A]" />
                              <span>Original audio · Rana Shujaa Farooq Adv.</span>
                            </span>
                            <span className="text-[#3FB68B]">1080p 60fps</span>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    // Editorial Square Post Graphic
                    <div className="aspect-[1/1] bg-[#111A2E] p-4 flex flex-col justify-between relative border-y border-white/[0.04] overflow-hidden">
                      {job.mediaUrl ? (
                        <div className="absolute inset-0">
                          <img src={job.mediaUrl} alt={job.previewGraphic.title} className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <>
                          <div className="absolute top-0 right-0 w-24 h-24 bg-[#C8A24A]/10 rounded-full blur-xl pointer-events-none" />
                          
                          {/* Chambers Header */}
                          <div className="flex items-center justify-between border-b border-[#C8A24A]/25 pb-2">
                            <span className="text-[9px] uppercase tracking-wider text-[#C8A24A] font-semibold">
                              Legal Public Notice
                            </span>
                            <span className="text-[9px] text-[#9AA4B8]">Chambers of Rana Shujaa Farooq</span>
                          </div>

                          {/* Title & Statutory Highlights */}
                          <div className="my-auto py-2">
                            <h4 className="font-serif text-base font-semibold text-[#F3EEE3] leading-snug mb-2">
                              {job.previewGraphic.title}
                            </h4>
                            <ul className="space-y-1.5 text-[10px] text-[#F3EEE3]/80">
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
                            <span className="text-[#3FB68B]">PBC Certified</span>
                          </div>
                        </>
                      )}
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

                  {/* Likes & Short Caption */}
                  <div className="px-3 py-2 text-[10px] space-y-1">
                    <p className="font-semibold text-[#F3EEE3]">2,410 likes</p>
                    <p className="text-[#9AA4B8] line-clamp-2">
                      <span className="font-semibold text-[#F3EEE3] mr-1">rana_shujaa_farooq_adv</span>
                      {job.caption.slice(0, 75)}...
                    </p>
                  </div>
                </div>
              )}

              {/* Facebook Styling */}
              {activePlatformTab === 'facebook' && (
                <div className="bg-[#0A1020] rounded-[24px] overflow-hidden border border-white/[0.06] text-[#F3EEE3]">
                  {/* Facebook Page Header */}
                  <div className="px-3 py-2.5 flex items-center space-x-2.5 border-b border-white/[0.06]">
                    <div className="w-8 h-8 rounded-full bg-[#16223A] border border-[#C8A24A] flex items-center justify-center">
                      <Scale className="w-4 h-4 text-[#C8A24A]" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-1 font-semibold text-[11px] text-[#F3EEE3]">
                        <span>Rana Shujaa Farooq Adv.</span>
                        <span className="text-[#3FB68B] text-[10px]">✔</span>
                      </div>
                      <span className="text-[9px] text-[#9AA4B8] block">Just now · 🌍 Public</span>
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
                      <span>Family Courts Act 1964</span>
                      <span className="text-[#DFBE6E]">Official Public Advisory</span>
                    </div>
                  </div>

                  {/* Facebook Reaction Bar */}
                  <div className="px-3 py-2 flex items-center justify-between text-[10px] border-b border-white/[0.04] text-[#9AA4B8]">
                    <span className="flex items-center space-x-1">
                      <span className="text-[#C8A24A]">👍 ❤️</span>
                      <span>840 reactions</span>
                    </span>
                    <span>142 shares</span>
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
                  disabled={isPublishing || isStitchingOutro || !job.mediaUrl}
                  className="flex-1 py-2.5 px-4 rounded-xl font-semibold text-xs text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_15px_rgba(200,162,74,0.3)] flex items-center justify-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isStitchingOutro ? 'Attaching Outro...' : !job.mediaUrl ? 'Media Not Ready' : 'Publish now'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Caption, Legal Citation, & Action Controls (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            {/* Compliance Badge */}
            <div className="bg-[#16223A]/60 border border-[#3FB68B]/30 rounded-xl p-3.5 flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-[#3FB68B]/15 border border-[#3FB68B]/40 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-[#3FB68B]" />
              </div>
              <div className="text-xs">
                <span className="font-semibold text-[#3FB68B] block">
                  Punjab Bar Council Canons Verified
                </span>
                <span className="text-[#9AA4B8] text-[11px]">
                  Pure public legal awareness. No fee solicitation or professional violation.
                </span>
              </div>
            </div>

            {/* Caption Card with Edit capability */}
            <div className="bg-[#0A1020] border border-white/[0.08] rounded-xl p-4 relative">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06]">
                <span className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8]">
                  Post Caption & Legal Advisory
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
                    value={editableCaption}
                    onChange={(e) => setEditableCaption(e.target.value)}
                    className="w-full bg-[#111A2E] border border-white/10 rounded-lg p-3 text-xs sm:text-sm text-[#F3EEE3] focus:border-[#C8A24A] focus:outline-none resize-none font-sans"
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
                <div className="text-xs sm:text-sm text-[#F3EEE3] leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap pr-2">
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

            {/* Inline Schedule Date/Time Picker when Schedule is clicked */}
            {showSchedulePicker && (
              <div className="bg-[#0A1020] border border-[#C8A24A]/40 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#DFBE6E] flex items-center space-x-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Schedule Publication (Lahore Time)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSchedulePicker(false)}
                    className="text-xs text-[#9AA4B8] hover:text-[#F3EEE3]"
                  >
                    Cancel
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={scheduleDate}
                    min={new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="bg-[#16223A] text-[#F3EEE3] text-xs px-2.5 py-2 rounded-lg border border-white/10 focus:outline-none focus:border-[#C8A24A]"
                  />
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="bg-[#16223A] text-[#F3EEE3] text-xs px-2.5 py-2 rounded-lg border border-white/10 focus:outline-none focus:border-[#C8A24A]"
                  />
                  <button
                    type="button"
                    disabled={isScheduling || isStitchingOutro}
                    onClick={async () => {
                      setIsScheduling(true);
                      try {
                        await onSchedule(scheduleDate, scheduleTime);
                      } finally {
                        setIsScheduling(false);
                      }
                    }}
                    className="flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-semibold bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] disabled:opacity-50"
                  >
                    {isScheduling ? 'Scheduling...' : 'Confirm Schedule'}
                  </button>
                </div>
              </div>
            )}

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
                  onClick={() => setShowSchedulePicker((prev) => !prev)}
                  disabled={isPublishing || isStitchingOutro || !job.mediaUrl}
                  className="flex-1 sm:flex-initial px-3.5 py-3 rounded-xl border border-white/[0.08] hover:border-[#C8A24A]/40 bg-[#16223A] text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3] min-h-[48px] flex items-center justify-center space-x-1.5 transition-all disabled:opacity-50"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#C8A24A]" />
                  <span>Schedule</span>
                </button>
              </div>

              {/* Primary Gold Action: Publish Now */}
              <button
                type="button"
                onClick={triggerPublish}
                disabled={isPublishing || isStitchingOutro || !job.mediaUrl}
                className="w-full sm:flex-1 py-3 px-6 rounded-xl font-semibold text-sm text-[#0A1020] bg-[#C8A24A] hover:bg-[#DFBE6E] shadow-[0_0_25px_rgba(200,162,74,0.35)] transition-all min-h-[48px] flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
              >
                {isPublishing ? (
                  <span>Distributing to Meta...</span>
                ) : isStitchingOutro ? (
                  <span>Attaching 3s Outro...</span>
                ) : !job.mediaUrl ? (
                  <span>Media Not Ready Yet</span>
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
                  Successfully broadcast across {job.platform === 'both' ? 'Instagram and Facebook' : job.platform}. All legal citations and compliance canons are active.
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
