export type OrbState = "idle" | "listening" | "patient" | "working" | "speaking" | "done";

export type LanguageMode = "auto" | "ur-PK" | "roman" | "en-IN";

export interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  romanText?: string;
  detectedLang?: "urdu" | "roman" | "english" | "mixed";
  timestamp: string;
  isStreaming?: boolean;
}

export interface RegisterEntry {
  id: string;
  serialNumber: string;
  instruction: string;
  platform: string;
  status: "Received" | "Drafted" | "Awaiting Approval" | "Scheduled" | "Published";
  time: string;
}

export interface InstagramDraft {
  id: string;
  caption: string;
  topic: string;
  complianceChecked: boolean;
  scheduledTime: string;
  aspectRatio: "4:5" | "1:1" | "9:16";
  tags: string[];
}
