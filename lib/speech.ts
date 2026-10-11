/**
 * Speech Recognition Wrapper (Web Speech API)
 * Supports 'ur-PK', 'en-IN', and Auto detection mode
 */

export interface SpeechController {
  start: () => void;
  stop: () => void;
  abort: () => void;
  isSupported: boolean;
}

export function createSpeechRecognizer(
  lang: "ur-PK" | "en-IN" | "auto",
  onResult: (text: string, isFinal: boolean) => void,
  onStateChange: (state: "listening" | "stopped" | "error", errorText?: string) => void
): SpeechController {
  if (typeof window === "undefined") {
    return {
      start: () => {},
      stop: () => {},
      abort: () => {},
      isSupported: false,
    };
  }

  const win = window as any;
  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!SpeechRec) {
    return {
      start: () => onStateChange("error", "Google Chrome browser voice input ke liye behtareen hai."),
      stop: () => {},
      abort: () => {},
      isSupported: false,
    };
  }

  const recognition = new SpeechRec();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = lang === "auto" || lang === "ur-PK" ? "ur-PK" : "en-IN";

  recognition.onstart = () => {
    onStateChange("listening");
  };

  recognition.onresult = (event: any) => {
    let interim = "";
    let finalStr = "";

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (event.results[i].isFinal) {
        finalStr += event.results[i][0].transcript;
      } else {
        interim += event.results[i][0].transcript;
      }
    }

    if (finalStr) {
      onResult(finalStr, true);
    } else if (interim) {
      onResult(interim, false);
    }
  };

  recognition.onerror = (event: any) => {
    let politeMsg = "Awaaz record karne mein rukawat aayi hai.";
    if (event.error === "no-speech") {
      politeMsg = "Koi aawaaz nahi suni gayi. Dobara boliye.";
    } else if (event.error === "not-allowed") {
      politeMsg = "Microphone ki ijazat darkaar hai (Permission Denied).";
    } else if (event.error === "network") {
      politeMsg = "Network mein takheer hai. Dobara koshish karein.";
    }
    onStateChange("error", politeMsg);
  };

  recognition.onend = () => {
    onStateChange("stopped");
  };

  return {
    start: () => {
      try {
        recognition.start();
      } catch (e) {
        // Already started
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch (e) {}
    },
    abort: () => {
      try {
        recognition.abort();
      } catch (e) {}
    },
    isSupported: true,
  };
}
