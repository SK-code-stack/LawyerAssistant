import React from 'react';
import { AlertCircle, RefreshCw, X, MicOff, WifiOff } from 'lucide-react';

interface ErrorBannerProps {
  type: 'mic_denied' | 'network' | 'unsupported' | 'general';
  message: string;
  onRetry?: () => void;
  onDismiss: () => void;
}

function formatFriendlyError(raw: string): string {
  const text = (raw || '').trim();
  const lower = text.toLowerCase();

  if (lower.includes('instagram container') || lower.includes('timed out waiting for instagram')) {
    return 'Instagram is taking longer than usual to finish processing your video. Please wait a moment and tap Retry.';
  }
  if (lower.includes('504') || lower.includes('timeout') || lower.includes('timed out') || lower.includes('invocation_timeout')) {
    return 'The server took too long to respond. Please wait a few seconds and tap Retry.';
  }
  if (lower.includes('failed to fetch') || lower.includes('unable to reach') || lower.includes('networkerror') || lower.includes('502')) {
    return 'Unable to connect to the server right now. Please check your internet connection and try again.';
  }
  if (lower.includes('image_url') || lower.includes('media is still generating')) {
    return 'Your video or image is still being prepared. Please wait until it finishes before publishing.';
  }
  if (lower.includes('non-json response') || lower.includes('traceback') || (text.includes('{') && text.includes('}'))) {
    return 'Something went wrong while processing your request. Please tap Retry in a moment.';
  }
  return text;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  type,
  message,
  onRetry,
  onDismiss,
}) => {
  const friendlyMessage = formatFriendlyError(message);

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
    <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 mb-4 select-none">
      <div className="bg-[#16223A] border border-[#E0A93B]/40 rounded-xl p-3 sm:p-3.5 shadow-lg flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 overflow-hidden">
        <div className="flex items-start space-x-2.5 sm:space-x-3 min-w-0 flex-1">
          <div className="p-1 rounded-lg bg-[#E0A93B]/10 shrink-0 mt-0.5">
            {getIcon()}
          </div>
          <div className="text-xs sm:text-sm min-w-0 flex-1">
            <span className="font-semibold text-[#E0A93B] block mb-0.5">
              Notice
            </span>
            <p className="text-[#F3EEE3]/90 leading-relaxed break-words">
              {friendlyMessage}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end space-x-2 shrink-0 self-end sm:self-start">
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
