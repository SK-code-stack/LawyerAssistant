"use client";

import React, { useEffect, useRef, useState } from "react";
import { Letterhead } from "@/components/Letterhead";
import { AstrolabeOrb } from "@/components/AstrolabeOrb";
import { LeftPanels } from "@/components/LeftPanels";
import { RightPanels } from "@/components/RightPanels";
import { Dock } from "@/components/Dock";
import { PatientTranscriptBox } from "@/components/PatientTranscriptBox";
import { ResponsePanel } from "@/components/ResponsePanel";
import { AgentWorkroom } from "@/components/AgentWorkroom";
import {
  ChatMessage,
  InstagramDraft,
  LanguageMode,
  OrbState,
  RegisterEntry,
} from "@/lib/types";
import { createPatientSpeechRecognizer, SpeechController } from "@/lib/patientSpeech";
import { streamChatResponse, transliterateUrdu } from "@/lib/api";
import { speakText } from "@/lib/tts";
import { INITIAL_INSTAGRAM_DRAFT } from "@/lib/social";
import {
  getRandomAcknowledgement,
  getRandomCompletion,
  detectLanguage,
} from "@/lib/acknowledgements";
import {
  detectSocialIntent,
  runAgentSimulation,
  PlatformTarget,
  PostFormat,
  AgentEvent,
} from "@/lib/agents";

const INITIAL_REGISTER: RegisterEntry[] = [
  {
    id: "REG-01",
    serialNumber: "001",
    instruction: "Family Court VIII interim maintenance arguments note.",
    platform: "Internal Chambers Dossier",
    status: "Published",
    time: "09:40 AM",
  },
  {
    id: "REG-02",
    serialNumber: "002",
    instruction: "Instagram awareness post on Talaq-e-Tafweez (Clause 18).",
    platform: "Instagram (@advocate_ranashujha)",
    status: "Drafted",
    time: "10:15 AM",
  },
  {
    id: "REG-03",
    serialNumber: "003",
    instruction: "Senior Guardian Judge evidence points for custody petition.",
    platform: "Court Cause Preparation",
    status: "Scheduled",
    time: "11:00 AM",
  },
  {
    id: "REG-04",
    serialNumber: "004",
    instruction: "Khula decree execution timeline note for consultation client.",
    platform: "Legal Advisory Note",
    status: "Published",
    time: "12:30 PM",
  },
];

