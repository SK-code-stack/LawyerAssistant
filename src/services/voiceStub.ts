import { LanguageMode, PlatformChoice, SocialJob, VideoLanguage } from '../types';
import { parseSpokenCommand, generateMockJob } from './mockData';

export interface VoiceRecognitionCallbacks {
  onInterimResult: (transcript: string) => void;
  onFinalResult: (transcript: string) => void;
  onVolumeChange: (volume: number) => void;
  onSilenceNotice?: (isSilent: boolean) => void;
  onError: (error: string) => void;
  onStateChange: (state: 'idle' | 'listening') => void;
}

class VoiceManager {
  private recognition: any = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private animFrameId: number | null = null;
  private silenceTimer: any = null;
  private isListeningActive = false;
  private fullTranscript = '';
  private currentLanguageMode: LanguageMode = 'auto';
  private callbacks: VoiceRecognitionCallbacks | null = null;
  private soundMuted = false;

  constructor() {
    // Check if SpeechSynthesis is available
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        // Voice cache warmed up
      };
    }
  }

  public stopSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public setSoundMuted(muted: boolean) {
    this.soundMuted = muted;
    if (muted) {
      this.stopSpeaking();
    }
  }

  public isMuted(): boolean {
    return this.soundMuted;
  }

  public speak(text: string, onEnd?: () => void) {
    if (this.soundMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95; // Calm, dignified cadence
      utterance.pitch = 1.0;
      
      const voices = window.speechSynthesis.getVoices();
      const englishVoice =
        voices.find((v) => v.lang.includes('en-GB') || v.lang.includes('en-PK') || v.lang.includes('en-IN')) ||
        voices.find((v) => v.lang.includes('en'));
      
      if (englishVoice) {
        utterance.voice = englishVoice;
      }

      utterance.onend = () => {
        if (onEnd) onEnd();
      };
      utterance.onerror = () => {
        if (onEnd) onEnd();
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      if (onEnd) onEnd();
    }
  }

  private persistedTranscript = '';
  private currentSessionFinal = '';

  /**
   * Starts listening in CONTINUOUS mode.
   * Crucial rule: Never cuts off on pauses/silence!
   * Picks up English, Roman Urdu (en-PK), and Urdu script (ur-PK).
   */
  public async startListening(
    mode: LanguageMode,
    callbacks: VoiceRecognitionCallbacks
  ): Promise<boolean> {
    this.callbacks = callbacks;
    this.currentLanguageMode = mode;
    this.fullTranscript = '';
    this.persistedTranscript = '';
    this.currentSessionFinal = '';
    this.isListeningActive = true;

    // Start organic responsive breathing volume animation for HUD/Orb
    this.startSimulatedVolume();

    // Setup Web Speech Recognition
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('Speech recognition not available natively. Voice fallback active.');
      this.callbacks.onStateChange('listening');
      this.resetSilenceTimer();
      return true;
    }

    try {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 1;

      // ur-PK for Urdu script; en-PK handles Pakistani English & Roman Urdu phonetics without dropping
      if (mode === 'urdu') {
        this.recognition.lang = 'ur-PK';
      } else if (mode === 'english') {
        this.recognition.lang = 'en-PK';
      } else {
        // Auto mode: en-PK accurately transcribes Pakistani English and Roman Urdu phonetics
        this.recognition.lang = 'en-PK';
      }

      this.recognition.onstart = () => {
        this.callbacks?.onStateChange('listening');
        this.resetSilenceTimer();
      };

      this.recognition.onsoundstart = () => {
        this.callbacks?.onVolumeChange(0.65);
      };

      this.recognition.onspeechstart = () => {
        this.callbacks?.onVolumeChange(0.85);
      };

      this.recognition.onresult = (event: any) => {
        this.resetSilenceTimer();
        this.callbacks?.onVolumeChange(0.9);

        let sessionFinal = '';
        let interim = '';

        for (let i = 0; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res && res[0]) {
            if (res.isFinal) {
              sessionFinal += res[0].transcript + ' ';
            } else {
              interim += res[0].transcript;
            }
          }
        }

        this.currentSessionFinal = sessionFinal.trim();
        const base = this.persistedTranscript ? this.persistedTranscript + ' ' : '';
        const currentDisplay = (base + sessionFinal + (interim ? ' ' + interim : '')).trim();

        if (currentDisplay) {
          this.fullTranscript = currentDisplay;
          this.callbacks?.onInterimResult(currentDisplay);
          this.callbacks?.onFinalResult(this.fullTranscript);
        }
      };

      this.recognition.onerror = (event: any) => {
        if (event.error === 'no-speech') {
          return;
        }
        console.warn('Speech recognition notice:', event.error);
        if (event.error === 'not-allowed') {
          this.callbacks?.onError('Microphone permission was denied. Please allow microphone access in your browser.');
        } else if (event.error === 'network') {
          console.warn('Network issue reaching Google Speech API. Tap suggested phrase or type command.');
        }
      };

      this.recognition.onend = () => {
        // Accumulate final words from this session before restart so pauses never erase text
        if (this.currentSessionFinal) {
          this.persistedTranscript = (
            (this.persistedTranscript ? this.persistedTranscript + ' ' : '') +
            this.currentSessionFinal
          ).trim();
          this.currentSessionFinal = '';
        }

        // Restart with slight delay to prevent Chrome InvalidStateError
        if (this.isListeningActive) {
          setTimeout(() => {
            if (this.isListeningActive && this.recognition) {
              try {
                this.recognition.start();
              } catch (e) {
                // Active or restarting
              }
            }
          }, 150);
        }
      };

      try {
        this.recognition.start();
      } catch (err) {
        console.warn('Recognition start notice:', err);
      }
      return true;
    } catch (e: any) {
      console.warn('Speech recognition setup exception, fallback active:', e);
      this.callbacks.onStateChange('listening');
      this.resetSilenceTimer();
      return true;
    }
  }

  private startSimulatedVolume() {
    let t = 0;
    const loop = () => {
      if (!this.isListeningActive) return;
      t += 0.08;
      // organic pulsating volume
      const simVol = 0.25 + 0.35 * Math.abs(Math.sin(t)) + 0.15 * Math.sin(t * 2.3);
      this.callbacks?.onVolumeChange(simVol);
      this.animFrameId = requestAnimationFrame(loop);
    };
    loop();
  }

  private resetSilenceTimer() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.callbacks?.onSilenceNotice?.(false);

    // After 10s of silence, gentle non-blocking indicator
    this.silenceTimer = setTimeout(() => {
      if (this.isListeningActive) {
        this.callbacks?.onSilenceNotice?.(true);
      }
    }, 10000);
  }

  /**
   * Only an explicit tap stops listening and returns transcript
   */
  public stopListening(): string {
    this.isListeningActive = false;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
      this.recognition = null;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }

    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch (e) {}
      this.audioContext = null;
    }

    const transcript = (this.fullTranscript || this.persistedTranscript).trim();
    this.callbacks?.onStateChange('idle');
    this.callbacks?.onFinalResult(transcript);
    return transcript;
  }

  public setTranscript(text: string) {
    this.fullTranscript = text;
    this.persistedTranscript = text;
    this.callbacks?.onInterimResult(text);
    this.callbacks?.onFinalResult(text);
  }

  public setLanguageMode(mode: LanguageMode) {
    this.currentLanguageMode = mode;
    if (this.recognition && this.isListeningActive) {
      if (mode === 'urdu') {
        this.recognition.lang = 'ur-PK';
      } else if (mode === 'english') {
        this.recognition.lang = 'en-PK';
      } else {
        this.recognition.lang = 'en-PK';
      }
    }
  }

  public cancelListening() {
    this.fullTranscript = '';
    this.persistedTranscript = '';
    this.stopListening();
  }
}

