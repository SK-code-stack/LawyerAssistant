import { AgentCharacter, HistoryRecord, SocialJob, PlatformChoice, FormatChoice, ScheduleChoice } from '../types';
import { analyzePakistanLawReference, generateSmartHashtags } from './pakistanLawEngine';

export const INITIAL_HISTORY: HistoryRecord[] = [
  {
    id: 'HIST-104',
    title: 'Talaq-e-Tafweez: Clause 18 of Nikahnama Explained',
    transcript: 'Talaq-e-Tafweez par aik awareness post tayyar karo Facebook aur Insta pe',
    platform: 'both',
    format: 'post',
    timestamp: 'Yesterday at 5:30 PM',
    status: 'Published',
    engagement: '14.2K reach · 1,420 likes · 840 shares',
    captionExcerpt: 'Clause 18 grants the wife the unconditional right to dissolve marriage without surrendering dower...',
    likes: 1420,
    shares: 840,
    comments: 128,
    views: '18.4K',
    reach: '14.2K',
    postUrl: 'https://instagram.com/rana_shujaa_farooq_adv',
  },
  {
    id: 'HIST-103',
    title: 'Khula Execution Timelines & Family Courts Act 1964',
    transcript: 'Khula decree ki timeline par reel banao',
    platform: 'instagram',
    format: 'reel',
    timestamp: '3 days ago',
    status: 'Published',
    engagement: '38.5K views · 3,850 likes · 2,100 shares',
    captionExcerpt: 'Under Section 10(4) of the Family Courts Act 1964, reconciliation failure leads to an immediate decree...',
    likes: 3850,
    shares: 2100,
    comments: 342,
    views: '42.1K',
    reach: '38.5K',
    postUrl: 'https://instagram.com/rana_shujaa_farooq_adv',
  },
  {
    id: 'HIST-102',
    title: 'Interim Custody & Guardian Court Evidentiary Checklist',
    transcript: 'Child custody petition interim maintenance post for Facebook',
    platform: 'facebook',
    format: 'post',
    timestamp: '5 days ago',
    status: 'Published',
    engagement: '9.8K reach · 980 likes · 410 shares',
    captionExcerpt: 'Welfare of the minor remains paramount. Guardian Court guidelines for interim visitation schedules...',
    likes: 980,
    shares: 410,
    comments: 72,
    views: '11.5K',
    reach: '9.8K',
    postUrl: 'https://facebook.com/ranashujaafarooqadv',
  },
  {
    id: 'HIST-101',
    title: 'Maintenance Arrears: Attachment of Property Decrees',
    transcript: 'Maintenance orders execution schedule post',
    platform: 'both',
    format: 'post',
    timestamp: 'Last week',
    status: 'Scheduled',
    engagement: 'Scheduled for Friday 6:00 PM · Meta Graph Queue',
    captionExcerpt: 'Execution of maintenance decrees through arrest warrants and immovable property attachment...',
    likes: 0,
    shares: 0,
    comments: 0,
    views: 'Pending',
    reach: 'Est. 15K',
  },
];

export const AGENT_CHARACTERS: AgentCharacter[] = [
  {
    id: 'researcher',
    name: 'Hamza',
    title: 'Legal Researcher',
    deskX: 60,
    deskY: 85,
    task: 'Checking the topic',
    activeBubbles: [
      'Verifying Family Courts Act 1964',
      'Checking Lahore HC precedents',
      'Cross-referencing Section 10(4)',
      'Fact-checking procedural timeline',
    ],
    currentBubbleIndex: 0,
    isWorking: true,
    isComplete: false,
    color: '#3FB68B',
  },
  {
    id: 'writer',
    name: 'Tariq',
    title: 'Senior Legal Copywriter',
    deskX: 190,
    deskY: 85,
    task: 'Drafting caption',
    activeBubbles: [
      'Framing dignified legal hook',
      'Writing plain English advice',
      'Structuring procedural steps',
      'Polishing advocate tone',
    ],
    currentBubbleIndex: 0,
    isWorking: false,
    isComplete: false,
    color: '#C8A24A',
  },
  {
    id: 'designer',
    name: 'Bilal',
    title: 'Chambers Graphic Designer',
    deskX: 320,
    deskY: 85,
    task: 'Creating the graphic',
    activeBubbles: [
      'Typesetting Cormorant quote card',
      'Aligning gold borders & seals',
      'Rendering high-contrast slides',
      'Exporting 1080x1350 editorial format',
    ],
    currentBubbleIndex: 0,
    isWorking: false,
    isComplete: false,
    color: '#E0A93B',
  },
  {
    id: 'video_editor',
    name: 'Zain',
    title: 'Motion & Reel Editor',
    deskX: 450,
    deskY: 85,
    task: 'Cutting the reel',
    activeBubbles: [
      'Trimming 9:16 vertical hook',
      'Rendering dynamic kinetic captions',
      'Balancing legal pacing & transitions',
      'Rendering 60s reel master',
    ],
    currentBubbleIndex: 0,
    isWorking: false,
    isComplete: false,
    color: '#9381FF',
  },
  {
    id: 'compliance',
    name: 'Amina',
    title: 'Bar Council Compliance Officer',
    deskX: 580,
    deskY: 85,
    task: 'Checking professional advertising rules',
    activeBubbles: [
      'Reviewing Bar Council Canons of Ethics',
      'Confirming public awareness exemption',
      'Verifying absence of fee solicitation',
      'Stamp of professional compliance verified',
    ],
    currentBubbleIndex: 0,
    isWorking: false,
    isComplete: false,
    color: '#3FB68B',
  },
  {
    id: 'publisher',
    name: 'Faisal',
    title: 'Publishing Specialist',
    deskX: 710,
    deskY: 85,
    task: 'Preparing to publish',
    activeBubbles: [
      'Connecting Meta Graph API endpoint',
      'Encoding platform aspect tags',
      'Generating search keywords',
      'Awaiting advocate final sign-off',
    ],
    currentBubbleIndex: 0,
    isWorking: false,
    isComplete: false,
    color: '#C8A24A',
  },
];

