/**
 * Speech Recognition with Continuous Listening, Silence Detection,
 * Spoken End-Phrase Detection, and Restart Safeguards.
 */

export interface SpeechController {
  start: () => void;
  stop: () => void;
  abort: () => void;
  isSupported: boolean;
}

const END_PHRASES = [
  "bas itna",
  "bas",
  "ho gaya",
  "bhej do",
  "bhejo",
  "done",
  "that's all",
  "that is all",
  "بس اتنا",
  "بس",
  "ہو گیا",
  "بھیج دو",
];

export function createPatientSpeechRecognizer(
  lang: "ur-PK" | "en-IN" | "auto",
  callbacks: {
    onTranscriptChange: (accumulated: string, isFinalSegment: boolean) => void;
    onSilenceStateChange: (silenceState: "normal" | "patient" | "prompt") => void;
    onEndPhraseDetected: (cleanText: string) => void;
    onError: (errorMessage: string) => void;
    onListeningState: (isListening: boolean) => void;
  }
): SpeechController {
  if (typeof window === "undefined") {
    return { start: () => {}, stop: () => {}, abort: () => {}, isSupported: false };
  }

  const win = window as any;
  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!SpeechRec) {
    callbacks.onError("Google Chrome browser continuous voice recognition ke liye zaroori hai.");
    return { start: () => {}, stop: () => {}, abort: () => {}, isSupported: false };
  }

  let recognition: any = null;
  let isSessionActive = false;
  let accumulatedText = "";
  let silenceTimer: any = null;
  let consecutiveErrors = 0;

  const resetSilenceTimers = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    callbacks.onSilenceStateChange("normal");

    if (!isSessionActive) return;

    // 1. 3s - 10s: Patient State
    silenceTimer = setTimeout(() => {
      if (!isSessionActive) return;
      callbacks.onSilenceStateChange("patient");

      // 2. > 10s: Prompt State
      silenceTimer = setTimeout(() => {
        if (!isSessionActive) return;
        callbacks.onSilenceStateChange("prompt");
      }, 7000); // 3000 + 7000 = 10000ms
    }, 3000);
  };

  const initRecognition = () => {
    try {
      recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang === "auto" || lang === "ur-PK" ? "ur-PK" : "en-IN";

      recognition.onstart = () => {
        consecutiveErrors = 0;
        callbacks.onListeningState(true);
        resetSilenceTimers();
      };

      recognition.onresult = (event: any) => {
        resetSilenceTimers();
        let interim = "";
        let finalSegment = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcriptSegment = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalSegment += " " + transcriptSegment.trim();
          } else {
            interim += " " + transcriptSegment.trim();
          }
        }

        if (finalSegment) {
          accumulatedText = (accumulatedText + " " + finalSegment).trim();
          callbacks.onTranscriptChange(accumulatedText, true);

          // Check if user spoke an end-phrase
          const lowerAccum = accumulatedText.toLowerCase();
          for (const phrase of END_PHRASES) {
            if (lowerAccum.endsWith(phrase)) {
              const stripped = accumulatedText.slice(0, accumulatedText.length - phrase.length).trim();
              callbacks.onEndPhraseDetected(stripped || accumulatedText);
              return;
            }
          }
        } else if (interim) {
          const liveText = (accumulatedText + " " + interim).trim();
          callbacks.onTranscriptChange(liveText, false);
        }
      };

      recognition.onerror = (event: any) => {
        consecutiveErrors++;
        if (event.error === "no-speech") {
          // Normal pause in speaking, do not terminate session
          return;
        }

        if (consecutiveErrors >= 4 || event.error === "not-allowed") {
          isSessionActive = false;
          callbacks.onListeningState(false);
          if (silenceTimer) clearTimeout(silenceTimer);
          const msg = event.error === "not-allowed"
            ? "Microphone access blocked (Permission denied)."
            : "Voice recognition mein rukawat aayi. Dobara koshish karein.";
          callbacks.onError(msg);
        }
      };

      recognition.onend = () => {
        // Automatic restart safeguard if session is still active
        if (isSessionActive && consecutiveErrors < 4) {
          try {
            recognition.start();
          } catch {
            // ignore retry conflicts
          }
        } else {
          callbacks.onListeningState(false);
          if (silenceTimer) clearTimeout(silenceTimer);
        }
      };
    } catch {
      callbacks.onError("Speech engine initialization failed.");
    }
  };

  initRecognition();

  return {
    start: () => {
      isSessionActive = true;
      accumulatedText = "";
      consecutiveErrors = 0;
      try {
        recognition?.start();
      } catch {
        initRecognition();
        try { recognition?.start(); } catch {}
      }
    },
    stop: () => {
      isSessionActive = false;
      if (silenceTimer) clearTimeout(silenceTimer);
      callbacks.onListeningState(false);
      try {
        recognition?.stop();
      } catch {}
    },
    abort: () => {
      isSessionActive = false;
      if (silenceTimer) clearTimeout(silenceTimer);
      callbacks.onListeningState(false);
      try {
        recognition?.abort();
      } catch {}
    },
    isSupported: true,
  };
}
