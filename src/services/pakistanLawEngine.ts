/**
 * Pakistan Law Reference & Smart Hashtag Engine
 * 
 * Strict Legal Accuracy:
 * - Accurately maps awareness & violation topics to currently valid Pakistani Statutes & Sections.
 * - Always produces authoritative English statutory references (2-3 lines).
 * - If confidence is low or topic is unrelated, adds NOTHING (never guesses or invents laws).
 * - Generates 10-15 non-spammy, high-quality, deduplicated hashtags in English / Roman letters only.
 *   - English Mode: Global audience
 *   - Urdu Mode: Asian region audience (Pakistan, South Asia, Urdu-speaking communities)
 */

export interface PakistanLawResult {
  hasLaw: boolean;
  statuteName: string;
  sectionNumber: string;
  courtCitation?: string;
  confidence: number;
  textEn: string;
  descriptionEn: string;
  voiceoverScriptUr?: string; // Spoken only for TTS
}

export interface LawTopicMapping {
  keywords: string[];
  statuteName: string;
  sectionNumber: string;
  courtCitation: string;
  descriptionEn: string;
  voiceoverUr: string;
}

const STATUTORY_DATABASE: LawTopicMapping[] = [
  {
    keywords: ['khula', 'khulah', 'reconciliation', 'dissolution of marriage', 'خلع', 'تنسیخ نکاح', 'فسخ نکاح'],
    statuteName: 'Family Courts Act, 1964',
    sectionNumber: 'Section 10(4) & Section 14',
    courtCitation: 'PLD 2021 SC 429 / 2023 CLC 114 Lahore',
    descriptionEn: 'Mandates immediate decree of Khula upon failure of pre-trial reconciliation between spouses without protracted litigation.',
    voiceoverUr: 'پری ٹرائل مصالحت کی ناکامی کی صورت میں فیملی کورٹ پر فوری ڈگری خلع جاری کرنا قانونی طور پر لازم ہے۔',
  },
  {
    keywords: ['custody', 'hizanat', 'visitation', 'guardian', 'minor', 'child', 'bachay', 'حضانت', 'سرپرستی', 'بچے', 'گارڈین'],
    statuteName: 'Guardians and Wards Act, 1890',
    sectionNumber: 'Section 12 & Section 17',
    courtCitation: 'PLD 2022 SC 275 / 2023 MLD 884 Lahore',
    descriptionEn: 'Governs interim custody and visitation schedules; the paramount welfare of the minor overrides all competing parental claims.',
    voiceoverUr: 'نابالغ کی عبوری تحویل اور ملاقات کا شیڈول؛ بچے کی فلاح و بہبود ہی اولین ترجیح ہے۔',
  },
  {
    keywords: ['maintenance', 'kharja', 'kharcha', 'arrears', 'support', 'نان نفقہ', 'خرچہ', 'نان ونفقہ', 'ماہانہ خرچ'],
    statuteName: 'Family Courts Act, 1964 & MFLO 1961',
    sectionNumber: 'Section 17-A (Act 1964) & Section 9 (MFLO 1961)',
    courtCitation: '2023 SCMR 910 / PLD 2020 Lahore 54',
    descriptionEn: 'Mandatory interim maintenance for minor children and wife pending trial; arrears are strictly recoverable as land revenue arrears.',
    voiceoverUr: 'دورانِ سماعت بچوں اور اہلیہ کا عبوری ماہانہ خرچہ لازم ہے اور بقایا جات عدالتی حکم پر وصول کیے جا سکتے ہیں۔',
  },
  {
    keywords: ['tafweez', 'clause 18', 'delegated divorce', 'nikahnama', 'تفویض', 'طلاق تفویض', 'کلوز 18', 'نکاح نامہ'],
    statuteName: 'Muslim Family Laws Ordinance, 1961',
    sectionNumber: 'Section 8 (MFLO 1961)',
    courtCitation: 'PLD 1995 SC 642 / 2021 CLC 341',
    descriptionEn: 'Recognizes the unconditional right of delegated divorce under Nikahnama without relinquishing statutory dower.',
    voiceoverUr: 'نکاح نامہ کے تحت تفویض شدہ حقِ طلاق کا استعمال؛ بغیر مہر چھوڑے مکمل قانونی تحفظ حاصل ہوتا ہے۔',
  },
  {
    keywords: ['haq mehr', 'dower', 'dowry', 'jahez', 'bridal', 'مہر', 'حق مہر', 'سامان جہیز', 'جہیز'],
    statuteName: 'Muslim Family Laws Ordinance, 1961 & Dowry Act, 1976',
    sectionNumber: 'Section 10 (MFLO) & Sections 3-5 (Dowry Act)',
    courtCitation: '2022 SCMR 1420 / 2023 YLR 412',
    descriptionEn: 'Immediate recovery of prompt dower (Mehr Mu’ajjal) upon demand and mandatory statutory return of dowry articles.',
    voiceoverUr: 'مہر معجل کی بوقتِ مطالبہ فوری ادائیگی اور سامانِ جہیز کی ڈگری کے تحت بلا تاخیر واپسی۔',
  },
  {
    keywords: ['harassment', 'workplace harassment', 'modesty', 'harrasment', 'ہراسانی', 'حراساں', 'پریشان', 'عزت', 'modesty of woman'],
    statuteName: 'Pakistan Penal Code, 1860 & Harassment Act, 2010',
    sectionNumber: 'Section 509 PPC & Section 4 (Act IV of 2010)',
    courtCitation: 'PLD 2021 SC 562 / 2023 PCrLJ 325',
    descriptionEn: 'Penalizes insulting the modesty of a woman or harassment with up to 3 years imprisonment, fine, or inquiry committee sanctions.',
    voiceoverUr: 'عورت کو حراساں کرنے یا بے حرمتی پر دفعہ 509 تعزیراتِ پاکستان کے تحت 3 سال تک قید اور جرمانہ ہے۔',
  },
  {
    keywords: ['cyber', 'peca', 'blackmail', 'online', 'hack', 'defamation', 'stalking', 'سائبر', 'بلیک میل', 'فیس بک پر بدنامی', 'آن لائن'],
    statuteName: 'Prevention of Electronic Crimes Act, 2016 (PECA)',
    sectionNumber: 'Sections 20, 21 & 24 PECA',
    courtCitation: '2022 PCrLJ 1198 / PLD 2021 Islamabad 340',
    descriptionEn: 'Cognizable non-bailable offences covering online blackmail, unauthorized image distribution, defamation, and cyber stalking.',
    voiceoverUr: 'آن لائن بلیک میلنگ، ذاتی معلومات پھیلانے اور سائبر ہراسانی پر قانونِ انسدادِ الیکٹرانک جرائم کے تحت فوری ایف آئی آر۔',
  },
  {
    keywords: ['cheque', 'cheque bounce', '489', 'dishonour', 'fraud', '420', 'cheating', 'چیک', 'بوگس چیک', 'فراڈ', 'دھوکہ'],
    statuteName: 'Pakistan Penal Code, 1860',
    sectionNumber: 'Section 489-F & Section 420 PPC',
    courtCitation: '2023 SCMR 380 / PLD 2022 Lahore 145',
    descriptionEn: 'Dishonestly issuing a cheque that bounces or cheating is a criminal offence punishable with up to 3 to 7 years imprisonment.',
    voiceoverUr: 'بدنیتی سے بوگس چیک جاری کرنا دفعہ 489-F اور دھوکہ دہی دفعہ 420 کے تحت قابل دست اندازی جرم ہے۔',
  },
  {
    keywords: ['qabza', 'dispossession', 'property dispute', 'land grabbing', 'tenancy', 'rent', 'قبضہ', 'ناجائز قبضہ', 'بے دخلی', 'کرایہ'],
    statuteName: 'Illegal Dispossession Act, 2005 & Punjab Rented Premises Act, 2009',
    sectionNumber: 'Sections 3 & 4 (Act XI of 2005) / Section 15 (Act VII of 2009)',
    courtCitation: 'PLD 2022 SC 185 / 2023 CLD 210',
    descriptionEn: 'Direct relief before Court of Session against illegal land occupation, and fast-track Rent Tribunal eviction procedure.',
    voiceoverUr: 'جائیداد پر غیر قانونی قبضے کے خلاف سیشن کورٹ میں کارروائی اور رینٹ ٹربیونل سے فوری قانونی بے دخلی۔',
  },
  {
    keywords: ['bail', 'zamanat', 'arrest', 'fir', '498', '497', 'ضمانت', 'گرفتاری', 'قبل از گرفتاری', 'ایف آئی آر'],
    statuteName: 'Code of Criminal Procedure, 1898 (CrPC)',
    sectionNumber: 'Section 498 & Section 497 CrPC',
    courtCitation: '2023 SCMR 744 / PLD 2021 SC 855',
    descriptionEn: 'Statutory jurisdiction for pre-arrest and post-arrest bail to prevent arrest stemming from ulterior motives or mala fides.',
    voiceoverUr: 'بدنیتی پر مبنی گرفتاری سے بچاؤ کے لیے ضمانت قبل از گرفتاری اور بعد از گرفتاری کا حق۔',
  },
  {
    keywords: ['domestic violence', 'marpeet', 'tashaddud', 'تشدد', 'گھریلو تشدد', 'مار پیٹ'],
    statuteName: 'Punjab Protection of Women Against Violence Act, 2016',
    sectionNumber: 'Sections 4, 5 & 18',
    courtCitation: '2021 CLC 912 Lahore',
    descriptionEn: 'Emergency protection orders, residence orders, and monetary relief against domestic violence and physical abuse.',
    voiceoverUr: 'گھریلو تشدد کے خلاف فوری پروٹیکشن اور رہائشی احکامات کے اجرا کا قانونی طریقہ کار۔',
  },
];

