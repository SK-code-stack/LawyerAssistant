import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  OrbState,
  LanguageMode,
  PlatformChoice,
  FormatChoice,
  ScheduleChoice,
  SocialJob,
  HistoryRecord,
  HistorySyncError,
  HistoryTotals,
} from './types';
import { parseSpokenCommand, generateMockJob } from './services/mockData';
import {
  api,
  ActiveJobError,
  QuotaExceededError,
  AuthUser,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  clearAuthSession,
} from './services/api';
import { AuthScreen } from './components/AuthScreen';
import {
  startListening,
  stopListening,
  cancelListening,
  voiceService,
} from './services/voiceStub';
import { Header } from './components/Header';
import { AvatarOrb } from './components/AvatarOrb';
import { ConfirmationCard } from './components/ConfirmationCard';
import { WorkFloor } from './components/WorkFloor';
import { PreviewModal } from './components/PreviewModal';
import { CommandBar } from './components/CommandBar';
import { HistoryDrawer } from './components/HistoryDrawer';
import { SettingsModal } from './components/SettingsModal';
import { QuotaScheduleModal } from './components/QuotaScheduleModal';
import { ErrorBanner } from './components/ErrorBanner';
import { useNavigationHistory, NavScreenId } from './hooks/useNavigationHistory';

