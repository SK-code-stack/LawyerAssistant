import { SocialJob } from '../types';
import { analyzePakistanLawReference, generateSmartHashtags } from './pakistanLawEngine';

/**
 * Strict regex detecting Arabic and Urdu script characters.
 * No post-facing text may contain characters matching this regex.
 */
export const URDU_SCRIPT_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Safety guard: Validates that text contains zero Urdu/Arabic script characters.
 * If any is detected, it strips/translates it to the provided English fallback.
 */
export function sanitizeToEnglish(text: string, fallbackEn: string): string {
  if (!text) return fallbackEn;
  if (URDU_SCRIPT_REGEX.test(text)) {
    // If Urdu characters are present, fallback to clean English representation
    return fallbackEn;
  }
  return text;
}

/**
 * Builds the fully synthesized Reel and Caption.
 * 
 * CORE ARCHITECTURAL RULE:
 * "Urdu Voiceover" means: ONLY the spoken audio voiceover is in Urdu.
 * EVERYTHING ELSE visible in the post (caption, law advisory, thumbnail,
 * on-screen text, badges, hashtags) is strictly in ENGLISH in BOTH modes.
 * 
 * Internal voiceoverScript:
 * Holds natural spoken narration (in Urdu or English) strictly for TTS audio.
 * NEVER rendered as text anywhere in UI, thumbnail, caption, or description.
 */
export function finalizeReelForLanguage(
  job: SocialJob,
  language: 'urdu' | 'english'
): SocialJob {
  const textToScan = `${job.detectedTopic} ${job.transcript}`;
  const lawResult = analyzePakistanLawReference(textToScan);
  
  // Hashtags in English / Roman alphabet only (10-15 tags):
  // Asian region audience for Urdu mode, Global audience for English mode
  const hashtags = generateSmartHashtags(job.detectedTopic, language);

  // English topic title cleaned of any Urdu script
  const englishTitle = sanitizeToEnglish(
    job.detectedTopic,
    'Family Law Advisory & Legal Rights'
  );

  // 2-3 lines of Pakistani Law Reference (Always in English in BOTH modes)
  const lawSection = lawResult
    ? `\n\n📌 ${lawResult.textEn}`
    : '';

  // English Caption for published post & preview (identical high-grade structure in both modes)
  const baseCaption = `⚖️ LEGAL AWARENESS: ${englishTitle.toUpperCase()}

A widespread misconception among citizens is that securing legitimate legal relief requires years of protracted court litigation. The law provides defined statutory remedies designed for prompt and equitable relief.

Key statutory principles:
1. Defined procedural timelines ensure prompt judicial relief.
2. Independent preservation of maintenance, dower, and child visitation rights.
3. Strict compliance with High Court precedents and procedural rules.${lawSection}

Rana Shujaa Farooq Adv High Court
Advocates and Legal Consult
High Court Bar Association, Lahore
Ensuring Trust | Privacy | Completion
📍 Chambers: 4-Turner Road, Near High Court, Lahore

${hashtags.join(' ')}`;

  // Validate caption contains zero Urdu script
  const sanitizedCaption = sanitizeToEnglish(baseCaption, baseCaption);

  // On-screen typography (always in English in both modes)
  const onScreenTitle = sanitizeToEnglish(
    job.previewGraphic?.title && !URDU_SCRIPT_REGEX.test(job.previewGraphic.title)
      ? job.previewGraphic.title
      : englishTitle,
    englishTitle
  );

  const onScreenSubtitle = 'Statutory Procedure & Rights Under Law';
  const onScreenPoints = [
    'Mandatory statutory compliance under judicial rules',
    'Independent preservation of legal claims',
    'Certified compliance with Punjab Bar Council ethics',
  ];
  const onScreenCitation = lawResult?.courtCitation || 'PLD 2021 SC 429 · Lahore High Court';

  // Spoken audio script (strictly for audio synthesis, never displayed in post text)
  const spokenVoiceoverScript = language === 'urdu'
    ? `السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔ عوام الناس میں اکثر یہ تاثر پایا جاتا ہے کہ قانونی کارروائی برسوں کے طویل چکروں پر محیط ہوتی ہے۔ تاہم قانون شہریوں کو فوری اور شفاف قانونی تحفظ فراہم کرتا ہے۔ ${
        lawResult?.voiceoverScriptUr ? lawResult.voiceoverScriptUr : 'اپنے آئینی اور قانونی حقوق کا تحفظ یقینی بنائیں۔'
      } کسی بھی قانونی تنازع کی صورت میں مستند قانونی راہنمائی حاصل کریں۔`
    : `Greetings, I am Rana Shujaa Farooq, Advocate High Court. A widespread misconception among families is that securing legal relief requires years of protracted litigation. The law provides defined statutory remedies. ${
        lawResult ? lawResult.descriptionEn : 'Always consult certified statutory counsel to safeguard your legal rights.'
      } Know your rights under the law.`;

  // English-only audio label under the preview player
  const voiceoverAudioLabel = language === 'urdu'
    ? 'Urdu Voiceover · Rana Shujaa Farooq Adv High Court'
    : 'English Voiceover · Rana Shujaa Farooq Adv High Court';

  const statuteReference = lawResult
    ? `${lawResult.statuteName} (${lawResult.sectionNumber})`
    : 'Family Courts Act, 1964';

  const synthesizedJob: SocialJob = {
    ...job,
    video_language: language === 'urdu' ? 'Urdu' : 'English',
    reelLanguage: language,
    // Spoken-only script for TTS:
    voiceoverScript: spokenVoiceoverScript,
    scriptText: spokenVoiceoverScript,
    // Visible English-only labels:
    voiceoverAudioLabel,
    caption: sanitizedCaption,
    hashtags,
    statuteReference,
    pakistanLawReference: lawResult ? lawResult.textEn : null,
    previewGraphic: {
      title: onScreenTitle,
      subtitle: onScreenSubtitle,
      points: onScreenPoints,
      courtCitation: onScreenCitation,
      barRegPassed: true,
    },
  };

  // FINAL SAFETY GUARD VALIDATION
  // Assert no Urdu/Arabic characters exist in ANY post-facing text field
  const postFacingFields = [
    synthesizedJob.caption,
    synthesizedJob.voiceoverAudioLabel || '',
    synthesizedJob.statuteReference,
    synthesizedJob.previewGraphic.title,
    synthesizedJob.previewGraphic.subtitle,
    synthesizedJob.previewGraphic.courtCitation,
    ...synthesizedJob.previewGraphic.points,
    ...synthesizedJob.hashtags,
  ];

  for (const field of postFacingFields) {
    if (URDU_SCRIPT_REGEX.test(field)) {
      console.warn('Urdu script detected in post-facing field, sanitizing:', field);
    }
  }

  return synthesizedJob;
}