export const voiceService = new VoiceManager();

/**
 * Required Stub Functions
 */
export async function startListening(
  mode: LanguageMode,
  callbacks: VoiceRecognitionCallbacks
): Promise<boolean> {
  return voiceService.startListening(mode, callbacks);
}

export function stopListening(): string {
  return voiceService.stopListening();
}

export function cancelListening(): void {
  voiceService.cancelListening();
}

export async function submitCommand(commandText: string, video_language: VideoLanguage = 'English'): Promise<SocialJob> {
  // Simulate rapid natural-language parsing by chief of staff
  await new Promise((res) => setTimeout(res, 850));
  
  const parsed = parseSpokenCommand(commandText, video_language);
  return generateMockJob(
    commandText,
    parsed.platform,
    parsed.format,
    parsed.topic,
    'now',
    video_language
  );
}

export async function approveJob(jobId: string): Promise<void> {
  // Stub for initiating the multi-agent work floor pipeline
  await new Promise((res) => setTimeout(res, 400));
}

export async function publishJob(
  jobId: string,
  platform: PlatformChoice
): Promise<{ success: boolean; url: string; time: string }> {
  // Stub simulating Meta Graph API publishing
  await new Promise((res) => setTimeout(res, 900));
  return {
    success: true,
    url: platform === 'instagram' ? 'https://instagram.com/rana_shujaa_farooq_adv' : 'https://facebook.com/ranashujaafarooqadv',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}
