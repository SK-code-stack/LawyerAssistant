import { InstagramDraft, RegisterEntry } from "./types";

export type PlatformTarget = "instagram" | "facebook" | "both";
export type PostFormat = "post" | "reel" | "story";

export interface AgentStep {
  id: string;
  label: string;
  urduLabel: string;
  durationMs: number;
}

export interface AgentTask {
  id: string;
  instruction: string;
  platform: PlatformTarget;
  format: PostFormat;
}

export type AgentEvent =
  | { type: "step_start"; agent: "content" | "creative"; step: string; urduStep: string; progress: number }
  | { type: "step_complete"; agent: "content" | "creative"; progress: number }
  | { type: "platform_switch"; activePlatform: "instagram" | "facebook" }
  | { type: "all_complete"; draft: InstagramDraft };

export function detectSocialIntent(text: string): { isSocial: boolean; platform: PlatformTarget; format: PostFormat } {
  const lower = text.toLowerCase();
  const isUrduScript = /[\u0600-\u06FF]/.test(text);

  const hasInsta = lower.includes("insta") || lower.includes("instagram") || (isUrduScript && text.includes("انسٹا"));
  const hasFb = lower.includes("facebook") || lower.includes("fb") || (isUrduScript && text.includes("فیس بک"));
  const hasPost = lower.includes("post") || lower.includes("پوسٹ") || lower.includes("draft") || lower.includes("ڈرافٹ");
  const hasReel = lower.includes("reel") || lower.includes("ریل") || lower.includes("video") || lower.includes("ویڈیو");
  const hasStory = lower.includes("story") || lower.includes("سٹوری");

  const isSocial = hasInsta || hasFb || hasPost || hasReel || hasStory || lower.includes("marketing") || lower.includes("caption");

  let platform: PlatformTarget = "instagram";
  if (hasInsta && hasFb) platform = "both";
  else if (hasFb) platform = "facebook";
  else platform = "instagram";

  let format: PostFormat = "post";
  if (hasReel) format = "reel";
  else if (hasStory) format = "story";

  return { isSocial, platform, format };
}

/**
 * Event-emitter style agent workflow simulation.
 * Drives simultaneous content & creative lanes with clean progress states.
 */
export function runAgentSimulation(
  task: AgentTask,
  generatedCaption: string | null,
  onEvent: (event: AgentEvent) => void,
  onFinished: (draft: InstagramDraft) => void
): () => void {
  let isCancelled = false;

  const contentSteps: AgentStep[] = [
    { id: "c1", label: "Analyzing legal subject matter…", urduLabel: "Mauzu samajh raha hoon…", durationMs: 2200 },
    { id: "c2", label: "Drafting dignified family law caption…", urduLabel: "Caption likh raha hoon…", durationMs: 2600 },
    { id: "c3", label: "Selecting scholarly legal hashtags…", urduLabel: "Hashtags chun raha hoon…", durationMs: 1800 },
    { id: "c4", label: "Verifying Bar Council compliance…", urduLabel: "Bar Council rules check kar raha hoon…", durationMs: 2000 },
  ];

  const creativeSteps: AgentStep[] = task.format === "reel"
    ? [
        { id: "v1", label: "Structuring reel scene timeline…", urduLabel: "Reel ka script aur scenes bana raha hoon…", durationMs: 2500 },
        { id: "v2", label: "Composing restrained visual typography…", urduLabel: "Visual tayyar kar raha hoon…", durationMs: 2400 },
        { id: "v3", label: "Calibrating pacing and audio levels…", urduLabel: "Timing aur transitions set kar raha hoon…", durationMs: 2200 },
        { id: "v4", label: "Rendering 9:16 high-definition preview…", urduLabel: "Final preview bana raha hoon…", durationMs: 2100 },
      ]
    : [
        { id: "v1", label: "Composing formal typography layout…", urduLabel: "Visual tayyar kar raha hoon…", durationMs: 2500 },
        { id: "v2", label: "Applying Chambers signature brass framing…", urduLabel: "Chambers template set kar raha hoon…", durationMs: 2600 },
        { id: "v3", label: "Rendering high-resolution carousel asset…", urduLabel: "Final preview bana raha hoon…", durationMs: 2400 },
      ];

  let contentCompleted = false;
  let creativeCompleted = false;

  const checkBothDone = () => {
    if (contentCompleted && creativeCompleted && !isCancelled) {
      const finalCaption = generatedCaption || (
        task.format === "reel"
          ? "Family Law Awareness Series · Reel Script\n\nScene 1: Introduction to Nikah-Nama Clauses\nScene 2: Statutory Protection under Family Courts Act 1964\nScene 3: Dignified Resolution of Matrimonial Disputes\n\n— Chambers of Advocate Rana Shujha, Lahore"
          : "Statutory Guidance · Chambers of Advocate Rana Shujha\n\nEnsuring transparency in marriage stipulations protects matrimonial peace and safeguards legal rights under Pakistani Family Laws.\n\n#FamilyLawLahore #LegalAwareness #LahoreHighCourt"
      );

      const finalDraft: InstagramDraft = {
        id: `DRAFT-${Date.now()}`,
        topic: task.instruction.slice(0, 45) + "…",
        caption: finalCaption,
        complianceChecked: true,
        scheduledTime: task.format === "reel" ? "Reel · 9:16 Ready" : "Post · 4:5 Ready",
        aspectRatio: task.format === "reel" ? "9:16" : "4:5",
        tags: ["#FamilyLaw", "#AdvocateRanaShujha", "#LegalLiteracy"],
      };

      onEvent({ type: "all_complete", draft: finalDraft });
      onFinished(finalDraft);
    }
  };

  // Content Lane Execution
  (async () => {
    for (let i = 0; i < contentSteps.length; i++) {
      if (isCancelled) return;
      const step = contentSteps[i];
      const progress = Math.round(((i) / contentSteps.length) * 100);
      onEvent({ type: "step_start", agent: "content", step: step.label, urduStep: step.urduLabel, progress });
      await new Promise((r) => setTimeout(r, step.durationMs));
      onEvent({ type: "step_complete", agent: "content", progress: Math.round(((i + 1) / contentSteps.length) * 100) });
    }
    contentCompleted = true;
    checkBothDone();
  })();

  // Creative Lane Execution (Concurrent)
  (async () => {
    for (let j = 0; j < creativeSteps.length; j++) {
      if (isCancelled) return;
      const step = creativeSteps[j];
      const progress = Math.round(((j) / creativeSteps.length) * 100);
      onEvent({ type: "step_start", agent: "creative", step: step.label, urduStep: step.urduLabel, progress });
      await new Promise((r) => setTimeout(r, step.durationMs));
      onEvent({ type: "step_complete", agent: "creative", progress: Math.round(((j + 1) / creativeSteps.length) * 100) });
    }
    creativeCompleted = true;
    checkBothDone();
  })();

  // Platform alternation if 'both'
  let platformInterval: any = null;
  if (task.platform === "both") {
    let currentP: "instagram" | "facebook" = "instagram";
    platformInterval = setInterval(() => {
      if (isCancelled) return;
      currentP = currentP === "instagram" ? "facebook" : "instagram";
      onEvent({ type: "platform_switch", activePlatform: currentP });
    }, 3200);
  }

  return () => {
    isCancelled = true;
    if (platformInterval) clearInterval(platformInterval);
  };
}
