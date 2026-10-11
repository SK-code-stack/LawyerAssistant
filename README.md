# Advocate Rana Shujha — Social Media Command Room

A voice-first "Personal Chief of Staff" web application designed specifically for **Advocate Rana Shujha** (Senior Family Law Advocate, High Court Bar Association, Lahore).

Built with **React**, **Vite**, **TypeScript**, **Tailwind CSS**, and **Framer Motion**, featuring an interactive HTML5 Canvas "Tiny Office" multi-agent work floor and realistic Meta (Instagram & Facebook) publication previews.

---

## 🏛️ Design Philosophy & Aesthetics
- **Law-Firm Grade Dignity**: Built upon deep midnight navy (`#0A1020`), refined surfaces (`#111A2E` / `#16223A`), restrained brass gold (`#C8A24A`), emerald success (`#3FB68B`), and text ivory (`#F3EEE3`).
- **Typography**: Cormorant Garamond for the Advocate's title and legal masthead; Inter for all interface elements and metrics.
- **Language Strictness**: All UI labels, buttons, navigation, and status badges are in clean English. Spoken and typed voice transcripts are preserved verbatim in Roman Urdu or English.
- **Zero Aggressive Cutoffs**: Implements a continuous speech loop with Web Audio volume reactivity that respects pauses, breaths, and water sips. Only a deliberate tap on the avatar or mic submits the instruction.

---

## 🚀 Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the Vite dev server
npm run dev

# 3. Build for production
npm run build
```

The application runs on `http://127.0.0.1:5173/`.

---

## 🔌 Connecting Real Voice & Backend Automation

All backend and voice interactions are decoupled behind clean, modular stub functions in [`src/services/voiceStub.ts`](file:///C:/ai-wakeel-assistant/src/services/voiceStub.ts). Here is how to connect real production backends:

### 1. High-Precision Urdu & English Speech Recognition
Currently, the client uses the browser's native `webkitSpeechRecognition` with continuous listening and a Web Audio API `AnalyserNode` for volume rings.
To connect a cloud voice pipeline:
- **Streaming Audio Websocket**: Replace the `MediaStream` handler with an audio stream pipe to **Deepgram Nova-2** (supports Urdu `ur` and English code-switching) or **OpenAI Whisper Realtime API**.
- Pipe interim transcription tokens directly into `callbacks.onInterimResult(token)`.

```typescript
// Example replacement in src/services/voiceStub.ts
const socket = new WebSocket('wss://api.deepgram.com/v1/listen?language=ur&model=nova-2');
mediaRecorder.ondataavailable = (e) => socket.send(e.data);
socket.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  callbacks.onInterimResult(data.channel.alternatives[0].transcript);
};
```

### 2. Legal Intent Extraction & Chief of Staff Reasoning
In `submitCommand(commandText: string)`:
- Send the verbatim transcript to Google Gemini 1.5 Pro or OpenAI GPT-4o with structured tool schemas:
  - Input: Spoken prompt (e.g. *"Instagram aur Facebook dono pe aik reel banao khula pe"*).
  - Output: JSON matching `{ platform: "both", format: "reel", topic: "Khula Decrees under Family Courts Act 1964", statutoryReference: "Section 10(4)", avatarReply: "..." }`.

### 3. Real Multi-Agent Workflow Execution
In `approveJob(jobId: string)`:
- Trigger an autonomous agent workflow engine (e.g., LangGraph, CrewAI, or n8n):
  - **Researcher Agent**: Queries the Pakistan Code and Lahore High Court law repositories.
  - **Writer Agent**: Generates plain-English public legal advisory copy.
  - **Compliance Agent**: Validates adherence to the Pakistan Legal Practitioners & Bar Councils Act 1973 (Canons of Professional Conduct Rule 134 regarding permissible legal awareness vs. prohibited advertising).
  - **Designer / Video Agent**: Trims vertical 9:16 footage with Remotion or FFmpeg and applies branding.

### 4. Meta Social Media Publishing (Instagram & Facebook)
In `publishJob(jobId: string, platform: PlatformChoice)`:
- **Instagram Feed / Reels**:
  1. POST to `https://graph.facebook.com/v20.0/{ig_user_id}/media` with `media_type=REELS` or `CAROUSEL`, `video_url`, and `caption`.
  2. Poll container status until `FINISHED`.
  3. POST to `https://graph.facebook.com/v20.0/{ig_user_id}/media_publish` with `creation_id`.
- **Facebook Pages**:
  1. POST to `https://graph.facebook.com/v20.0/{page_id}/feed` with `message`, `link`, or `attached_media`.

---

## ♿ Accessibility & WCAG Compliance
- Keyboard shortcuts: `Space` triggers and submits voice recording; `Esc` dismisses slide-over drawers.
- WCAG AA color contrast verified across deep navy surfaces and brass gold accents.
- Responsive across all viewports from 390px (mobile iPhone) to 1440px+ (desktop workstation).