export const CHIEF_OF_STAFF_THOUGHTS = [
  'Researcher Hamza has confirmed the statutory references under Section 10(4).',
  'Writer Tariq is translating the legal procedure into clear, reassuring public advisory language.',
  'Designer Bilal is polishing the typography in your official chambers palette.',
  'Compliance Officer Amina has confirmed this post adheres to Punjab Bar Council publicity canons.',
  'Video Editor Zain has finalized the reel timings. Everything is almost ready for your review, sir.',
];

/**
 * Intelligent topic & intent extractor from spoken/typed command
 */
export function isUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Real-time bidirectional legal command translation
 * English / Roman Urdu -> Formal Urdu script
 * Urdu script -> Formal English legal advisory command
 */
export function translateLegalCommand(text: string): { translation: string; targetLang: 'urdu' | 'english' } {
  if (!text || !text.trim()) return { translation: '', targetLang: 'urdu' };
  const lower = text.toLowerCase().trim();
  const hasUrdu = isUrduScript(text);

  // Platform detection
  const hasInsta = lower.includes('insta') || lower.includes('instagram') || text.includes('انسٹا') || text.includes('انسٹاگرام');
  const hasFb = lower.includes('facebook') || lower.includes('fb') || text.includes('فیس بک') || text.includes('فیسبک');
  const hasBoth = (hasInsta && hasFb) || lower.includes('dono') || lower.includes('both') || lower.includes('donu') || text.includes('دونوں') || text.includes('دونو');

  const platformEn = hasBoth ? 'Instagram and Facebook' : hasInsta ? 'Instagram' : hasFb ? 'Facebook' : 'Instagram and Facebook';
  const platformUr = hasBoth ? 'انسٹاگرام اور فیس بک دونوں' : hasInsta ? 'انسٹاگرام' : hasFb ? 'فیس بک' : 'انسٹاگرام اور فیس بک';

  // Format detection
  const hasReel = lower.includes('reel') || lower.includes('video') || text.includes('ریل') || text.includes('ویڈیو');
  const hasPost = lower.includes('post') || lower.includes('graphic') || lower.includes('photo') || lower.includes('card') || text.includes('پوسٹ') || text.includes('تصویر') || text.includes('بینر');
  const formatEn = (hasReel && hasPost) ? '60s reel and awareness post' : hasPost ? 'awareness post' : '60-second awareness reel';
  const formatUr = (hasReel && hasPost) ? 'ریل اور معلوماتی پوسٹ' : hasPost ? 'معلوماتی پوسٹ' : '60 سیکنڈ آگاہی ریل';

  // Topic detection
  let topicEn = 'Family Courts Act legal guidelines';
  let topicUr = 'فیملی کورٹ کے قانونی ضوابط';

  if (lower.includes('khula') || lower.includes('khulah') || text.includes('خلع')) {
    topicEn = 'Khula decrees & procedural timelines under Family Courts Act 1964';
    topicUr = 'فیملی کورٹس ایکٹ 1964 کے تحت خلع کی ڈگری اور عدالتی طریقہ کار';
  } else if (lower.includes('custody') || lower.includes('bachay') || lower.includes('guardian') || text.includes('کسٹڈی') || text.includes('بچے') || text.includes('بچوں') || text.includes('حضانت') || text.includes('سرپرستی')) {
    topicEn = 'Child custody & interim visitation rights in Guardian Courts';
    topicUr = 'گارڈین کورٹ میں بچوں کی عبوری حضانت اور ملاقات کا شیڈول';
  } else if (lower.includes('tafweez') || lower.includes('clause 18') || lower.includes('talaq') || text.includes('طلاق') || text.includes('تفویض') || text.includes('کلوز 18')) {
    topicEn = 'Talaq-e-Tafweez: Delegated divorce rights under Nikahnama Clause 18';
    topicUr = 'نکاح نامہ کلاز 18 کے تحت طلاقِ تفویض کا غیر مشروط حق';
  } else if (lower.includes('maintenance') || lower.includes('kharja') || lower.includes('kharcha') || text.includes('خرچہ') || text.includes('نان نفقہ') || text.includes('نان ونفقہ')) {
    topicEn = 'Interim maintenance and property attachment decrees';
    topicUr = 'نابالغان اور زوجہ کے نان و نفقہ اور جائیداد کی قرقی کے احکامات';
  } else if (lower.includes('dower') || lower.includes('haq mehr') || lower.includes('mehr') || text.includes('حق مہر') || text.includes('مہر') || text.includes('جہیز')) {
    topicEn = 'Recovery of prompt dower (Haq Mehr) and bridal articles';
    topicUr = 'حق مہر معجل اور سامان جہیز کی ڈگری کا قانونی طریقہ کار';
  } else if (lower.includes('bail') || lower.includes('zamanat') || text.includes('ضمانت') || text.includes('گرفتاری') || text.includes('ایف آئی آر')) {
    topicEn = 'Pre-arrest bail and Section 498 CrPC procedure';
    topicUr = 'ضمانت قبل از گرفتاری اور دفعہ 498 ضابطہ فوجداری کے تقاضے';
  }

  if (hasUrdu) {
    return {
      translation: `Create a ${formatEn} on ${topicEn} for ${platformEn}.`,
      targetLang: 'english',
    };
  } else {
    return {
      translation: `${platformUr} پر ${topicUr} کے متعلق ${formatUr} تیار کریں۔`,
      targetLang: 'urdu',
    };
  }
}