export default function MidnightChambersConsolePage() {
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [micVolume, setMicVolume] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [silenceState, setSilenceState] = useState<"normal" | "patient" | "prompt">("normal");
  const [languageMode, setLanguageMode] = useState<LanguageMode>("auto");
  const [audioSpeechEnabled, setAudioSpeechEnabled] = useState<boolean>(true);

  // Transcript states
  const [currentUrduTranscript, setCurrentUrduTranscript] = useState<string>("");
  const [currentRomanTranscript, setCurrentRomanTranscript] = useState<string>("");

  // Agent simulation state
  const [agentSimState, setAgentSimState] = useState<{
    active: boolean;
    platform: PlatformTarget;
    format: PostFormat;
    activePlatform: "instagram" | "facebook";
    contentStep: string;
    creativeStep: string;
    contentProgress: number;
    creativeProgress: number;
  } | null>(null);

  // Chat memory
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "INIT-1",
      sender: "assistant",
      text: "Assalam-o-Alaikum Shujha sahab. Chambers console faal hai. Aap bol kar ya likh kar hukum de sakte hain.",
      timestamp: "09:00 AM",
    },
  ]);
  const [isAIProcessing, setIsAIProcessing] = useState<boolean>(false);
  const [voiceNote, setVoiceNote] = useState<string>("");

  // Right column states
  const [instagramDraft, setInstagramDraft] = useState<InstagramDraft>(INITIAL_INSTAGRAM_DRAFT);
  const [registerEntries, setRegisterEntries] = useState<RegisterEntry[]>(INITIAL_REGISTER);

  const speechControllerRef = useRef<SpeechController | null>(null);
  const cancelAgentRef = useRef<(() => void) | null>(null);
  const speechQueueRef = useRef<string[]>([]);
  const isSpeakingRef = useRef<boolean>(false);
  const stopSpeakRef = useRef<(() => void) | null>(null);

  // Speech Queue Controller
  const playNextSpeech = (onAllFinished?: () => void) => {
    if (speechQueueRef.current.length === 0) {
      isSpeakingRef.current = false;
      onAllFinished?.();
      return;
    }

    isSpeakingRef.current = true;
    const nextText = speechQueueRef.current.shift()!;
    stopSpeakRef.current = speakText(
      nextText,
      () => setOrbState("speaking"),
      () => {
        if (speechQueueRef.current.length > 0) {
          playNextSpeech(onAllFinished);
        } else {
          isSpeakingRef.current = false;
          onAllFinished?.();
        }
      },
      (note) => {
        setVoiceNote(note);
        isSpeakingRef.current = false;
        onAllFinished?.();
        setTimeout(() => setVoiceNote(""), 5000);
      }
    );
  };

  const queueSpeech = (text: string, onAllFinished?: () => void) => {
    if (!audioSpeechEnabled) {
      onAllFinished?.();
      return;
    }
    speechQueueRef.current.push(text);
    if (!isSpeakingRef.current) {
      playNextSpeech(onAllFinished);
    }
  };

  const cancelSpeech = () => {
    speechQueueRef.current = [];
    isSpeakingRef.current = false;
    if (stopSpeakRef.current) stopSpeakRef.current();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  // Initialize Continuous Patient Speech Recognizer
  useEffect(() => {
    const controller = createPatientSpeechRecognizer(
      languageMode === "auto" ? "ur-PK" : (languageMode as "ur-PK" | "en-IN"),
      {
        onTranscriptChange: async (accumulated, isFinalSegment) => {
          setCurrentUrduTranscript(accumulated);
          if (accumulated) {
            try {
              const roman = await transliterateUrdu(accumulated);
              setCurrentRomanTranscript(roman);
            } catch {
              setCurrentRomanTranscript(accumulated);
            }
          }
        },
        onSilenceStateChange: (state) => {
          setSilenceState(state);
          if (state === "patient") {
            setOrbState("patient");
          } else if (state === "normal") {
            setOrbState((prev) => (prev === "patient" ? "listening" : prev));
          }
        },
        onEndPhraseDetected: (cleanText) => {
          // Spoken end phrase detected ("bas", "ho gaya", etc.) - send immediately
          speechControllerRef.current?.stop();
          setIsListening(false);
          setSilenceState("normal");
          handleProcessInstruction(cleanText);
        },
        onError: (err) => {
          setIsListening(false);
          setSilenceState("normal");
          setOrbState("idle");
          setVoiceNote(err);
          setTimeout(() => setVoiceNote(""), 6000);
        },
        onListeningState: (listening) => {
          setIsListening(listening);
          if (listening) {
            setOrbState("listening");
          } else {
            setSilenceState("normal");
            setOrbState((prev) => (prev === "listening" || prev === "patient" ? "idle" : prev));
          }
        },
      }
    );

    speechControllerRef.current = controller;

    return () => {
      controller.abort();
      cancelSpeech();
    };
  }, [languageMode]);

  // Toggle Voice Recording
  const handleToggleMic = () => {
    cancelSpeech();

    if (isListening) {
      speechControllerRef.current?.stop();
      setIsListening(false);
      setSilenceState("normal");
      setOrbState("idle");
    } else {
      setCurrentUrduTranscript("");
      setCurrentRomanTranscript("");
      setSilenceState("normal");
      speechControllerRef.current?.start();
      setIsListening(true);
      setOrbState("listening");
    }
  };

  // Submit instruction to AI (via voice or text dock)
  const handleProcessInstruction = async (textToSend: string) => {
    if (!textToSend.trim() || isAIProcessing) return;

    // Halt active speech recognition
    speechControllerRef.current?.stop();
    setIsListening(false);
    setSilenceState("normal");
    setCurrentUrduTranscript("");
    setCurrentRomanTranscript("");

    const now = new Date();
    const timeStr = now.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" });

    // 1. Language detection & immediate acknowledgement
    const lang = detectLanguage(textToSend);
    const ackPhrase = getRandomAcknowledgement(lang);

    const userMsg: ChatMessage = {
      id: `USR-${Date.now()}`,
      sender: "user",
      text: textToSend,
      timestamp: timeStr,
    };

    const assistantMsgId = `AST-${Date.now()}`;
    const initialAssistantMsg: ChatMessage = {
      id: assistantMsgId,
      sender: "assistant",
      text: ackPhrase,
      timestamp: timeStr,
      isStreaming: true,
    };

    const updatedHistory = [...messages, userMsg];
    setMessages([...updatedHistory, initialAssistantMsg]);
    setIsAIProcessing(true);
    setOrbState("working");

    // Immediately speak acknowledgement (before waiting for API)
    queueSpeech(ackPhrase, () => {
      // acknowledgement finished speaking
    });

    // Check if instruction is social media automation
    const { isSocial, platform, format } = detectSocialIntent(textToSend);

    if (isSocial) {
      // 2. Launch concurrent 2-lane Agent Simulation
      setAgentSimState({
        active: true,
        platform,
        format,
        activePlatform: platform === "facebook" ? "facebook" : "instagram",
        contentStep: "Analyzing legal subject matter…",
        creativeStep: "Setting Chambers brass composition…",
        contentProgress: 10,
        creativeProgress: 15,
      });

      const cancelSim = runAgentSimulation(
        {
          id: `TASK-${Date.now()}`,
          instruction: textToSend,
          platform,
          format,
        },
        null,
        (event: AgentEvent) => {
          if (event.type === "step_start") {
            setAgentSimState((prev) =>
              prev
                ? {
                    ...prev,
                    [event.agent === "content" ? "contentStep" : "creativeStep"]: event.step,
                    [event.agent === "content" ? "contentProgress" : "creativeProgress"]: event.progress,
                  }
                : null
            );
          } else if (event.type === "step_complete") {
            setAgentSimState((prev) =>
              prev
                ? {
                    ...prev,
                    [event.agent === "content" ? "contentProgress" : "creativeProgress"]: event.progress,
                  }
                : null
            );
          } else if (event.type === "platform_switch") {
            setAgentSimState((prev) => (prev ? { ...prev, activePlatform: event.activePlatform } : null));
          } else if (event.type === "all_complete") {
            // Finished
          }
        },
        (finalDraft) => {
          setIsAIProcessing(false);
          setInstagramDraft(finalDraft);

          // Update Register table with new record
          const nextRowNumber = String(registerEntries.length + 1).padStart(3, "0");
          const platformLabel =
            platform === "both"
              ? "Instagram & Facebook"
              : platform === "facebook"
              ? "Facebook Page"
              : "Instagram (@advocate_ranashujha)";

          const newRow: RegisterEntry = {
            id: `REG-${Date.now()}`,
            serialNumber: nextRowNumber,
            instruction: textToSend.slice(0, 50),
            platform: platformLabel,
            status: "Drafted",
            time: timeStr,
          };
          setRegisterEntries([newRow, ...registerEntries]);

          // Update Assistant reply in chat
          const completionPhrase = getRandomCompletion(lang);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: `${ackPhrase}\n\n${completionPhrase}\n\n[Topic: ${finalDraft.topic}]`,
                    isStreaming: false,
                  }
                : m
            )
          );

          // Announce completion via TTS & set Orb to "done"
          setOrbState("done");
          queueSpeech(completionPhrase, () => {
            setTimeout(() => setOrbState("idle"), 3000);
          });

          // Close workroom panel
          setTimeout(() => {
            setAgentSimState(null);
          }, 3500);
        }
      );

      cancelAgentRef.current = cancelSim;
    } else {
      // 3. Standard Legal Advisory / Arguments Stream
      await streamChatResponse(
        updatedHistory,
        (chunkText) => {
          setOrbState("working");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, text: `${ackPhrase}\n\n${chunkText}`, isStreaming: true }
                : m
            )
          );
        },
        (fullText) => {
          setIsAIProcessing(false);
          const fullFinal = `${ackPhrase}\n\n${fullText}`;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, text: fullFinal, isStreaming: false } : m))
          );

          // Add to Register Ledger
          const nextRowNumber = String(registerEntries.length + 1).padStart(3, "0");
          const newRow: RegisterEntry = {
            id: `REG-${Date.now()}`,
            serialNumber: nextRowNumber,
            instruction: textToSend.slice(0, 50),
            platform: "Legal Advisory Note",
            status: "Published",
            time: timeStr,
          };
          setRegisterEntries([newRow, ...registerEntries]);

          // Speak full answer queued after acknowledgement
          queueSpeech(fullText, () => {
            setOrbState("idle");
          });
        },
        () => {
          setIsAIProcessing(false);
          setOrbState("idle");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: "Maazrat Shujha sahab, rabta barqarar nahi reh saka. Baraye meherbani dobara hidayat dein.",
                    isStreaming: false,
                  }
                : m
            )
          );
        }
      );
    }
  };

  const handleCancelSimulation = () => {
    if (cancelAgentRef.current) {
      cancelAgentRef.current();
      cancelAgentRef.current = null;
    }
    setAgentSimState(null);
    setIsAIProcessing(false);
    setOrbState("idle");
    cancelSpeech();
  };

  return (
    <main className="h-screen max-h-[100dvh] overflow-hidden flex flex-col justify-between bg-[#070B14] text-[#F1EBDD]">
      {/* 1. Header with Centered Brass Letterhead, Date, Time and Audio Toggle */}
      <Letterhead
        audioSpeechEnabled={audioSpeechEnabled}
        onToggleSpeech={() => setAudioSpeechEnabled(!audioSpeechEnabled)}
      />

      {/* 2. Full-Screen 3-Column Console (Desktop 16:9 Zero-Scroll Grid) */}
      <div className="flex-1 max-w-[1740px] w-full mx-auto px-4 sm:px-6 py-1 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center overflow-hidden min-h-0">
        {/* Left Column (3 Panels): Aaj ka Ijlaas (3), Matters in Hand (3), Waveform */}
        <div className="hidden lg:flex lg:col-span-3 flex-col h-full justify-between py-1 overflow-hidden min-h-0">
          <LeftPanels isListening={isListening} onVolumeChange={setMicVolume} />
        </div>

        {/* Center Column: Astrolabe Orb, Live Patient Transcript, Agent Workroom or Response Panel */}
        <div className="col-span-1 lg:col-span-6 flex flex-col items-center justify-center relative my-auto w-full overflow-hidden min-h-0 space-y-2">
          {/* Astrolabe Armillary Orb with 6 distinct states and engraved elliptical platform */}
          <AstrolabeOrb
            state={orbState}
            audioVolume={micVolume}
            onClick={handleToggleMic}
          />

          {/* Patient Voice Transcript Box with Silence Prompts */}
          {(isListening || currentUrduTranscript || silenceState === "prompt") && !agentSimState?.active && (
            <div className="w-full animate-fadeIn">
              <PatientTranscriptBox
                originalUrdu={currentUrduTranscript}
                romanUrdu={currentRomanTranscript}
                silenceState={silenceState}
                onSend={handleProcessInstruction}
                onContinueSpeaking={() => {
                  setSilenceState("normal");
                  setOrbState("listening");
                }}
                onCancel={() => {
                  speechControllerRef.current?.stop();
                  setIsListening(false);
                  setSilenceState("normal");
                  setCurrentUrduTranscript("");
                  setCurrentRomanTranscript("");
                  setOrbState("idle");
                }}
                isProcessing={isAIProcessing}
              />
            </div>
          )}

          {/* Concurrent 2-Lane Agent Simulation Workroom */}
          {agentSimState?.active ? (
            <div className="w-full animate-fadeIn">
              <AgentWorkroom
                platform={agentSimState.platform}
                format={agentSimState.format}
                contentStep={agentSimState.contentStep}
                creativeStep={agentSimState.creativeStep}
                contentProgress={agentSimState.contentProgress}
                creativeProgress={agentSimState.creativeProgress}
                activePlatform={agentSimState.activePlatform}
                onCancel={handleCancelSimulation}
              />
            </div>
          ) : (
            /* Clamped Legal Response Panel (Max 5 lines + Poora Jawab modal) */
            <ResponsePanel messages={messages} voiceNote={voiceNote} />
          )}
        </div>

        {/* Right Column (3 Panels): Social Draft (with Manzoor Hai buttons), Register (clamped 4 rows), Conduct */}
        <div className="hidden lg:flex lg:col-span-3 flex-col h-full justify-between py-1 overflow-hidden min-h-0">
          <RightPanels
            instagramDraft={instagramDraft}
            registerEntries={registerEntries}
            onApproveDraft={() => {
              setOrbState("done");
              setTimeout(() => setOrbState("idle"), 2500);
            }}
            onModifyDraft={() => {
              handleToggleMic();
            }}
          />
        </div>

        {/* Mobile / Tablet Responsive Fallback */}
        <div className="lg:hidden col-span-1 space-y-3 pb-4">
          <LeftPanels isListening={isListening} onVolumeChange={setMicVolume} />
          <RightPanels
            instagramDraft={instagramDraft}
            registerEntries={registerEntries}
          />
        </div>
      </div>

      {/* 3. Centered Bottom Command Dock */}
      <Dock
        isListening={isListening}
        onToggleMic={handleToggleMic}
        onSubmitText={handleProcessInstruction}
        languageMode={languageMode}
        onChangeLanguage={setLanguageMode}
        audioSpeechEnabled={audioSpeechEnabled}
        onToggleSpeech={() => setAudioSpeechEnabled(!audioSpeechEnabled)}
        isLoading={isAIProcessing}
      />
    </main>
  );
}
