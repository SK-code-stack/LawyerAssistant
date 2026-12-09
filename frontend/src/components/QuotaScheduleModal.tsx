import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Calendar, Clock, X, CheckCircle2, Video } from 'lucide-react';
import { FormatChoice, PlatformChoice } from '../types';
import { api } from '../services/api';

interface QuotaScheduleModalProps {
  isOpen: boolean;
  alertMessage: string;
  initialCommand: string;
  initialPlatform?: PlatformChoice;
  initialFormat?: FormatChoice;
  initialDuration?: number;
  onClose: () => void;
  onScheduled: (scheduledLabel: string) => void;
}

export const QuotaScheduleModal: React.FC<QuotaScheduleModalProps> = ({
  isOpen,
  alertMessage,
  initialCommand,
  initialPlatform = 'both',
  initialFormat = 'reel',
  initialDuration = 10,
  onClose,
  onScheduled,
}) => {
  const getTomorrowDateStr = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  };

  const getTodayDateStr = () => {
    return new Date().toISOString().split('T')[0];
  };

  const [dateVal, setDateVal] = useState<string>(getTomorrowDateStr());
  const [timeVal, setTimeVal] = useState<string>('18:00');
  const [platform, setPlatform] = useState<PlatformChoice>(initialPlatform);
  const [format, setFormat] = useState<FormatChoice>(initialFormat);
  const [duration, setDuration] = useState<number>(initialDuration);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDateVal(getTomorrowDateStr());
      setTimeVal('18:00');
      setPlatform(initialPlatform);
      setFormat(initialFormat);
      setDuration(initialDuration);
      setErrorMsg(null);
    }
  }, [isOpen, initialPlatform, initialFormat, initialDuration]);

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateVal || !timeVal) {
      setErrorMsg('Please select both a future date and time.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const isoLocal = `${dateVal}T${timeVal}:00`;
      const saved = await api.schedulePendingJob({
        command: initialCommand,
        scheduled_for: isoLocal,
        platform,
        format,
        duration: format === 'post' ? 10 : duration,
      });
      onScheduled(saved.scheduledTimeText || `${dateVal} at ${timeVal}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not schedule pending post.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto pointer-events-none"
          >
            <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-[#111A2E] border border-[#E0A93B]/40 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] overflow-hidden pointer-events-auto relative">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#E0A93B] to-transparent opacity-80" />

              {/* Header Alert */}
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-start justify-between gap-3 bg-[#0D1526]">
                <div className="flex items-start space-x-3">
                  <div className="w-9 h-9 rounded-lg bg-[#E0A93B]/15 border border-[#E0A93B]/40 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-5 h-5 text-[#E0A93B]" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#F3EEE3]">
                      Daily Limit Reached
                    </h3>
                    <p className="text-xs text-[#E0A93B] mt-0.5 leading-relaxed">
                      {alertMessage}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="p-1.5 rounded-lg bg-[#0A1020] border border-white/10 text-[#9AA4B8] hover:text-[#F3EEE3]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSaveSchedule}>
                <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                  <div className="bg-[#0A1020] border border-white/[0.08] rounded-xl p-3 space-y-1">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8A24A]">
                      Save &amp; Schedule This Prompt for a Future Date?
                    </span>
                    <p className="text-xs text-[#F3EEE3] italic">
                      &ldquo;{initialCommand}&rdquo;
                    </p>
                  </div>

                  {/* Date & Time Pickers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="sched-date" className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5 flex items-center space-x-1">
                        <Calendar className="w-3.5 h-3.5 text-[#C8A24A]" />
                        <span>Future Date</span>
                      </label>
                      <input
                        id="sched-date"
                        type="date"
                        min={getTodayDateStr()}
                        value={dateVal}
                        onChange={(e) => setDateVal(e.target.value)}
                        required
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3 py-2.5 text-sm text-[#F3EEE3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="sched-time" className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5 flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5 text-[#C8A24A]" />
                        <span>Time (PKT)</span>
                      </label>
                      <input
                        id="sched-time"
                        type="time"
                        value={timeVal}
                        onChange={(e) => setTimeVal(e.target.value)}
                        required
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3 py-2.5 text-sm text-[#F3EEE3] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Platform & Format */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
                        Platform
                      </label>
                      <select
                        value={platform}
                        onChange={(e) => setPlatform(e.target.value as PlatformChoice)}
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3 py-2.5 text-sm text-[#F3EEE3] focus:outline-none"
                      >
                        <option value="both">Instagram &amp; Facebook</option>
                        <option value="instagram">Instagram</option>
                        <option value="facebook">Facebook</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
                        Format
                      </label>
                      <select
                        value={format}
                        onChange={(e) => setFormat(e.target.value as FormatChoice)}
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3 py-2.5 text-sm text-[#F3EEE3] focus:outline-none"
                      >
                        <option value="reel">Reel (Video + 3s Card)</option>
                        <option value="post">Post (Graphic)</option>
                        <option value="both">Both</option>
                      </select>
                    </div>
                  </div>

                  {(format === 'reel' || format === 'both') && (
                    <div className="bg-[#0A1020] border border-white/[0.08] rounded-xl p-3 flex items-center justify-between">
                      <span className="text-xs text-[#9AA4B8] flex items-center space-x-1.5">
                        <Video className="w-3.5 h-3.5 text-[#C8A24A]" />
                        <span>Video Duration ({duration}s + 3s Card = {duration + 3}s)</span>
                      </span>
                      <select
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className="bg-[#16223A] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-[#F3EEE3]"
                      >
                        {[10, 20, 30, 60, 90].map((s) => (
                          <option key={s} value={s}>{s}s (+3s)</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                      {errorMsg}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1526] flex items-center justify-end space-x-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-[#C8A24A] hover:bg-[#DFBE6E] text-[#0A1020] text-xs font-semibold shadow-[0_0_15px_rgba(200,162,74,0.3)] flex items-center space-x-1.5 transition-all disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save & Schedule Pending'}</span>
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