export function parseSpokenCommand(command: string): {
  platform: PlatformChoice;
  format: FormatChoice;
  topic: string;
  avatarReply: string;
} {
  const lower = command.toLowerCase();

  // Platform detection (English, Roman Urdu, and Urdu script)
  let platform: PlatformChoice = 'both';
  const hasInsta = lower.includes('insta') || lower.includes('instagram') || command.includes('انسٹا') || command.includes('انسٹاگرام');
  const hasFb = lower.includes('facebook') || lower.includes('fb') || command.includes('فیس بک') || command.includes('فیسبک');
  const hasBoth = lower.includes('both') || lower.includes('dono') || lower.includes('donu') || command.includes('دونوں') || command.includes('دونو') || (hasInsta && hasFb);

  if (hasBoth) {
    platform = 'both';
  } else if (hasInsta && !hasFb) {
    platform = 'instagram';
  } else if (hasFb && !hasInsta) {
    platform = 'facebook';
  }

  // Format detection (English, Roman Urdu, and Urdu script)
  let format: FormatChoice = 'reel';
  const hasReel = lower.includes('reel') || lower.includes('video') || command.includes('ریل') || command.includes('ویڈیو');
  const hasPost = lower.includes('post') || lower.includes('graphic') || lower.includes('photo') || lower.includes('card') || command.includes('پوسٹ') || command.includes('تصویر') || command.includes('بینر');

  if (hasReel && hasPost) {
    format = 'both';
  } else if (hasReel) {
    format = 'reel';
  } else if (hasPost) {
    format = 'post';
  }

  // Topic detection (English, Roman Urdu, and genuine Urdu script)
  let topic = 'Khula Decrees & Procedure under Family Courts Act 1964';
  if (lower.includes('khula') || lower.includes('khulah') || command.includes('خلع')) {
    topic = 'Khula Decrees & Procedure under Family Courts Act 1964';
  } else if (lower.includes('custody') || lower.includes('bachay') || lower.includes('guardian') || command.includes('کسٹڈی') || command.includes('بچے') || command.includes('بچوں') || command.includes('حضانت') || command.includes('سرپرستی')) {
    topic = 'Child Custody & Visitation Rights in Guardian Courts';
  } else if (lower.includes('tafweez') || lower.includes('clause 18') || lower.includes('talaq') || command.includes('طلاق') || command.includes('تفویض') || command.includes('کلوز 18')) {
    topic = 'Talaq-e-Tafweez: The Delegated Right of Divorce';
  } else if (lower.includes('maintenance') || lower.includes('kharja') || lower.includes('kharcha') || command.includes('خرچہ') || command.includes('نان نفقہ') || command.includes('نان ونفقہ')) {
    topic = 'Interim Maintenance & Recovery of Arrears in Family Court';
  } else if (lower.includes('dower') || lower.includes('haq mehr') || lower.includes('mehr') || command.includes('مہر') || command.includes('حق مہر') || command.includes('جہیز')) {
    topic = 'Recovery of Prompt Dower (Haq Mehr) & Dowry Articles';
  } else if (lower.includes('bail') || lower.includes('zamanat') || command.includes('ضمانت') || command.includes('گرفتاری') || command.includes('ایف آئی آر')) {
    topic = 'Pre-Arrest Bail Jurisprudence & Section 498 CrPC';
  } else if (command.trim().length > 0) {
    // Clean up command for title
    topic = command.replace(/(instagram|facebook|dono|pe|aik|banao|reel|post|aur|karo|انسٹاگرام|فیس بک|دونوں|پر|پہ|ایک|بنائیں|بناؤ|ریل|پوسٹ|اور|کرو|تیار|کے|لیے|بارے|میں)/gi, '').trim();
    if (topic.length < 3) {
      topic = 'Family Law Advisory & Legal Awareness';
    } else {
      topic = topic.charAt(0).toUpperCase() + topic.slice(1);
    }
  }

  // Conversational response from the Chief of Staff
  const formatText = format === 'both' ? 'a post and reel' : `a ${format}`;
  const platformText = platform === 'both' ? 'Instagram and Facebook' : platform === 'instagram' ? 'Instagram' : 'Facebook';
  const avatarReply = `Understood, Rana Sahib. I have drafted ${formatText} on "${topic}" for ${platformText}. Please review and approve.`;

  return {
    platform,
    format,
    topic,
    avatarReply,
  };
}

