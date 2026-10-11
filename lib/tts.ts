/**
 * Text-to-Speech Adapter with graceful Urdu fallback
 */

export interface TTSState {
  isSpeaking: boolean;
  hasUrduVoice: boolean;
  voiceNote?: string;
}

/**
 * Checks available voices on the device
 */
export function checkUrduVoiceSupport(): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    let voices = synth.getVoices();
    if (voices.length > 0) {
      const urduVoice = voices.find(
        (v) => v.lang.startsWith("ur") || v.name.toLowerCase().includes("urdu")
      );
      resolve(!!urduVoice);
      return;
    }

    synth.onvoiceschanged = () => {
      voices = synth.getVoices();
      const urduVoice = voices.find(
        (v) => v.lang.startsWith("ur") || v.name.toLowerCase().includes("urdu")
      );
      resolve(!!urduVoice);
    };

    setTimeout(() => {
      resolve(false);
    }, 1000);
  });
}

/**
 * Clean speak adapter
 * TODO: Swap in premium ElevenLabs or Azure Speech API for high-definition natural Urdu voice
 */
export function speakText(
  text: string,
  onStart: () => void,
  onEnd: () => void,
  onErrorNote?: (note: string) => void
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onErrorNote?.("Speech synthesis is not supported on this browser.");
    return () => {};
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const isUrduScript = /[\u0600-\u06FF]/.test(text);
  const voices = synth.getVoices();

  let targetVoice = null;
  if (isUrduScript) {
    targetVoice = voices.find(
      (v) => v.lang.startsWith("ur") || v.name.toLowerCase().includes("urdu")
    );
    if (!targetVoice) {
      // Per instructions: If no Urdu voice exists on device, do NOT read Urdu with wrong voice
      onErrorNote?.("Is device par Urdu aawaaz dastiyab nahi hai.");
      return () => {};
    }
  } else {
    // English or Roman Urdu voice
    targetVoice = voices.find(
      (v) => v.lang.startsWith("en-IN") || v.lang.startsWith("en-GB") || v.lang.startsWith("en")
    );
  }

  const utterance = new SpeechSynthesisUtterance(text);
  if (targetVoice) {
    utterance.voice = targetVoice;
  }
  utterance.rate = 0.95; // Dignified, calm cadence
  utterance.pitch = 0.98;

  utterance.onstart = () => {
    onStart();
  };
  utterance.onend = () => {
    onEnd();
  };
  utterance.onerror = () => {
    onEnd();
  };

  synth.speak(utterance);

  return () => {
    synth.cancel();
  };
}
