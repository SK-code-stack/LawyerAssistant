import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  OrbState,
  LanguageMode,
  PlatformChoice,
  FormatChoice,
  ScheduleChoice,
  SocialJob,
  HistoryRecord,
} from './types';
import { INITIAL_HISTORY, parseSpokenCommand, generateMockJob } from './services/mockData';
import {
  startListening,
  stopListening,
  cancelListening,
  submitCommand,
  approveJob,
  publishJob,
  voiceService,
} from './services/voiceStub';
import { finalizeReelForLanguage } from './services/reelGenerator';
import { Header } from './components/Header';
import { AvatarOrb } from './components/AvatarOrb';
import { ConfirmationCard } from './components/ConfirmationCard';
import { WorkFloor } from './components/WorkFloor';
import { ReelLanguageSelector } from './components/ReelLanguageSelector';
import { PreviewModal } from './components/PreviewModal';
import { CommandBar } from './components/CommandBar';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ErrorBanner } from './components/ErrorBanner';

export function App() {
  // Main state machine
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [micVolume, setMicVolume] = useState<number>(0);
  const [transcript, setTranscript] = useState<string>('');
  const [isSilentWarning, setIsSilentWarning] = useState<boolean>(false);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('auto');

  // Active Job flow states
  const [activeJob, setActiveJob] = useState<SocialJob | null>(null);
  const [showConfirmation, setShowConfirmation] = useState<boolean>(false);
  const [showWorkFloor, setShowWorkFloor] = useState<boolean>(false);
  const [showLanguageSelect, setShowLanguageSelect] = useState<boolean>(false);
  const [showPreview, setShowPreview] = useState<boolean>(false);

  // History & Drawer
  const [historyList, setHistoryList] = useState<HistoryRecord[]>(INITIAL_HISTORY);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);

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
        if (isHistoryOpen) {
          setIsHistoryOpen(false);
        } else if (orbState === 'listening') {
          handleCancelListening();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [orbState, isHistoryOpen]);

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
      const initialJob = generateMockJob(topic, 'both', 'reel', topic, 'now');
      const finalized = finalizeReelForLanguage(initialJob, 'english');
      setActiveJob(finalized);
      setShowConfirmation(false);
      setShowWorkFloor(false);
      setShowLanguageSelect(false);
      setShowPreview(true);
      setOrbState('done');
    };
    (window as any).__openHistory = () => {
      setIsHistoryOpen(true);
    };
  }, []);

  // Voice Recognition Flow
  const handleStartListening = useCallback(async () => {
    setErrorState(null);
    setTranscript('');
    setIsSilentWarning(false);
    setOrbState('listening');

    await startListening(languageMode, {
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
      },
      onStateChange: (state) => {
        if (state === 'idle' && orbState === 'listening') {
          // Keep current state unless explicitly transitioned
        }
      },
    });
  }, [languageMode, orbState]);

  const handleSubmitListening = useCallback(async () => {
    const finalWords = stopListening();
    let commandText = (finalWords || transcript).trim();

    // If microphone didn't capture or was muted, gracefully use default legal reel prompt
    if (!commandText) {
      commandText = 'Instagram aur Facebook dono pe aik reel banao khula pe';
      setTranscript(commandText);
    }

    await processCommandText(commandText);
  }, [transcript]);

  const handleCancelListening = useCallback(() => {
    cancelListening();
    setTranscript('');
    setOrbState('idle');
  }, []);

  // Process typed or spoken command through Chief of Staff logic
  const processCommandText = async (commandText: string) => {
    setOrbState('thinking');
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowLanguageSelect(false);
    setShowPreview(false);

    try {
      // Simulate intelligent parsing via submitCommand stub
      const job = await submitCommand(commandText);
      setActiveJob(job);
      setOrbState('speaking');

      // Speak avatar reply aloud (if unmuted)
      voiceService.speak(job.avatarReply, () => {
        setOrbState('idle');
      });

      setShowConfirmation(true);
    } catch (err) {
      setErrorState({
        type: 'general',
        message: 'Could not process command. Please try again.',
      });
      setOrbState('idle');
    }
  };

  // Advocate approves the Confirmation Card
  const handleApproveConfirmation = async (data: {
    topic: string;
    platform: PlatformChoice;
    format: FormatChoice;
    schedule: ScheduleChoice;
    customTime?: string;
  }) => {
    if (!activeJob) return;

    const updatedJob: SocialJob = {
      ...activeJob,
      detectedTopic: data.topic,
      platform: data.platform,
      format: data.format,
      schedule: data.schedule,
      scheduledTimeText: data.customTime,
      previewGraphic: {
        ...activeJob.previewGraphic,
        title: data.topic,
      },
    };

    setActiveJob(updatedJob);
    setShowConfirmation(false);
    setOrbState('working');
    setShowWorkFloor(true);

    await approveJob(updatedJob.id);
  };

  // Tiny office completes initial reel/post draft: prompt for language choice
  const handleWorkFloorComplete = () => {
    setShowWorkFloor(false);
    // When reel finishes generating, do NOT finalize immediately. Show language choice UI
    if (activeJob) {
      setShowLanguageSelect(true);
      setOrbState('thinking');
      voiceService.speak(
        'Reel draft generated. Please select your preferred voiceover language: Urdu or English.',
        () => {
          setOrbState('idle');
        }
      );
    } else {
      setShowPreview(true);
      setOrbState('done');
    }
  };

  // User chooses Urdu Voiceover or English Voiceover
  const handleLanguageSelected = (chosenLanguage: 'urdu' | 'english') => {
    if (!activeJob) return;

    // Synthesize full reel with voiceover, on-screen typography, Pakistani laws, and smart hashtags
    const finalized = finalizeReelForLanguage(activeJob, chosenLanguage);
    setActiveJob(finalized);
    setShowLanguageSelect(false);
    setShowPreview(true);
    setOrbState('speaking');

    // Spoken audio confirmation uses Urdu voice when Urdu Voiceover is selected, English when English is selected
    const speakMsg = chosenLanguage === 'urdu'
      ? (finalized.voiceoverScript || 'السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔ فیملی عدالت کے متعلق اپنے قانونی حقوق سے باخبر رہیں۔')
      : 'Sir, your reel, statutory references, and hashtags are ready for review.';

    voiceService.speak(speakMsg, () => {
      setOrbState('done');
    });
  };

  // Switch language directly from PreviewModal
  const handleLanguageSwitchInPreview = (newLanguage: 'urdu' | 'english') => {
    if (!activeJob) return;
    const finalized = finalizeReelForLanguage(activeJob, newLanguage);
    setActiveJob(finalized);
    if (newLanguage === 'urdu') {
      voiceService.speak(finalized.voiceoverScript || 'السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔');
    } else {
      voiceService.speak('Switched to English Voiceover narration.');
    }
  };

  // Advocate publishes now
  const handlePublishNow = async () => {
    if (!activeJob) return;
    setOrbState('done');

    await publishJob(activeJob.id, activeJob.platform);

    // Append to history records
    const newRecord: HistoryRecord = {
      id: activeJob.id,
      title: activeJob.detectedTopic,
      transcript: activeJob.transcript,
      platform: activeJob.platform,
      format: activeJob.format,
      timestamp: 'Just now',
      status: activeJob.schedule === 'now' ? 'Published' : 'Scheduled',
      engagement: activeJob.schedule === 'now' ? 'Live · 120 likes · 45 shares' : `Scheduled for ${activeJob.schedule}`,
      captionExcerpt: activeJob.caption.slice(0, 85) + '...',
      likes: 120,
      shares: 45,
      comments: 18,
      views: '1.4K',
      reach: '1.2K',
      postUrl: activeJob.platform === 'facebook' ? 'https://facebook.com/ranashujaafarooqadv' : 'https://instagram.com/rana_shujaa_farooq_adv',
    };

    setHistoryList((prev) => [newRecord, ...prev]);
  };

  const handleDismissToCommandDesk = () => {
    setShowPreview(false);
    setShowLanguageSelect(false);
    setShowWorkFloor(false);
    setShowConfirmation(false);
    setActiveJob(null);
    setTranscript('');
    setOrbState('idle');
  };

  const handleSelectHistoryRecord = (record: HistoryRecord) => {
    const rawJob = generateMockJob(
      record.transcript,
      record.platform,
      record.format,
      record.title,
      'now'
    );
    const finalized = finalizeReelForLanguage(rawJob, 'english');
    setActiveJob(finalized);
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowLanguageSelect(false);
    setShowPreview(true);
    setOrbState('done');
  };

  const handleLanguageChange = (mode: LanguageMode) => {
    setLanguageMode(mode);
    voiceService.setLanguageMode(mode);
  };

  const hasActiveJob = showConfirmation || showWorkFloor || showLanguageSelect || showPreview;

  return (
    <div
      className={`min-h-screen bg-[#0A1020] text-[#F3EEE3] flex flex-col law-firm-vignette relative overflow-x-hidden ${
        hasActiveJob
          ? 'pb-36 sm:pb-32'
          : orbState === 'listening' || orbState === 'thinking'
          ? 'pb-40 sm:pb-36 lg:pb-0 lg:h-screen lg:overflow-hidden'
          : 'pb-32 lg:pb-0 lg:h-screen lg:overflow-hidden'
      }`}
    >
      {/* 1. Dignified Law-Firm Header with Official Logo & Profile */}
      <Header
        onOpenHistory={() => setIsHistoryOpen(true)}
        historyCount={historyList.length}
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
            compact={hasActiveJob}
            languageMode={languageMode}
            onLanguageChange={handleLanguageChange}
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
                initialSchedule={activeJob.schedule}
                onApprove={handleApproveConfirmation}
                onChange={() => {
                  setShowConfirmation(false);
                  setOrbState('idle');
                }}
              />
            </motion.section>
          )}

          {/* 4. Tiny Office Work Floor (Step 3) */}
          {showWorkFloor && activeJob && (
            <motion.section
              key="workfloor-step"
              aria-label="Tiny Office Agent Work Floor"
              className="w-full"
            >
              <WorkFloor
                job={activeJob}
                onComplete={handleWorkFloorComplete}
              />
            </motion.section>
          )}

          {/* 5. Language Choice After Reel Is Created (TASK 1) */}
          {showLanguageSelect && activeJob && (
            <motion.section
              key="language-selection-step"
              aria-label="Reel Language Choice"
              className="w-full"
            >
              <ReelLanguageSelector
                topic={activeJob.detectedTopic}
                onSelectLanguage={handleLanguageSelected}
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
                onPublishNow={handlePublishNow}
                onLanguageSwitch={handleLanguageSwitchInPreview}
                onEditCaption={(newCap) => {
                  setActiveJob((prev) => (prev ? { ...prev, caption: newCap } : null));
                }}
                onMakeDifferent={() => {
                  setShowPreview(false);
                  setShowConfirmation(true);
                  setOrbState('thinking');
                  setTimeout(() => setOrbState('idle'), 600);
                }}
                onSchedule={() => {
                  if (activeJob) {
                    setActiveJob((prev) => (prev ? { ...prev, schedule: 'evening' } : null));
                  }
                  handlePublishNow();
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
        onLanguageChange={handleLanguageChange}
        onStartListening={handleStartListening}
        onSubmitListening={handleSubmitListening}
        onCancelListening={handleCancelListening}
        onSubmitTextCommand={processCommandText}
      />

      {/* 8. History Slide-over Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        records={historyList}
        onSelectRecord={handleSelectHistoryRecord}
        onRerunTopic={(topic) => processCommandText(topic)}
      />
    </div>
  );
}

export default App;