export function App() {
  // Authentication state
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => getStoredUser());
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(() =>
    Boolean(getAccessToken() || getRefreshToken())
  );
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Main state machine
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [micVolume, setMicVolume] = useState<number>(0);
  const [transcript, setTranscript] = useState<string>('');
  const [promptText, setPromptText] = useState<string>('');
  const [selectedMediaFile, setSelectedMediaFile] = useState<File | null>(null);
  const [isSilentWarning, setIsSilentWarning] = useState<boolean>(false);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('auto');
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Active Job flow states
  const [activeJob, setActiveJob] = useState<SocialJob | null>(null);
  const [showConfirmation, setShowConfirmation] = useState<boolean>(false);
  const [showWorkFloor, setShowWorkFloor] = useState<boolean>(false);
  const [showPreview, setShowPreview] = useState<boolean>(false);

  // History & Settings Modals
  const [historyList, setHistoryList] = useState<HistoryRecord[]>([]);
  const [historyTotals, setHistoryTotals] = useState<HistoryTotals | undefined>(undefined);
  const [historySyncErrors, setHistorySyncErrors] = useState<HistorySyncError[]>([]);
  const [historySyncedAt, setHistorySyncedAt] = useState<string | undefined>(undefined);
  const [isHistoryRefreshing, setIsHistoryRefreshing] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const isHistoryFetchingRef = useRef<boolean>(false);
  const pendingForceSyncRef = useRef<boolean>(false);

  const refreshHistory = useCallback(async (forceSync = false, silent = false) => {
    if (isHistoryFetchingRef.current) {
      if (forceSync) pendingForceSyncRef.current = true;
      return;
    }
    isHistoryFetchingRef.current = true;
    if (!silent) {
      setIsHistoryRefreshing(true);
    }
    try {
      const res = await api.fetchHistory(forceSync);
      setHistoryList(res.records);
      setHistoryTotals(res.totals);
      setHistorySyncErrors(res.sync_errors || []);
      if (res.synced_at) {
        setHistorySyncedAt(res.synced_at);
      }
    } catch (err) {
      console.warn('History refresh warning:', err);
    } finally {
      isHistoryFetchingRef.current = false;
      if (!silent) {
        setIsHistoryRefreshing(false);
      }
      if (pendingForceSyncRef.current) {
        pendingForceSyncRef.current = false;
        void refreshHistory(true, true);
      }
    }
  }, []);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [outroAddsExtra, setOutroAddsExtra] = useState<boolean>(true);
  const [leaveConfirmScreen, setLeaveConfirmScreen] = useState<NavScreenId | null>(null);
  const previewDirtyRef = useRef<boolean>(false);
  const previewBusyRef = useRef<boolean>(false);
  const activeJobStatusRef = useRef<string | undefined>(undefined);
  activeJobStatusRef.current = activeJob?.status;

  const handleRestoreScreen = useCallback((targetScreen: NavScreenId, fromScreen: NavScreenId) => {
    voiceService.stopSpeaking();
    if (fromScreen === 'history') setIsHistoryOpen(false);
    if (fromScreen === 'settings') setIsSettingsOpen(false);
    if (fromScreen === 'quota') setQuotaModalState((prev) => ({ ...prev, isOpen: false }));

    if (targetScreen === 'home') {
      setIsHistoryOpen(false);
      setIsSettingsOpen(false);
      setQuotaModalState((prev) => ({ ...prev, isOpen: false }));
      setShowConfirmation(false);
      setShowWorkFloor(false);
      setShowPreview(false);
      setOrbState('idle');
    } else if (targetScreen === 'confirmation') {
      setShowPreview(false);
      setShowWorkFloor(false);
      setShowConfirmation(true);
    } else if (targetScreen === 'workfloor') {
      setShowPreview(false);
      setShowConfirmation(false);
      setShowWorkFloor(true);
    } else if (targetScreen === 'preview') {
      setShowConfirmation(false);
      setShowWorkFloor(false);
      setShowPreview(true);
      setOrbState('done');
    } else if (targetScreen === 'history') {
      setIsHistoryOpen(true);
    } else if (targetScreen === 'settings') {
      setIsSettingsOpen(true);
    }
  }, []);

  const shouldConfirmLeave = useCallback((screen: NavScreenId) => {
    if (screen === 'preview') {
      return previewDirtyRef.current || previewBusyRef.current;
    }
    if (screen === 'history') {
      return isHistoryFetchingRef.current;
    }
    if (screen === 'workfloor') {
      return activeJobStatusRef.current === 'processing';
    }
    return false;
  }, []);

  const {
    currentScreen,
    canGoBack,
    navigateTo,
    goBack,
    resetToHome,
  } = useNavigationHistory({
    onRestoreScreen: handleRestoreScreen,
    shouldConfirmLeave,
    onRequestLeaveConfirm: (screen) => setLeaveConfirmScreen(screen),
  });

  // Quota Limit -> Schedule Pending Modal
  const [quotaModalState, setQuotaModalState] = useState<{
    isOpen: boolean;
    message: string;
    command: string;
    platform?: PlatformChoice;
    format?: FormatChoice;
    duration?: number;
  }>({
    isOpen: false,
    message: '',
    command: '',
  });

  // Error banners
  const [errorState, setErrorState] = useState<{
    type: 'mic_denied' | 'network' | 'unsupported' | 'general';
    message: string;
  } | null>(null);

  // Keyboard shortcut listener: Space to toggle listening (if not typing in text field)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if focus is in an input or textarea
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (orbState === 'idle') {
          handleStartListening();
        } else if (orbState === 'listening') {
          handleSubmitListening();
        }
      } else if (e.code === 'Escape') {
        if (leaveConfirmScreen) {
          setLeaveConfirmScreen(null);
        } else if (canGoBack) {
          goBack();
        } else if (orbState === 'listening') {
          handleCancelListening();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [orbState, canGoBack, goBack, leaveConfirmScreen]);

  // Verify JWT session on mount & listen for expired/blacklisted token events
  useEffect(() => {
    const handleAuthExpired = () => {
      clearAuthSession();
      setAuthUser(null);
      setSessionNotice('Your session has expired or was signed out. Please sign in again.');
    };
    window.addEventListener('auth:expired', handleAuthExpired);

    if (getAccessToken() || getRefreshToken()) {
      api.fetchMe()
        .then((user) => {
          if (user) {
            setAuthUser(user);
          } else {
            clearAuthSession();
            setAuthUser(null);
          }
        })
        .catch(() => {
          clearAuthSession();
          setAuthUser(null);
        })
        .finally(() => setIsAuthChecking(false));
    } else {
      setIsAuthChecking(false);
    }

    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  // Periodically trigger due scheduled jobs (when app is open) so scheduled reels auto-generate & publish
  useEffect(() => {
    if (!authUser) return;
    const runScheduledCheck = () => {
      api.processScheduledJobs().then((res) => {
        if (res.count > 0) {
          refreshHistory(true);
        }
      }).catch(() => {});
    };
    runScheduledCheck();
    const timer = window.setInterval(runScheduledCheck, 30000);
    return () => window.clearInterval(timer);
  }, [authUser]);

  // Automated testing / screenshot hooks
  useEffect(() => {
    (window as any).__triggerListening = (text: string) => {
      setErrorState(null);
      setOrbState('listening');
      setTranscript(text);
    };
    (window as any).__triggerConfirmation = (text: string) => {
      processCommandText(text);
    };
    (window as any).__triggerPreview = (topic: string) => {
      const job = generateMockJob(topic, 'both', 'reel', topic, 'now');
      setActiveJob(job);
      setShowConfirmation(false);
      setShowWorkFloor(false);
      setShowPreview(true);
      setOrbState('done');
      navigateTo('preview');
    };
    (window as any).__openHistory = () => {
      setIsHistoryOpen(true);
      navigateTo('history');
      refreshHistory(true);
    };

    // Load persistent history and admin config from Django Neon backend once authenticated
    if (!authUser) return;
    refreshHistory(false);
    api.fetchQuota().then((q) => {
      if (q?.config && typeof q.config.outro_adds_extra_duration === 'boolean') {
        setOutroAddsExtra(q.config.outro_adds_extra_duration);
      }
    }).catch(console.warn);
  }, [authUser]);

  // Voice Recognition Flow
  const handleStartListening = useCallback(async () => {
    setErrorState(null);
    setTranscript('');
    setIsSilentWarning(false);
    setOrbState('listening');

    const success = await startListening(languageMode, {
      onInterimResult: (currentText) => {
        setTranscript(currentText);
      },
      onFinalResult: (finalText) => {
        setTranscript(finalText);
      },
      onVolumeChange: (vol) => {
        setMicVolume(vol);
      },
      onSilenceNotice: (isSilent) => {
        setIsSilentWarning(isSilent);
      },
      onError: (errMessage) => {
        console.warn('Voice notice:', errMessage);
        // Do not force idle; keep listening active so mobile advocate sees transcript box and controls
      },
      onStateChange: (state) => {
        if (state === 'idle' && orbState === 'listening') {
          // Keep current state unless explicitly transitioned
        }
      },
    });
  }, [languageMode, orbState]);

  const handleSubmitListening = useCallback(() => {
    const finalWords = stopListening();
    const spoken = (finalWords || transcript).trim();
    setOrbState('idle');

    if (spoken) {
      setPromptText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
    } else if (!promptText.trim() && selectedMediaFile) {
      setPromptText(`Create caption and hashtags for ${selectedMediaFile.name}`);
    }
  }, [transcript, promptText, selectedMediaFile]);

  const handleCancelListening = useCallback(() => {
    cancelListening();
    setTranscript('');
    setOrbState('idle');
  }, []);

  // Process typed or reviewed voice command through Chief of Staff logic
  const processCommandText = async (commandText: string, mediaFile?: File | null) => {
    // Reuse cached job if user came back and did not change the prompt or attach a new file (zero API cost)
    if (
      activeJob &&
      !mediaFile &&
      activeJob.transcript.trim() === commandText.trim()
    ) {
      setShowConfirmation(true);
      setShowWorkFloor(false);
      setShowPreview(false);
      setOrbState('idle');
      navigateTo('confirmation');
      return;
    }

    setOrbState('thinking');
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowPreview(false);

    try {
      // Connect to Django backend with fallback
      const job = await api.submitCommand(commandText, mediaFile);
      setActiveJob(job);
      setOrbState('speaking');

      // Speak avatar reply aloud (if unmuted)
      voiceService.speak(job.avatarReply, () => {
        setOrbState('idle');
      });

      setShowConfirmation(true);
      navigateTo('confirmation');
    } catch (err: any) {
      if (err instanceof ActiveJobError) {
        // Concurrency Lock: Advocate has an active in-progress job
        setErrorState({
          type: 'general',
          message: `${err.message} Automatically resuming ongoing campaign.`,
        });
        setActiveJob(err.activeJob);
        setOrbState('working');
        setShowWorkFloor(true);
        navigateTo('workfloor');
        return;
      }

      if (err instanceof QuotaExceededError) {
        // Daily Quota reached -> show alert and offer to save & schedule for a future date
        setQuotaModalState({
          isOpen: true,
          message: err.message,
          command: commandText,
        });
        navigateTo('quota');
        setOrbState('idle');
        return;
      }

      setErrorState({
        type: 'general',
        message: err?.message || 'Could not process command. Please try again.',
      });
      setOrbState('idle');
    }
  };

  // Advocate approves the Confirmation Card
  const handleApproveConfirmation = async (data: {
    topic: string;
    platform: PlatformChoice;
    format: FormatChoice;
    duration?: number;
    audioLanguage?: 'english' | 'urdu';
    schedule: ScheduleChoice;
    customDate?: string;
    customTime?: string;
  }) => {
    if (!activeJob) return;

    const isScheduledFuture = data.schedule !== 'now';

    try {
      setShowConfirmation(false);
      setOrbState('working');
      if (!isScheduledFuture) {
        setShowWorkFloor(true);
        navigateTo('workfloor');
      }

      const updatedJob = await api.approveJob(activeJob.id, {
        topic: data.topic,
        platform: data.platform,
        format: data.format,
        duration: data.duration,
        audioLanguage: data.audioLanguage,
        schedule: data.schedule,
        customDate: data.customDate,
        customTime: data.customTime,
      });

      if (updatedJob.status === 'pending') {
        setShowWorkFloor(false);
        setActiveJob(null);
        setOrbState('idle');
        resetToHome();
        refreshHistory(true);
        setErrorState({
          type: 'general',
          message: `Scheduled for ${updatedJob.scheduledTimeText || 'selected time'}. It will generate and publish automatically without further approval.`,
        });
        return;
      }

      if ((updatedJob.isUserUploaded || updatedJob.mediaUrl) && updatedJob.status === 'completed') {
        setShowWorkFloor(false);
        setActiveJob(updatedJob);
        setShowPreview(true);
        setOrbState('done');
        navigateTo('preview');
        return;
      }

      setActiveJob(updatedJob);
    } catch (err: any) {
      if (err instanceof QuotaExceededError) {
        setQuotaModalState({
          isOpen: true,
          message: err.message,
          command: activeJob.transcript || data.topic,
          platform: data.platform,
          format: data.format,
          duration: data.duration,
        });
        navigateTo('quota');
        setShowWorkFloor(false);
        setOrbState('idle');
      } else {
        setErrorState({
          type: 'general',
          message: err?.message || 'Could not start generation. Please try again.',
        });
        setShowWorkFloor(false);
        setOrbState('idle');
      }
    }
  };

  // Tiny office completes work
  const handleWorkFloorComplete = useCallback((completedJob?: SocialJob) => {
    if (completedJob) {
      setActiveJob(completedJob);
    }
    setShowWorkFloor(false);
    setShowPreview(true);
    navigateTo('preview');
    setOrbState('speaking');
    voiceService.speak('The drafts and Bar Council compliance verifications are ready for your inspection, sir.', () => {
      setOrbState('done');
    });
  }, [navigateTo]);

  const handleWorkFloorFail = useCallback((errorMessage: string) => {
    setShowWorkFloor(false);
    setOrbState('idle');
    resetToHome();
    setErrorState({
      type: 'general',
      message: errorMessage,
    });
  }, [resetToHome]);

  // Advocate publishes now
  const handlePublishNow = async (): Promise<boolean> => {
    if (!activeJob) return false;

    const result = await api.publishJob(activeJob.id, activeJob.caption);
    if (!result.success) {
      setErrorState({
        type: 'general',
        message: result.error || 'Publishing to Meta failed. Please check your Meta credentials in Settings.',
      });
      return false;
    }

    setOrbState('done');

    // Append or refresh history records
    const newRecord: HistoryRecord = {
      id: activeJob.id,
      title: activeJob.detectedTopic,
      transcript: activeJob.transcript,
      platform: activeJob.platform,
      format: activeJob.format,
      timestamp: 'Just now',
      status: activeJob.schedule === 'now' ? 'Published' : 'Scheduled',
      engagement: activeJob.schedule === 'now' ? 'Live · 0 likes · 0 shares' : `Scheduled for ${activeJob.schedule}`,
      captionExcerpt: activeJob.caption.slice(0, 85) + '...',
      likes: 0,
      shares: 0,
      comments: 0,
      views: '0',
      reach: '0',
      postUrl: result.url || (activeJob.platform === 'facebook' ? 'https://facebook.com/ranashujaafarooqadv' : 'https://instagram.com/rana_shujaa_farooq_adv'),
      mediaUrl: activeJob.mediaUrl,
      mediaType: activeJob.mediaType,
    };

    setHistoryList((prev) => [newRecord, ...prev]);

    // Refresh from database
    refreshHistory(false);
    return true;
  };

  const handleDismissToCommandDesk = () => {
    voiceService.stopSpeaking();
    setIsHistoryOpen(false);
    setIsSettingsOpen(false);
    setQuotaModalState((prev) => ({ ...prev, isOpen: false }));
    setShowPreview(false);
    setShowWorkFloor(false);
    setShowConfirmation(false);
    setActiveJob(null);
    setTranscript('');
    setOrbState('idle');
    resetToHome();
  };

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      voiceService.setSoundMuted(next);
      if (next && orbState === 'speaking') {
        setOrbState(showPreview ? 'done' : 'idle');
      }
      return next;
    });
  }, [orbState, showPreview]);

  const handleSelectHistoryRecord = (record: HistoryRecord) => {
    const baseJob = generateMockJob(
      record.transcript,
      record.platform,
      record.format,
      record.title,
      'now'
    );
    const hydratedJob: SocialJob = {
      ...baseJob,
      id: record.id,
      caption: record.caption || baseJob.caption,
      mediaUrl: record.mediaUrl ?? baseJob.mediaUrl,
      mediaType: record.mediaType ?? baseJob.mediaType,
      status:
        record.status === 'Published'
          ? 'published'
          : record.status === 'Scheduled' || record.status === 'Pending'
          ? 'pending'
          : record.status === 'In Progress'
          ? 'processing'
          : record.status === 'Failed'
          ? 'failed'
          : 'completed',
    };
    setActiveJob(hydratedJob);
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowPreview(true);
    setOrbState('done');
    navigateTo('preview');

    // Hydrate full live job details from backend when available
    api.getJobStatus(record.id).then((liveJob) => {
      if (liveJob) {
        setActiveJob(liveJob);
      }
    }).catch(() => {});
  };

  const handleLanguageChange = (mode: LanguageMode) => {
    setLanguageMode(mode);
    voiceService.setLanguageMode(mode);
  };

  const handleLogout = () => {
    void api.logout();
    setAuthUser(null);
    setActiveJob(null);
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowPreview(false);
    setIsHistoryOpen(false);
    setIsSettingsOpen(false);
    setHistoryList([]);
    setSessionNotice(null);
    resetToHome();
  };

  const hasActiveJob = showConfirmation || showWorkFloor || showPreview;

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-[#0A1020] text-[#F3EEE3] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#C8A24A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[#9AA4B8]">Verifying Chambers session...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        sessionNotice={sessionNotice}
        onAuthenticated={(user) => {
          setSessionNotice(null);
          setAuthUser(user);
        }}
      />
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#0A1020] text-[#F3EEE3] flex flex-col law-firm-vignette relative overflow-x-clip ${
        hasActiveJob
          ? 'pb-36 sm:pb-32'
          : orbState === 'listening' || orbState === 'thinking'
          ? 'pb-40 sm:pb-36 lg:pb-0 lg:h-screen lg:overflow-hidden'
          : 'pb-32 lg:pb-0 lg:h-screen lg:overflow-hidden'
      }`}
    >
      {/* 1. Dignified Law-Firm Header */}
      <Header
        canGoBack={canGoBack}
        onBack={() => goBack(false)}
        onGoHome={handleDismissToCommandDesk}
        onOpenHistory={() => {
          setIsHistoryOpen(true);
          navigateTo('history');
          refreshHistory(true);
        }}
        onOpenSettings={() => {
          setIsSettingsOpen(true);
          navigateTo('settings');
        }}
        historyCount={historyList.length}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onLogout={handleLogout}
      />

      {/* Main Single Centered Column */}
      <main
        className={`flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 flex flex-col items-center ${
          hasActiveJob
            ? 'pt-4 sm:pt-6 overflow-y-auto'
            : orbState === 'listening' || orbState === 'thinking'
            ? 'justify-start pt-2 sm:pt-4 pb-36 sm:pb-32 lg:pb-24 overflow-y-auto lg:overflow-hidden'
            : 'justify-center py-2 lg:py-0 pb-32 lg:pb-28 overflow-y-auto lg:overflow-hidden'
        }`}
      >
        {/* Error / System Banner */}
        {errorState && (
          <ErrorBanner
            type={errorState.type}
            message={errorState.message}
            onRetry={() => {
              setErrorState(null);
              handleStartListening();
            }}
            onDismiss={() => setErrorState(null)}
          />
        )}

        {/* 2. Hero Avatar Orb (Always visible on mobile & desktop with smooth compact transition) */}
        <section
          aria-label="Chief of Staff Avatar"
          className={`w-full flex justify-center transition-all ${
            hasActiveJob
              ? 'mb-2 sm:mb-4'
              : orbState === 'listening' || orbState === 'thinking'
              ? 'my-1 sm:my-2'
              : 'my-2 sm:my-4 lg:my-3'
          }`}
        >
          <AvatarOrb
            state={orbState}
            micVolume={micVolume}
            transcript={transcript}
            isSilentWarning={isSilentWarning}
            compact={showConfirmation || showWorkFloor || showPreview}
            languageMode={languageMode}
            onLanguageChange={handleLanguageChange}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onTap={() => {
              if (orbState === 'idle') {
                handleStartListening();
              } else if (orbState === 'listening') {
                handleSubmitListening();
              } else if (orbState === 'done') {
                handleDismissToCommandDesk();
              }
            }}
            onCancel={handleCancelListening}
          />
        </section>

        {/* 3. Confirmation Card (Step 2) */}
        <AnimatePresence mode="wait">
          {showConfirmation && activeJob && (
            <motion.section
              key="confirmation-step"
              aria-label="Campaign Confirmation"
              className="w-full"
            >
              <ConfirmationCard
                avatarReply={activeJob.avatarReply}
                initialTopic={activeJob.detectedTopic}
                initialPlatform={activeJob.platform}
                initialFormat={activeJob.format}
                initialDuration={activeJob.duration || activeJob.videoDuration || 10}
                initialAudioLanguage={activeJob.audioLanguage || 'english'}
                initialSchedule={activeJob.schedule}
                isUserUploaded={activeJob.isUserUploaded}
                outroAddsExtra={outroAddsExtra}
                isMuted={isMuted}
                onToggleMute={handleToggleMute}
                onApprove={handleApproveConfirmation}
                onChange={() => {
                  voiceService.stopSpeaking();
                  if (activeJob?.transcript) {
                    setPromptText(activeJob.transcript);
                  }
                  setShowConfirmation(false);
                  setOrbState('idle');
                  resetToHome();
                }}
                onClose={handleDismissToCommandDesk}
              />
            </motion.section>
          )}

          {/* 5. Tiny Office Work Floor (Step 3) */}
          {showWorkFloor && activeJob && (
            <motion.section
              key="workfloor-step"
              aria-label="Tiny Office Agent Work Floor"
              className="w-full"
            >
              <WorkFloor
                job={activeJob}
                onComplete={handleWorkFloorComplete}
                onFail={handleWorkFloorFail}
              />
            </motion.section>
          )}

          {/* 6. Realistic Phone Preview & Final Publication (Step 4) */}
          {showPreview && activeJob && (
            <motion.section
              key="preview-step"
              aria-label="Post and Reel Preview"
              className="w-full"
            >
              <PreviewModal
                job={activeJob}
                outroAddsExtra={outroAddsExtra}
                onPublishNow={handlePublishNow}
                onJobUpdated={(updatedJob) => setActiveJob(updatedJob)}
                onDirtyStateChange={(isDirty, isBusy) => {
                  previewDirtyRef.current = isDirty;
                  previewBusyRef.current = isBusy;
                }}
                onEditCaption={(newCap) => {
                  setActiveJob((prev) => (prev ? { ...prev, caption: newCap } : null));
                }}
                onMakeDifferent={() => {
                  setShowPreview(false);
                  setShowConfirmation(true);
                  navigateTo('confirmation');
                  setOrbState('thinking');
                  setTimeout(() => setOrbState('idle'), 600);
                }}
                onSchedule={async (customDate, customTime) => {
                  if (!activeJob) return;
                  try {
                    const scheduledJob = await api.approveJob(activeJob.id, {
                      topic: activeJob.detectedTopic,
                      platform: activeJob.platform,
                      format: activeJob.format,
                      duration: activeJob.videoDuration || activeJob.duration,
                      audioLanguage: activeJob.audioLanguage,
                      schedule: 'pick_time',
                      customDate,
                      customTime,
                    });
                    setShowPreview(false);
                    setActiveJob(null);
                    setOrbState('idle');
                    resetToHome();
                    refreshHistory(true);
                    setErrorState({
                      type: 'general',
                      message: `Scheduled for ${scheduledJob.scheduledTimeText || `${customDate} ${customTime}`}. It will publish automatically at that time.`,
                    });
                  } catch (err: any) {
                    setErrorState({
                      type: 'general',
                      message: err?.message || 'Could not schedule this post. Please try another date or time.',
                    });
                  }
                }}
                onDismiss={handleDismissToCommandDesk}
              />
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* 7. Command Bar (Docked Bottom, Thumb Reachable) */}
      <CommandBar
        orbState={orbState}
        languageMode={languageMode}
        hasActiveJob={hasActiveJob}
        textInput={promptText}
        onTextInputChange={setPromptText}
        selectedFile={selectedMediaFile}
        onSelectFile={setSelectedMediaFile}
        onLanguageChange={handleLanguageChange}
        onStartListening={handleStartListening}
        onSubmitListening={handleSubmitListening}
        onCancelListening={handleCancelListening}
        onSubmitTextCommand={processCommandText}
      />

      {/* 8. History Slide-over Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => {
          if (currentScreen === 'history') {
            goBack(false);
          } else {
            setIsHistoryOpen(false);
          }
        }}
        records={historyList}
        totals={historyTotals}
        syncErrors={historySyncErrors}
        syncedAt={historySyncedAt}
        isRefreshing={isHistoryRefreshing}
        onRefresh={() => refreshHistory(true, false)}
        onSilentRefresh={() => refreshHistory(false, true)}
        onSelectRecord={handleSelectHistoryRecord}
        onRerunTopic={(topic) => processCommandText(topic)}
        onDeleteRecord={async (recordId) => {
          try {
            await api.deleteJob(recordId);
            setHistoryList((prev) => prev.filter((r) => r.id !== recordId));
          } catch (err: any) {
            setErrorState({
              type: 'general',
              message: err?.message || 'Could not delete scheduled item.',
            });
          }
        }}
        onDeleteHistoryRecord={async (recordId, deleteFromFacebook) => {
          const result = await api.deleteHistoryRecord(recordId, deleteFromFacebook);
          setHistoryList((prev) => prev.filter((r) => r.id !== recordId));
          return result;
        }}
      />

      {/* 9. Chambers Video Outro Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          if (currentScreen === 'settings') {
            goBack(false);
          } else {
            setIsSettingsOpen(false);
          }
        }}
      />

      {/* 10. Daily Quota Reached -> Save & Schedule Pending Modal */}
      <QuotaScheduleModal
        isOpen={quotaModalState.isOpen}
        alertMessage={quotaModalState.message}
        initialCommand={quotaModalState.command}
        initialPlatform={quotaModalState.platform}
        initialFormat={quotaModalState.format}
        initialDuration={quotaModalState.duration}
        onClose={() => {
          if (currentScreen === 'quota') {
            goBack(false);
          } else {
            setQuotaModalState((prev) => ({ ...prev, isOpen: false }));
          }
        }}
        onScheduled={(scheduledLabel) => {
          setQuotaModalState((prev) => ({ ...prev, isOpen: false }));
          resetToHome();
          setErrorState({
            type: 'general',
            message: `Prompt saved & scheduled for ${scheduledLabel} (Status: Pending in History).`,
          });
          refreshHistory(true);
        }}
      />

      {/* 11. Unsaved Changes / In-Flight Safety Confirmation */}
      {leaveConfirmScreen && (
        <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111A2E] border border-[#C8A24A]/30 shadow-2xl p-4 space-y-3">
            <h4 className="font-serif text-base font-semibold text-[#F3EEE3]">
              Leave this screen?
            </h4>
            <p className="text-xs text-[#9AA4B8]">
              {previewBusyRef.current || isHistoryFetchingRef.current || activeJob?.status === 'processing'
                ? 'A request is currently running. Unsaved changes or progress may be lost.'
                : 'Unsaved changes will be lost.'}
            </p>
            <div className="flex items-center justify-end space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setLeaveConfirmScreen(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-[#9AA4B8] hover:text-[#F3EEE3] bg-white/5 hover:bg-white/10 transition-colors"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaveConfirmScreen(null);
                  goBack(true);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] transition-colors"
              >
                Leave anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
