import React from 'react';
import { AlertCircle, RefreshCw, X, MicOff, WifiOff } from 'lucide-react';

interface ErrorBannerProps {
  type: 'mic_denied' | 'network' | 'unsupported' | 'general';
  message: string;
  onRetry?: () => void;
  onDismiss: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  type,
  message,
  onRetry,
  onDismiss,
}) => {
  const getIcon = () => {
    switch (type) {
      case 'mic_denied':
        return <MicOff className="w-5 h-5 text-[#E0A93B]" />;
      case 'network':
        return <WifiOff className="w-5 h-5 text-[#E0A93B]" />;
      default:
        return <AlertCircle className="w-5 h-5 text-[#E0A93B]" />;
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 mb-4 select-none">
      <div className="bg-[#16223A] border border-[#E0A93B]/40 rounded-xl p-3.5 shadow-lg flex items-start justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="p-1 rounded-lg bg-[#E0A93B]/10 shrink-0 mt-0.5">
            {getIcon()}
          </div>
          <div className="text-xs sm:text-sm">
            <span className="font-semibold text-[#E0A93B] block mb-0.5">
              Notice
            </span>
            <p className="text-[#F3EEE3]/90 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          {onRetry && (
            <button
              onClick={onRetry}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#C8A24A] bg-[#0A1020] border border-[#C8A24A]/30 hover:bg-[#C8A24A]/10 flex items-center space-x-1 transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
          <button
            onClick={onDismiss}
            aria-label="Dismiss banner"
            className="p-1.5 rounded-lg text-[#9AA4B8] hover:text-[#F3EEE3] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
