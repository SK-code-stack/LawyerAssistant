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
  VideoLanguage,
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

  // Video Language Choice: Chosen BEFORE generation and strictly used by whole pipeline
  const [pendingPrompt, setPendingPrompt] = useState<string>('');
  const [videoLanguage, setVideoLanguage] = useState<VideoLanguage>('English');

  // Active Job flow states
  const [activeJob, setActiveJob] = useState<SocialJob | null>(null);
  const [showLanguageSelect, setShowLanguageSelect] = useState<boolean>(false); // Step 1: Asked first!
  const [showConfirmation, setShowConfirmation] = useState<boolean>(false);     // Step 2: Confirmation card
  const [showWorkFloor, setShowWorkFloor] = useState<boolean>(false);           // Step 3: Work floor
  const [showPreview, setShowPreview] = useState<boolean>(false);               // Step 4: Final preview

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

    // If microphone didn't capture or was muted, use default legal reel prompt
    if (!commandText) {
      commandText = 'Instagram aur Facebook dono pe aik reel banao khula pe';
      setTranscript(commandText);
    }

    processPrompt(commandText);
  }, [transcript]);

  const handleCancelListening = useCallback(() => {
    cancelListening();
    setTranscript('');
    setOrbState('idle');
  }, []);

  /**
   * REQUIRED FLOW STEP 1:
   * User prompt (voice or text) -> Language Question shown with 2 buttons ("English", "Urdu").
   * Nothing (models, script, video) may start until the user clicks a button!
   */
  const processPrompt = (commandText: string) => {
    const text = commandText.trim() || 'Instagram aur Facebook dono pe aik reel banao khula pe';
    setPendingPrompt(text);
    setTranscript(text);

    // Hide other views and show the language selection question immediately
    setShowConfirmation(false);
    setShowWorkFloor(false);
    setShowPreview(false);
    setShowLanguageSelect(true);
    setOrbState('speaking');

    // Spoken prompt asking for preferred language
    voiceService.speak('Aap video kis language mein banwana chahte hain? English ya Urdu?', () => {
      setOrbState('idle');
    });
  };

  /**
   * REQUIRED FLOW STEP 2:
   * User clicks "English" or "Urdu" on the question card.
   * Stores video_language, disables buttons to prevent double clicks, then starts the pipeline.
   */
  const handleLanguageSelected = async (chosenLanguage: VideoLanguage) => {
    setVideoLanguage(chosenLanguage);
    setShowLanguageSelect(false);
    setOrbState('thinking');

    try {
      // Pass video_language directly to the agent / orchestrator pipeline
      const job = await submitCommand(pendingPrompt, chosenLanguage);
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

  // Automated testing / screenshot hooks
  useEffect(() => {
    (window as any).__triggerListening = (text: string) => {
      setErrorState(null);
      setOrbState('listening');
      setTranscript(text);
    };
    (window as any).__triggerPrompt = (text: string) => {
      processPrompt(text);
    };
    (window as any).__selectVideoLanguage = (lang: VideoLanguage) => {
      handleLanguageSelected(lang);
    };
    (window as any).__triggerConfirmation = (text: string, optionalLang?: VideoLanguage) => {
      if (optionalLang) {
        setPendingPrompt(text);
        setTranscript(text);
        handleLanguageSelected(optionalLang);
      } else {
        processPrompt(text);
      }
    };
    (window as any).__triggerPreview = (topic: string, lang: VideoLanguage = 'English') => {
      const initialJob = generateMockJob(topic, 'both', 'reel', topic, 'now', lang);
      setActiveJob(initialJob);
      setVideoLanguage(lang);
      setShowConfirmation(false);
      setShowWorkFloor(false);
      setShowLanguageSelect(false);
      setShowPreview(true);
      setOrbState('done');
    };
    (window as any).__openHistory = () => {
      setIsHistoryOpen(true);
    };
  }, [pendingPrompt]);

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

  /**
   * Tiny office completes reel generation in the pre-selected language.
   * Directly finalizes and opens the Preview modal (NO second language choice step!).
   */
  const handleWorkFloorComplete = () => {
    setShowWorkFloor(false);
    if (activeJob) {
      const langKey = (activeJob.video_language || videoLanguage) === 'Urdu' ? 'urdu' : 'english';
      const finalized = finalizeReelForLanguage(activeJob, langKey);
      setActiveJob(finalized);
      setShowPreview(true);
      setOrbState('speaking');

      const speakMsg = langKey === 'urdu'
        ? (finalized.voiceoverScript || 'السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔ فیملی عدالت کے متعلق اپنے قانونی حقوق سے باخبر رہیں۔')
        : 'Sir, your reel, statutory references, and hashtags are ready for review.';

      voiceService.speak(speakMsg, () => {
        setOrbState('done');
      });
    } else {
      setShowPreview(true);
      setOrbState('done');
    }
  };

  // Switch language directly inside PreviewModal
  const handleLanguageSwitchInPreview = (newLanguage: 'urdu' | 'english') => {
    if (!activeJob) return;
    const finalized = finalizeReelForLanguage(activeJob, newLanguage);
    setActiveJob(finalized);
    setVideoLanguage(newLanguage === 'urdu' ? 'Urdu' : 'English');
    if (newLanguage === 'urdu') {
      voiceService.speak(finalized.voiceoverScript || 'السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔');
    } else {
      voiceService.speak('Switched to English narration.');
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
    setPendingPrompt('');
    setTranscript('');
    setOrbState('idle');
  };

  const handleSelectHistoryRecord = (record: HistoryRecord) => {
    const rawJob = generateMockJob(
      record.transcript,
      record.platform,
      record.format,
      record.title,
      'now',
      'English'
    );
    const finalized = finalizeReelForLanguage(rawJob, 'english');
    setActiveJob(finalized);
    setVideoLanguage('English');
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

  const hasActiveJob = showLanguageSelect || showConfirmation || showWorkFloor || showPreview;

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

        {/* STEP 1: Pre-generation Language Choice Question */}
        <AnimatePresence mode="wait">
          {showLanguageSelect && (
            <motion.section
              key="language-question-step"
              aria-label="Reel Delivery Language Question"
              className="w-full"
            >
              <ReelLanguageSelector
                promptText={pendingPrompt || transcript}
                onSelectLanguage={handleLanguageSelected}
              />
            </motion.section>
          )}

          {/* STEP 2: Confirmation Card with selected videoLanguage badge */}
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
                videoLanguage={activeJob.video_language || videoLanguage}
                onApprove={handleApproveConfirmation}
                onChange={() => {
                  setShowConfirmation(false);
                  setShowLanguageSelect(true);
                  setOrbState('idle');
                }}
              />
            </motion.section>
          )}

          {/* STEP 3: Tiny Office Work Floor (Assembling in chosen video_language) */}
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

          {/* STEP 4: Realistic Phone Preview & Final Publication */}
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
        onSubmitTextCommand={processPrompt}
      />

      {/* 8. History Slide-over Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        records={historyList}
        onSelectRecord={handleSelectHistoryRecord}
        onRerunTopic={(topic) => processPrompt(topic)}
      />
    </div>
  );
}

export default App;
