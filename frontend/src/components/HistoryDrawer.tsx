import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HistoryRecord, PlatformChoice } from '../types';
import {
  X,
  Calendar,
  Share2,
  CheckCircle2,
  Clock,
  History as HistoryIcon,
  ArrowUpRight,
  Heart,
  MessageCircle,
  Eye,
  Repeat2,
  Trash2,
  Download,
} from 'lucide-react';

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  records: HistoryRecord[];
  onSelectRecord?: (record: HistoryRecord) => void;
  onRerunTopic?: (topic: string) => void;
  onDeleteRecord?: (recordId: string) => Promise<void> | void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  records,
  onSelectRecord,
  onRerunTopic,
  onDeleteRecord,
}) => {
  const [filterPlatform, setFilterPlatform] = useState<'all' | 'instagram' | 'facebook'>('all');
  const [showScheduledOnly, setShowScheduledOnly] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownloadMedia = async (item: HistoryRecord) => {
    if (!item.mediaUrl) return;
    setDownloadingId(item.id);
    const ext = item.mediaType === 'video' || item.mediaUrl.toLowerCase().includes('.mp4') ? 'mp4' : 'png';
    const filename = `${item.id || 'reel'}.${ext}`;
    try {
      const resp = await fetch(item.mediaUrl);
      if (!resp.ok) throw new Error('Download failed');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      window.open(item.mediaUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingId(null);
    }
  };

  const scheduledRecords = records.filter(
    (r) => r.status === 'Pending' || r.status === 'Scheduled'
  );

  // Filtered records
  const filteredRecords = records.filter((r) => {
    if (showScheduledOnly && r.status !== 'Pending' && r.status !== 'Scheduled') {
      return false;
    }
    if (filterPlatform === 'all') return true;
    if (filterPlatform === 'instagram') return r.platform === 'instagram' || r.platform === 'both';
    if (filterPlatform === 'facebook') return r.platform === 'facebook' || r.platform === 'both';
    return true;
  });

  // Calculate totals from real records
  const totalLikes = records.reduce((sum, r) => sum + (r.likes || 0), 0);
  const totalShares = records.reduce((sum, r) => sum + (r.shares || 0), 0);
  const totalComments = records.reduce((sum, r) => sum + (r.comments || 0), 0);
  const totalReachNum = records.reduce((sum, r) => {
    const raw = String(r.reach || '0').replace(/,/g, '').trim().toUpperCase();
    if (raw.endsWith('K')) return sum + (parseFloat(raw) || 0) * 1000;
    if (raw.endsWith('M')) return sum + (parseFloat(raw) || 0) * 1000000;
    return sum + (parseInt(raw, 10) || 0);
  }, 0);
  const totalReachDisplay =
    totalReachNum >= 1000
      ? `${(totalReachNum / 1000).toFixed(1).replace(/\.0$/, '')}K`
      : totalReachNum.toLocaleString();

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          />

          {/* Slide-over Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 240 }}
            className="fixed top-0 right-0 bottom-0 w-full sm:max-w-lg h-[100dvh] bg-[#0D1526] border-l border-white/[0.08] shadow-2xl z-50 flex flex-col select-none overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between bg-[#111A2E]">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#16223A] border border-[#C8A24A]/40 flex items-center justify-center">
                  <HistoryIcon className="w-4 h-4 text-[#C8A24A]" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#F3EEE3]">
                    Social Media Analytics & History
                  </h3>
                  <p className="text-xs text-[#9AA4B8]">
                    Published broadcasts, likes, shares & engagement
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close History Drawer"
                className="p-2 rounded-lg text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/5 transition-colors focus:outline-none"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Performance Overview Banner */}
            <div className="p-3 sm:p-4 bg-[#111A2E]/70 border-b border-white/[0.06] space-y-2.5">
              {/* Full-width Scheduled Filter Button */}
              <button
                type="button"
                onClick={() => setShowScheduledOnly((prev) => !prev)}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center space-x-2 transition-all ${
                  showScheduledOnly
                    ? 'bg-[#C8A24A] text-[#0A1020] border-[#DFBE6E] shadow-[0_0_16px_rgba(200,162,74,0.35)]'
                    : 'bg-[#16223A] text-[#DFBE6E] border-[#C8A24A]/40 hover:bg-[#1C2B4A] hover:border-[#C8A24A]'
                }`}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>
                  {showScheduledOnly
                    ? `Showing Scheduled (${scheduledRecords.length}) · Tap for All`
                    : `Scheduled (${scheduledRecords.length})`}
                </span>
              </button>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-[#0A1020] p-2 rounded-lg border border-white/[0.04]">
                  <div className="text-xs sm:text-sm font-bold text-[#F3EEE3]">{totalReachDisplay}</div>
                  <div className="text-[10px] text-[#9AA4B8] flex items-center justify-center space-x-1">
                    <Eye className="w-2.5 h-2.5 text-[#3FB68B]" />
                    <span>Reach</span>
                  </div>
                </div>
                <div className="bg-[#0A1020] p-2 rounded-lg border border-white/[0.04]">
                  <div className="text-xs sm:text-sm font-bold text-[#DFBE6E]">{totalLikes.toLocaleString()}</div>
                  <div className="text-[10px] text-[#9AA4B8] flex items-center justify-center space-x-1">
                    <Heart className="w-2.5 h-2.5 text-rose-400" />
                    <span>Likes</span>
                  </div>
                </div>
                <div className="bg-[#0A1020] p-2 rounded-lg border border-white/[0.04]">
                  <div className="text-xs sm:text-sm font-bold text-[#F3EEE3]">{totalShares.toLocaleString()}</div>
                  <div className="text-[10px] text-[#9AA4B8] flex items-center justify-center space-x-1">
                    <Share2 className="w-2.5 h-2.5 text-[#C8A24A]" />
                    <span>Shares</span>
                  </div>
                </div>
                <div className="bg-[#0A1020] p-2 rounded-lg border border-white/[0.04]">
                  <div className="text-xs sm:text-sm font-bold text-[#F3EEE3]">{totalComments.toLocaleString()}</div>
                  <div className="text-[10px] text-[#9AA4B8] flex items-center justify-center space-x-1">
                    <MessageCircle className="w-2.5 h-2.5 text-cyan-400" />
                    <span>Comments</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="px-4 py-2.5 bg-[#0D1526] border-b border-white/[0.06] flex items-center justify-between">
              <span className="text-xs text-[#9AA4B8]">Filter Platform:</span>
              <div className="flex items-center space-x-1 bg-[#111A2E] p-1 rounded-lg border border-white/[0.06]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'instagram', label: 'Instagram' },
                    { id: 'facebook', label: 'Facebook' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFilterPlatform(tab.id)}
                    className={`px-2.5 py-1 rounded text-xs transition-colors ${
                      filterPlatform === tab.id
                        ? 'bg-[#16223A] text-[#C8A24A] font-medium border border-[#C8A24A]/30'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Records List or Empty State */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {filteredRecords.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#9AA4B8]">
                  <div className="w-14 h-14 rounded-full bg-[#16223A] border border-white/10 flex items-center justify-center mb-3 text-[#C8A24A]">
                    <Clock className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base text-[#F3EEE3] mb-1">
                    No Records Found
                  </h4>
                  <p className="text-xs leading-relaxed max-w-xs">
                    No campaigns match the selected platform filter.
                  </p>
                </div>
              ) : (
                filteredRecords.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#111A2E] border border-white/[0.06] hover:border-[#C8A24A]/40 rounded-xl p-4 transition-all hover:bg-[#16223A] group space-y-3"
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2 mb-1">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${
                              item.status === 'Published'
                                ? 'bg-[#3FB68B]/15 text-[#3FB68B] border border-[#3FB68B]/30'
                                : item.status === 'Scheduled' || item.status === 'Pending'
                                ? 'bg-[#E0A93B]/15 text-[#E0A93B] border border-[#E0A93B]/40'
                                : item.status === 'In Progress'
                                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                                : item.status === 'Failed'
                                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                : 'bg-[#C8A24A]/15 text-[#C8A24A] border border-[#C8A24A]/30'
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="text-[11px] text-[#9AA4B8]">
                            {item.timestamp}
                          </span>
                        </div>
                        <h4 className="font-serif text-sm sm:text-base font-semibold text-[#F3EEE3] leading-snug group-hover:text-[#DFBE6E] transition-colors">
                          {item.title}
                        </h4>
                      </div>

                      {/* Platform Badges (Clickable links to exact published Reels/Posts) */}
                      <div className="flex items-center space-x-1.5 shrink-0">
                        {(item.platform === 'instagram' || item.platform === 'both') && (() => {
                          const igHref = item.instagramUrl || (item.postUrl && item.postUrl.includes('instagram.com') ? item.postUrl : null);
                          const igTitle = item.format === 'post' ? 'View Post on Instagram' : 'Watch Reel on Instagram';
                          return igHref ? (
                            <a
                              href={igHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={igTitle}
                              aria-label={igTitle}
                              className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 hover:border-rose-400/70 transition-colors"
                            >
                              <InstagramIcon className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span
                              title="Instagram (Not published yet)"
                              className="p-1.5 rounded bg-rose-500/5 text-rose-400/50 border border-rose-500/15"
                            >
                              <InstagramIcon className="w-3.5 h-3.5" />
                            </span>
                          );
                        })()}
                        {(item.platform === 'facebook' || item.platform === 'both') && (() => {
                          const fbHref = item.facebookUrl || (item.postUrl && item.postUrl.includes('facebook.com') ? item.postUrl : null);
                          const fbTitle = item.format === 'post' ? 'View Post on Facebook' : 'Watch Reel on Facebook';
                          return fbHref ? (
                            <a
                              href={fbHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={fbTitle}
                              aria-label={fbTitle}
                              className="p-1.5 rounded bg-blue-500/15 hover:bg-blue-500/30 text-blue-400 border border-blue-500/30 hover:border-blue-400/70 transition-colors"
                            >
                              <FacebookIcon className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span
                              title="Facebook (Not published yet)"
                              className="p-1.5 rounded bg-blue-500/5 text-blue-400/50 border border-blue-500/15"
                            >
                              <FacebookIcon className="w-3.5 h-3.5" />
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Spoken verbatim transcript excerpt */}
                    <div className="text-[11px] text-[#9AA4B8] italic bg-[#0A1020]/60 p-2.5 rounded-lg border border-white/[0.04]">
                      &ldquo;{item.transcript}&rdquo;
                    </div>

                    {/* Caption / Pending Post Data Preview */}
                    <p className="text-xs text-[#9AA4B8] line-clamp-3 whitespace-pre-wrap">
                      {item.status === 'Pending' && item.caption ? item.caption : item.captionExcerpt}
                    </p>

                    {item.status === 'Pending' && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#E0A93B]/10 border border-[#E0A93B]/30 text-[11px] text-[#E0A93B] flex items-center justify-between">
                        <span>Pending Future Post</span>
                        <span className="font-semibold">{item.scheduledFor || item.timestamp}</span>
                      </div>
                    )}

                    {/* Reel Video Preview (Available for 3 days after publish) */}
                    {item.mediaType === 'video' && item.mediaUrl && (
                      <div className="rounded-lg overflow-hidden border border-white/[0.08] bg-[#050811]">
                        <video
                          src={item.mediaUrl}
                          controls
                          preload="metadata"
                          className="w-full max-h-56 object-contain bg-black"
                        />
                        {item.mediaExpiresAt && (
                          <div className="px-2.5 py-1 text-[10px] text-[#DFBE6E] bg-[#0A1020] border-t border-white/[0.06] flex items-center justify-between">
                            <span>Reel Video Available</span>
                            <span>Auto-removes {item.mediaExpiresAt}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Archived Notice after 3-day Supabase cleanup */}
                    {item.mediaType === 'video' && item.mediaExpired && !item.mediaUrl && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#0A1020]/70 border border-white/[0.06] text-[10px] text-[#9AA4B8] flex items-center justify-between">
                        <span>Video removed from cloud after 3 days</span>
                        <span className="text-[#3FB68B] font-medium">Post &amp; Stats Preserved</span>
                      </div>
                    )}

                    {/* Engagement / Likes / Shares / Comments Cards */}
                    {item.status === 'Published' && (
                      <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.06] text-center text-[11px]">
                        <div className="bg-[#0A1020]/80 p-1.5 rounded border border-white/[0.03]">
                          <div className="font-bold text-rose-400 flex items-center justify-center space-x-1">
                            <Heart className="w-3 h-3 fill-rose-400/40" />
                            <span>{item.likes?.toLocaleString() || 0}</span>
                          </div>
                          <div className="text-[9px] text-[#9AA4B8]">Likes</div>
                        </div>

                        <div className="bg-[#0A1020]/80 p-1.5 rounded border border-white/[0.03]">
                          <div className="font-bold text-[#C8A24A] flex items-center justify-center space-x-1">
                            <Share2 className="w-3 h-3" />
                            <span>{item.shares?.toLocaleString() || 0}</span>
                          </div>
                          <div className="text-[9px] text-[#9AA4B8]">Shares</div>
                        </div>

                        <div className="bg-[#0A1020]/80 p-1.5 rounded border border-white/[0.03]">
                          <div className="font-bold text-cyan-400 flex items-center justify-center space-x-1">
                            <MessageCircle className="w-3 h-3" />
                            <span>{item.comments?.toLocaleString() || 0}</span>
                          </div>
                          <div className="text-[9px] text-[#9AA4B8]">Comments</div>
                        </div>

                        <div className="bg-[#0A1020]/80 p-1.5 rounded border border-white/[0.03]">
                          <div className="font-bold text-[#3FB68B] flex items-center justify-center space-x-1">
                            <Eye className="w-3 h-3" />
                            <span>{item.reach || item.views || '10K'}</span>
                          </div>
                          <div className="text-[9px] text-[#9AA4B8]">Reach</div>
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
                      <span className="text-[#DFBE6E] font-medium text-[11px]">
                        {item.format.toUpperCase()} · {item.platform === 'both' ? 'IG + FB' : item.platform.toUpperCase()}
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {item.status === 'Published' && item.mediaUrl && !item.mediaExpired && (
                          <button
                            type="button"
                            disabled={downloadingId === item.id}
                            onClick={() => handleDownloadMedia(item)}
                            className="text-[#3FB68B] hover:text-[#5eead4] flex items-center space-x-1 px-2.5 py-1 rounded bg-[#3FB68B]/10 hover:bg-[#3FB68B]/20 border border-[#3FB68B]/30 transition-colors disabled:opacity-50"
                            title="Download published reel/media"
                          >
                            <Download className="w-3 h-3" />
                            <span>{downloadingId === item.id ? 'Saving...' : 'Download'}</span>
                          </button>
                        )}
                        {(item.status === 'Pending' || item.status === 'Scheduled' || item.status === 'Failed') && onDeleteRecord && (
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={async () => {
                              setDeletingId(item.id);
                              try {
                                await onDeleteRecord(item.id);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            className="text-rose-400 hover:text-rose-300 flex items-center space-x-1 px-2.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors disabled:opacity-50"
                            title="Delete scheduled reel and free this day's slot"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{deletingId === item.id ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        )}
                        {onRerunTopic && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onRerunTopic(item.transcript);
                            }}
                            className="text-[#9AA4B8] hover:text-[#C8A24A] flex items-center space-x-1 px-2 py-1 rounded bg-white/[0.03] hover:bg-white/[0.06] transition-colors"
                          >
                            <Repeat2 className="w-3 h-3" />
                            <span>Re-run</span>
                          </button>
                        )}
                        {onSelectRecord && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectRecord(item);
                            }}
                            className="text-[#C8A24A] hover:text-[#DFBE6E] flex items-center space-x-1 font-semibold"
                          >
                            <span>Inspect</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-white/[0.08] bg-[#111A2E] text-center text-[11px] text-[#9AA4B8]">
              High Court Bar Association Lahore Archive · Connected to Meta Graph API
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