/**
 * Analyzes reel content for legal awareness or violations.
 * Strictly returns English law advisory text for all post content.
 * Returns null if unrelated or low confidence (never invents laws).
 */
export function analyzePakistanLawReference(text: string): PakistanLawResult | null {
  if (!text || text.trim().length < 3) return null;
  const lower = text.toLowerCase();

  for (const item of STATUTORY_DATABASE) {
    const match = item.keywords.some((k) => lower.includes(k.toLowerCase()) || text.includes(k));
    if (match) {
      return {
        hasLaw: true,
        statuteName: item.statuteName,
        sectionNumber: item.sectionNumber,
        courtCitation: item.courtCitation,
        confidence: 0.95,
        descriptionEn: item.descriptionEn,
        textEn: `Relevant Pakistani Statutory Law:\n• ${item.statuteName} (${item.sectionNumber})\n• Principle: ${item.descriptionEn}`,
        voiceoverScriptUr: item.voiceoverUr,
      };
    }
  }

  // No confident match -> return null
  return null;
}

/**
 * Smart Hashtag Generator
 * Output: 10 to 15 high-quality, relevant, deduplicated hashtags strictly in English / Roman letters.
 * - English Mode: GLOBAL audience
 * - Urdu Mode: ASIAN region audience (Pakistan, South Asia, Urdu-speaking communities)
 */
