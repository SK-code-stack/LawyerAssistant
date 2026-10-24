import { SocialJob } from '../types';
import { analyzePakistanLawReference, generateSmartHashtags } from './pakistanLawEngine';

/**
 * Builds the fully synthesized Reel and Caption in either Urdu or English.
 * Incorporates:
 * 1. Language-specific voiceover & script
 * 2. On-screen graphic typography & citations
 * 3. Relevant Pakistani statutory law references (if found with confidence)
 * 4. 5 smart audience-targeted hashtags (Global if English, Asian if Urdu)
 * 5. Chambers official branding: "Rana Shujaa Farooq Adv High Court", "Advocates and Legal Consult", "Trust | Privacy | Completion"
 */
export function finalizeReelForLanguage(
  job: SocialJob,
  language: 'urdu' | 'english'
): SocialJob {
  const textToScan = `${job.detectedTopic} ${job.transcript}`;
  const lawResult = analyzePakistanLawReference(textToScan);
  const hashtags = generateSmartHashtags(job.detectedTopic, language);

  if (language === 'urdu') {
    // URDU SYNTHESIS
    const urduTitle = job.previewGraphic.title.includes('خلع') || job.detectedTopic.toLowerCase().includes('khula')
      ? 'فیملی کورٹس ایکٹ 1964ء کے تحت خلع کی ڈگری'
      : job.previewGraphic.title.includes('حضانت') || job.detectedTopic.toLowerCase().includes('custody')
      ? 'گارڈین کورٹ میں بچوں کی حضانت اور ملاقات کا شیڈول'
      : job.previewGraphic.title.includes('خرچہ') || job.detectedTopic.toLowerCase().includes('maintenance')
      ? 'نان و نفقہ اور خرچہ نابالغان کے عدالتی احکامات'
      : job.previewGraphic.title.includes('ہراسانی') || job.detectedTopic.toLowerCase().includes('harassment')
      ? 'انسدادِ ہراسانی اور دفعہ 509 تعزیراتِ پاکستان'
      : job.previewGraphic.title.includes('سائبر') || job.detectedTopic.toLowerCase().includes('cyber')
      ? 'پیکار ایکٹ کے تحت سائبر کرائم اور آن لائن تحفظ'
      : `قانونی آگاہی: ${job.detectedTopic}`;

    const urduScript = `السلام علیکم، میں ایڈووکیٹ رانا شجاع فاروق، ہائی کورٹ۔ عوام الناس میں اکثر یہ تاثر پایا جاتا ہے کہ قانونی کارروائی برسوں کے طویل چکروں پر محیط ہوتی ہے۔ تاہم قانون شہریوں کو فوری اور شفاف قانونی تحفظ فراہم کرتا ہے۔ ${
      lawResult ? lawResult.textUr.replace(/\n/g, ' ') : ''
    } کسی بھی تنازع کی صورت میں مستند قانونی راہنمائی حاصل کریں۔`;

    // 2-3 lines of Pakistani Law Reference if found
    const lawSectionUr = lawResult
      ? `\n\n📌 ${lawResult.textUr}`
      : '';

    const caption = `⚖️ قانونی آگاہی: ${urduTitle}

معاشرے میں اکثر یہ غلط فہمی پائی جاتی ہے کہ اپنے حقوق حاصل کرنے کے لیے برسوں عدالتوں میں انتظار کرنا پڑتا ہے۔ جبکہ قانون میں فوری اور جامع ضوابط موجود ہیں۔

اہم قانونی رہنما اصول:
1. قانونی ضوابط پر بروقت عملدرآمد سے فوری ریلیف ممکن ہے۔
2. بچوں کی کفالت، حضانت اور حقوقِ نسواں کا تحفظ قانون کی اولین ترجیح ہے۔
3. عدالتِ عالیہ کی نظائر کی روشنی میں شفاف قانونی چارہ جوئی۔${lawSectionUr}

رانا شجاع فاروق ایڈووکیٹ ہائی کورٹ
ایڈووکیٹس اینڈ لیگل کنسلٹ
ہائی کورٹ بار ایسوسی ایشن، لاہور
اعتماد | رازداری | تکمیل (Trust | Privacy | Completion)
📍 چیمبرز: 4-ٹرنر روڈ، نزد ہائی کورٹ، لاہور

${hashtags.join(' ')}`;

    return {
      ...job,
      reelLanguage: 'urdu',
      scriptText: urduScript,
      voiceoverAudioLabel: 'اصلی آڈیو · رانا شجاع فاروق ایڈووکیٹ ہائی کورٹ (اردو وائس اوور)',
      caption,
      hashtags,
      statuteReference: lawResult ? `${lawResult.statuteName} (${lawResult.sectionNumber})` : job.statuteReference,
      pakistanLawReference: lawResult ? lawResult.textUr : null,
      previewGraphic: {
        ...job.previewGraphic,
        title: urduTitle,
        subtitle: 'قانونی ضوابط اور آئینی تحفظ',
        points: [
          'عدالتی احکامات کی فوری تعمیل کا ضابطہ',
          'شہری و خاندانی حقوق کا مکمل قانونی تحفظ',
          'پنجاب بار کونسل کے ضابطہ اخلاق کے مطابق آگاہی',
        ],
        courtCitation: lawResult?.courtCitation || 'لاہور ہائی کورٹ بار ایسوسی ایشن',
      },
    };
  }

  // ENGLISH SYNTHESIS
  const englishTitle = job.detectedTopic;
  const englishScript = `Greetings, I am Rana Shujaa Farooq, Advocate High Court. A widespread misconception among families is that securing legal relief requires years of protracted litigation. The law provides defined statutory remedies. ${
    lawResult ? lawResult.textEn.replace(/\n/g, ' ') : ''
  } Always seek certified statutory counsel to safeguard your legal rights.`;

  const lawSectionEn = lawResult
    ? `\n\n📌 ${lawResult.textEn}`
    : '';

  const caption = `⚖️ LEGAL AWARENESS: ${englishTitle.toUpperCase()}

A common misconception among citizens is that securing legal relief requires years of protracted litigation. The law provides clear, definitive statutory remedies.

Key statutory principles:
1. Defined procedural timelines ensure prompt judicial relief.
2. Independent preservation of maintenance, custody, and property rights.
3. Certified compliance with High Court precedents and procedural rules.${lawSectionEn}

Rana Shujaa Farooq Adv High Court
Advocates and Legal Consult
High Court Bar Association, Lahore
Ensuring Trust | Privacy | Completion
📍 Chambers: 4-Turner Road, Near High Court, Lahore

${hashtags.join(' ')}`;

  return {
    ...job,
    reelLanguage: 'english',
    scriptText: englishScript,
    voiceoverAudioLabel: 'Original Audio · Rana Shujaa Farooq Adv High Court (English Voiceover)',
    caption,
    hashtags,
    statuteReference: lawResult ? `${lawResult.statuteName} (${lawResult.sectionNumber})` : job.statuteReference,
    pakistanLawReference: lawResult ? lawResult.textEn : null,
    previewGraphic: {
      ...job.previewGraphic,
      title: englishTitle,
      subtitle: 'Statutory Procedure & Rights Under Law',
      points: [
        'Mandatory statutory compliance under judicial rules',
        'Independent preservation of legal claims',
        'Certified compliance with Punjab Bar Council ethics',
      ],
      courtCitation: lawResult?.courtCitation || 'PLD 2021 SC 429 · Lahore High Court',
    },
  };
}
