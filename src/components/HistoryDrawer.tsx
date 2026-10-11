import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HistoryRecord } from '../types';
import { X, Calendar, Share2, CheckCircle2, Clock, History as HistoryIcon, ArrowUpRight } from 'lucide-react';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  records: HistoryRecord[];
  onSelectRecord?: (record: HistoryRecord) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  records,
  onSelectRecord,
}) => {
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
            className="fixed top-0 right-0 bottom-0 w-full max-w-md bg-[#0D1526] border-l border-white/[0.08] shadow-2xl z-50 flex flex-col select-none"
          >
            {/* Header */}
            <div className="p-5 border-b border-white/[0.08] flex items-center justify-between bg-[#111A2E]">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#16223A] border border-[#C8A24A]/40 flex items-center justify-center">
                  <HistoryIcon className="w-4 h-4 text-[#C8A24A]" />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#F3EEE3]">
                    Social Media History
                  </h3>
                  <p className="text-xs text-[#9AA4B8]">
                    Archive of published & scheduled advisories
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

            {/* Records List or Empty State */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {records.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#9AA4B8]">
                  <div className="w-14 h-14 rounded-full bg-[#16223A] border border-white/10 flex items-center justify-center mb-3 text-[#C8A24A]">
                    <Clock className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base text-[#F3EEE3] mb-1">
                    No Records Yet
                  </h4>
                  <p className="text-xs leading-relaxed max-w-xs">
                    Your published campaigns and scheduled broadcasts will appear here in chronological order.
                  </p>
                </div>
              ) : (
                records.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#111A2E] border border-white/[0.06] hover:border-[#C8A24A]/40 rounded-xl p-4 transition-all hover:bg-[#16223A] group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h4 className="font-serif text-sm font-semibold text-[#F3EEE3] leading-snug group-hover:text-[#DFBE6E] transition-colors">
                        {item.title}
                      </h4>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${
                          item.status === 'Published'
                            ? 'bg-[#3FB68B]/15 text-[#3FB68B] border border-[#3FB68B]/30'
                            : 'bg-[#C8A24A]/15 text-[#C8A24A] border border-[#C8A24A]/30'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    {/* Spoken verbatim transcript excerpt */}
                    <div className="text-[11px] text-[#9AA4B8] italic mb-2.5 bg-[#0A1020]/60 p-2 rounded-lg border border-white/[0.04]">
                      &ldquo;{item.transcript}&rdquo;
                    </div>

                    {/* Metadata tags */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#9AA4B8] mb-2">
                      <span className="capitalize px-2 py-0.5 bg-[#16223A] rounded border border-white/[0.06]">
                        {item.platform === 'both' ? 'IG + FB' : item.platform}
                      </span>
                      <span className="capitalize px-2 py-0.5 bg-[#16223A] rounded border border-white/[0.06]">
                        {item.format}
                      </span>
                      <span className="px-2 py-0.5 bg-[#16223A] rounded border border-white/[0.06]">
                        {item.timestamp}
                      </span>
                    </div>

                    {/* Engagement Metrics */}
                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
                      <span className="text-[#DFBE6E] font-medium">
                        {item.engagement}
                      </span>
                      <span className="text-[#9AA4B8] text-[10px] group-hover:text-[#F3EEE3] flex items-center space-x-0.5">
                        <span>Details</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-white/[0.08] bg-[#111A2E] text-center text-[11px] text-[#9AA4B8]">
              High Court Bar Association Lahore Archive
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