export function generateMockJob(
  transcript: string,
  platform: PlatformChoice,
  format: FormatChoice,
  topic: string,
  schedule: ScheduleChoice
): SocialJob {
  const lawResult = analyzePakistanLawReference(`${topic} ${transcript}`);
  const hashtags = generateSmartHashtags(topic, 'english');
  const lawSection = lawResult ? `\n\n📌 ${lawResult.textEn}` : '';

  return {
    id: `JOB-${Date.now().toString().slice(-4)}`,
    transcript,
    detectedTopic: topic,
    avatarReply: `I have prepared the publication draft for "${topic}". All Bar Council advertising guidelines have been strictly complied with.`,
    platform,
    format,
    schedule,
    progress: 0,
    activeAgentIndex: 0,
    reelLanguage: 'english',
    voiceoverAudioLabel: 'Original Audio · Rana Shujaa Farooq Adv High Court (English Voiceover)',
    caption: `⚖️ LEGAL AWARENESS: ${topic.toUpperCase()}

A common misconception among families is that obtaining a decree requires years of protracted litigation. 

Under Section 10(4) of the Family Courts Act 1964, when pre-trial reconciliation fails between the parties, the learned Family Judge has a mandatory statutory obligation to pass a decree forthwith.

Key points to remember:
1. Reconciliation proceedings cannot be prolonged indefinitely.
2. The decree is conclusive on the same day if reconciliation fails.
3. Claims for dower, interim maintenance, and child visitation proceed independently without impeding the decree.${lawSection}

Rana Shujaa Farooq Adv High Court
Advocates and Legal Consult
High Court Bar Association, Lahore
Ensuring Trust | Privacy | Completion
📍 Chambers: 4-Turner Road, Near High Court, Lahore

${hashtags.join(' ')}`,
    hashtags,
    statuteReference: lawResult ? `${lawResult.statuteName} (${lawResult.sectionNumber})` : 'Family Courts Act 1964, Section 10(4)',
    pakistanLawReference: lawResult ? lawResult.textEn : null,
    previewGraphic: {
      title: topic,
      subtitle: 'Statutory Procedure & Rights Under Law',
      points: [
        'Mandatory decree on reconciliation failure',
        'Independent preservation of maintenance claims',
        'Certified compliance with Punjab Family Rules',
      ],
      courtCitation: lawResult?.courtCitation || 'PLD 2021 SC 429 · Lahore High Court',
      barRegPassed: true,
    },
  };
}