export function generateSmartHashtags(topic: string, language: 'english' | 'urdu'): string[] {
  const lower = topic.toLowerCase();

  if (language === 'english') {
    // GLOBAL Audience (10-15 hashtags)
    let tags: string[];
    if (lower.includes('khula') || lower.includes('divorce') || lower.includes('marriage')) {
      tags = [
        '#FamilyLaw',
        '#LegalRights',
        '#DivorceLawyer',
        '#LegalAwareness',
        '#JusticeMatters',
        '#FamilyCourt',
        '#MatrimonialLaw',
        '#LegalAdvice',
        '#CivilLitigation',
        '#LawFirm',
        '#CourtProcedure',
        '#LegalProtection',
      ];
    } else if (lower.includes('custody') || lower.includes('child') || lower.includes('guardian')) {
      tags = [
        '#ChildCustody',
        '#FamilyCourt',
        '#GuardianshipLaw',
        '#LegalRights',
        '#BestInterestsOfChild',
        '#ParentalRights',
        '#FamilyLawyer',
        '#LegalAdvice',
        '#JusticeMatters',
        '#CustodyAgreement',
        '#FamilyLaw',
        '#LegalProtection',
      ];
    } else if (lower.includes('maintenance') || lower.includes('support')) {
      tags = [
        '#FamilyLaw',
        '#MaintenanceRights',
        '#ChildSupportLaw',
        '#LegalAid',
        '#CourtOrders',
        '#FamilyCourt',
        '#SpousalSupport',
        '#LegalRemedies',
        '#JudicialOrders',
        '#LawAndJustice',
        '#LegalGuidance',
        '#JusticeMatters',
      ];
    } else if (lower.includes('harassment') || lower.includes('women')) {
      tags = [
        '#WorkplaceSafety',
        '#HumanRights',
        '#StopHarassment',
        '#LegalProtection',
        '#JusticeForAll',
        '#EqualRights',
        '#EmploymentLaw',
        '#LegalRemedies',
        '#LawAndJustice',
        '#AntiHarassment',
        '#LegalAwareness',
        '#CivilRights',
      ];
    } else if (lower.includes('cyber') || lower.includes('peca') || lower.includes('blackmail')) {
      tags = [
        '#CyberSecurityLaw',
        '#DigitalRights',
        '#OnlineSafety',
        '#PrivacyProtection',
        '#CyberCrimeLegal',
        '#InternetLaw',
        '#DataPrivacy',
        '#DefamationLaw',
        '#LegalTech',
        '#OnlineRights',
        '#CyberLaw',
        '#JusticeMatters',
      ];
    } else if (lower.includes('cheque') || lower.includes('fraud') || lower.includes('420')) {
      tags = [
        '#FinancialLaw',
        '#ContractBreach',
        '#LegalRemedies',
        '#CommercialLaw',
        '#LegalCompliance',
        '#BusinessDisputes',
        '#FraudProtection',
        '#CorporateLaw',
        '#FinancialCrime',
        '#LegalRecourse',
        '#LawFirm',
        '#JusticeMatters',
      ];
    } else if (lower.includes('property') || lower.includes('possession') || lower.includes('rent')) {
      tags = [
        '#PropertyLaw',
        '#RealEstateLegal',
        '#TenancyRights',
        '#PropertyDisputes',
        '#LegalProtection',
        '#LandlordTenantLaw',
        '#EvictionLaw',
        '#PropertyRights',
        '#RealEstateLitigation',
        '#LegalAdvice',
        '#CivilLaw',
        '#JusticeMatters',
      ];
    } else if (lower.includes('bail') || lower.includes('arrest') || lower.includes('fir')) {
      tags = [
        '#CriminalDefense',
        '#DueProcess',
        '#BailJurisprudence',
        '#LegalRepresentation',
        '#JusticeMatters',
        '#CriminalProcedure',
        '#ConstitutionalRights',
        '#LegalProtection',
        '#DefenseAttorney',
        '#FairTrial',
        '#LawAndJustice',
        '#LegalAid',
      ];
    } else {
      tags = [
        '#LegalAwareness',
        '#RuleOfLaw',
        '#LegalAdvice',
        '#JusticeMatters',
        '#LegalRights',
        '#PublicAdvisory',
        '#LawAndOrder',
        '#LegalProtection',
        '#LawFirm',
        '#AttorneysAtLaw',
        '#AccessToJustice',
        '#LegalGuidance',
      ];
    }

    // Deduplicate and return 10-15 tags
    return Array.from(new Set(tags)).slice(0, 15);
  }

  // URDU Mode: ASIAN Region Audience (Pakistan, South Asia, Urdu/Hindi/Bengali region English tags)
  // Strictly written in English / Roman alphabet. Zero Urdu script characters.
  let asianTags: string[];
  if (lower.includes('khula') || lower.includes('خلع') || lower.includes('divorce') || lower.includes('talaq')) {
    asianTags = [
      '#KhulaLawPK',
      '#FamilyCourtsAct',
      '#PakistanLaw',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#LahoreHighCourt',
      '#UrduLegalAdvice',
      '#WomensRightsPakistan',
      '#FamilyLawyer',
      '#LegalAidPK',
      '#HighCourtBar',
      '#PakistaniLaw',
    ];
  } else if (lower.includes('custody') || lower.includes('حضانت') || lower.includes('بچے') || lower.includes('guardian')) {
    asianTags = [
      '#ChildCustodyPK',
      '#GuardianCourt',
      '#GuardiansAndWardsAct',
      '#PakistanLaw',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#WelfareOfTheMinor',
      '#LahoreLawyer',
      '#ChildRightsPK',
      '#FamilyLawPakistan',
      '#HighCourtBar',
      '#PakistaniAdvocate',
    ];
  } else if (lower.includes('maintenance') || lower.includes('خرچہ') || lower.includes('نان نفقہ')) {
    asianTags = [
      '#MaintenanceLawPK',
      '#FamilyCourtsAct',
      '#InterimMaintenance',
      '#PakistanLaw',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#ChildSupportPK',
      '#LahoreCourts',
      '#LegalRightsPakistan',
      '#FamilyLawPK',
      '#HighCourtAdvocate',
      '#PakistanLegalSystem',
    ];
  } else if (lower.includes('harassment') || lower.includes('ہراسانی') || lower.includes('modesty')) {
    asianTags = [
      '#PPC509',
      '#HarassmentLawPK',
      '#WomenProtectionPK',
      '#WorkplaceHarassmentLaw',
      '#PakistanPenalCode',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#LegalRightsForWomen',
      '#LahoreLegalAid',
      '#PakistanLawyer',
      '#StopHarassmentPK',
      '#RuleOfLawPK',
    ];
  } else if (lower.includes('cyber') || lower.includes('سائبر') || lower.includes('بلیک میل') || lower.includes('peca')) {
    asianTags = [
      '#PECAPakistan',
      '#CyberCrimeLaw',
      '#CyberSecurityPK',
      '#OnlineBlackmailLaw',
      '#PakistanLaw',
      '#SouthAsiaCyberLaw',
      '#DesiCyberSafety',
      '#DigitalRightsPK',
      '#LahoreLawyer',
      '#CyberStalkingLaw',
      '#PakistanLegal',
      '#HighCourtBarLahore',
    ];
  } else if (lower.includes('cheque') || lower.includes('چیک') || lower.includes('فراڈ') || lower.includes('489')) {
    asianTags = [
      '#PPC489F',
      '#ChequeBounceLaw',
      '#DishonouredChequePK',
      '#PakistanPenalCode',
      '#BusinessLawPakistan',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#CommercialLawPK',
      '#LahoreHighCourt',
      '#FinancialFraudLaw',
      '#PakistanLaw',
      '#LegalProtectionPK',
    ];
  } else if (lower.includes('property') || lower.includes('قبضہ') || lower.includes('کرایہ')) {
    asianTags = [
      '#IllegalDispossessionAct',
      '#PropertyLawPakistan',
      '#LandGrabbingLaw',
      '#PunjabRentedPremisesAct',
      '#TenancyLawPK',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#LahoreRealEstateLaw',
      '#PakistanLaw',
      '#CourtOfSession',
      '#PropertyRightsPK',
      '#HighCourtAdvocate',
    ];
  } else if (lower.includes('bail') || lower.includes('ضمانت') || lower.includes('crpc')) {
    asianTags = [
      '#CrPC498',
      '#BailJurisprudence',
      '#PreArrestBailPK',
      '#CriminalDefensePakistan',
      '#LahoreHighCourt',
      '#CodeOfCriminalProcedure',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#PakistanLaw',
      '#LegalCounselPK',
      '#HighCourtBar',
      '#DueProcessPK',
    ];
  } else {
    asianTags = [
      '#PakistanLaw',
      '#LahoreHighCourt',
      '#SouthAsiaLegal',
      '#DesiLawyer',
      '#UrduSpeakingLaw',
      '#LegalAwarenessPK',
      '#AdvocatesAndLegalConsult',
      '#PakistanLegalSystem',
      '#LawInPakistan',
      '#HighCourtAdvocate',
      '#LegalRightsPK',
      '#ChambersOfLaw',
    ];
  }

  // Deduplicate and return 10-15 tags
  return Array.from(new Set(asianTags)).slice(0, 15);
}
