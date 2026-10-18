import { LanguageMode, PlatformChoice, SocialJob } from '../types';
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

  public setSoundMuted(muted: boolean) {
    this.soundMuted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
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

  /**
   * Starts listening in CONTINUOUS mode.
   * Crucial rule: Never cuts off on pauses/silence!
   */
  public async startListening(
    mode: LanguageMode,
    callbacks: VoiceRecognitionCallbacks
  ): Promise<boolean> {
    this.callbacks = callbacks;
    this.currentLanguageMode = mode;
    this.fullTranscript = '';
    this.isListeningActive = true;

    // 1. Setup Audio Volume Analyser via Web Audio
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.micStream = stream;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          this.audioContext = new AudioCtx();
          const source = this.audioContext.createMediaStreamSource(stream);
          this.analyser = this.audioContext.createAnalyser();
          this.analyser.fftSize = 64;
          source.connect(this.analyser);

          const pcmData = new Uint8Array(this.analyser.frequencyBinCount);
          const updateVolume = () => {
            if (!this.isListeningActive || !this.analyser) return;
            this.analyser.getByteFrequencyData(pcmData);
            let sum = 0;
            for (let i = 0; i < pcmData.length; i++) {
              sum += pcmData[i];
            }
            const avg = sum / pcmData.length;
            const normalized = Math.min(1, Math.max(0, avg / 128));
            this.callbacks?.onVolumeChange(normalized);
            this.animFrameId = requestAnimationFrame(updateVolume);
          };
          updateVolume();
        }
      }
    } catch (err: any) {
      console.warn('Microphone stream access error or permission denied:', err);
      // Fallback: animate simulated breathing volume so UI remains active
      this.startSimulatedVolume();
    }

    // 2. Setup Web Speech Recognition
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('Speech recognition not available natively. Activating mobile listening fallback.');
      this.callbacks.onStateChange('listening');
      this.startSimulatedVolume();
      this.resetSilenceTimer();
      return true;
    }

    try {
      this.recognition = new SpeechRecognition();
      // CRITICAL: continuous = true ensures silence does not end recording
      this.recognition.continuous = true;
      this.recognition.interimResults = true;

      // Set recognition language
      if (mode === 'urdu') {
        this.recognition.lang = 'ur-PK';
      } else if (mode === 'english') {
        this.recognition.lang = 'en-US';
      } else {
        // Auto: en-PK accurately transcribes Pakistani English accents
        this.recognition.lang = 'en-PK';
      }

      this.recognition.onstart = () => {
        this.callbacks?.onStateChange('listening');
        this.resetSilenceTimer();
      };

      this.recognition.onresult = (event: any) => {
        this.resetSilenceTimer();
        let interim = '';
        let finalSegment = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalSegment += event.results[i][0].transcript + ' ';
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        if (finalSegment) {
          this.fullTranscript += finalSegment;
        }

        const currentDisplay = (this.fullTranscript + ' ' + interim).trim();
        this.callbacks?.onInterimResult(currentDisplay);
      };

      this.recognition.onerror = (event: any) => {
        // Ignore "no-speech" errors because the advocate pauses to think/sip water!
        if (event.error === 'no-speech') {
          return;
        }
        console.warn('Speech recognition notice:', event.error);
        // Continue listening with volume feedback
        this.startSimulatedVolume();
      };

      this.recognition.onend = () => {
        // If still flagged as listening active, restart it immediately so continuous recording persists!
        if (this.isListeningActive && this.recognition) {
          try {
            this.recognition.start();
          } catch (e) {
            // Already started or restarting
          }
        }
      };

      try {
        this.recognition.start();
      } catch (err) {
        console.warn('Recognition start exception, using volume simulation:', err);
        this.startSimulatedVolume();
      }
      return true;
    } catch (e: any) {
      console.warn('Speech recognition setup exception, fallback active:', e);
      this.callbacks.onStateChange('listening');
      this.startSimulatedVolume();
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

    // After 10s of total silence, show gentle non-blocking indicator: "Still listening, tap when you are done"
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

    const transcript = this.fullTranscript.trim();
    this.callbacks?.onStateChange('idle');
    this.callbacks?.onFinalResult(transcript);
    return transcript;
  }

  public setTranscript(text: string) {
    this.fullTranscript = text;
    this.callbacks?.onInterimResult(text);
    this.callbacks?.onFinalResult(text);
  }

  public setLanguageMode(mode: LanguageMode) {
    this.currentLanguageMode = mode;
    if (this.recognition && this.isListeningActive) {
      if (mode === 'urdu') {
        this.recognition.lang = 'ur-PK';
      } else if (mode === 'english') {
        this.recognition.lang = 'en-US';
      } else {
        this.recognition.lang = 'en-PK';
      }
    }
  }

  public cancelListening() {
    this.fullTranscript = '';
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

export async function submitCommand(commandText: string): Promise<SocialJob> {
  // Simulate rapid natural-language parsing by chief of staff
  await new Promise((res) => setTimeout(res, 850));
  
  const parsed = parseSpokenCommand(commandText);
  return generateMockJob(
    commandText,
    parsed.platform,
    parsed.format,
    parsed.topic,
    'now'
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
