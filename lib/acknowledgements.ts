export const ACKNOWLEDGEMENTS = {
  urdu: [
    "جی شجاع صاحب، آپ کے ٹاسک پر کام شروع کر دیا ہے۔",
    "شجاع صاحب، آپ کا حکم مل گیا ہے، کام جاری ہے۔",
    "حکم کی تعمیل ہو رہی ہے شجاع صاحب، چند لمحے انتظار فرمائیں۔",
    "جی بالکل، آپ کی ہدایت پر عملدرآمد ہو رہا ہے۔",
    "شجاع صاحب، آپ کا ٹاسک پروسیس ہو رہا ہے۔",
    "جی جناب، ضروری کارروائی عمل میں لائی جا رہی ہے۔",
  ],
  roman: [
    "Ji Shujha sahab, aap ke task par kaam ho raha hai.",
    "Shujha sahab, aap ka hukm mil gaya hai, karwai jari hai.",
    "Ji bilkul, aap ke task par kaam shuru kar diya hai.",
    "Hukm par amal ho raha hai Shujha sahab, baraye meherbani intezar karein.",
    "Aap ka instruction process ho raha hai Shujha sahab.",
    "Ji janab, tayyari jari hai, abhi pesh karta hoon.",
  ],
  english: [
    "Yes, Advocate Shujha, your instruction is being processed now.",
    "Right away, Shujha sahab. Commencing work on your task.",
    "Understood, Advocate. Processing your directive at once.",
    "Working on your instruction immediately, Shujha sahab.",
    "Your directive has been received; execution is underway.",
    "Certainly, Shujha sahab. Compiling the requested response now.",
  ],
};

export const COMPLETION_ANNOUNCEMENTS = {
  urdu: [
    "شجاع صاحب، آپ کا کام مکمل ہو گیا ہے۔ ڈرافٹ تیار ہے، آپ ملاحظہ فرما لیں۔",
    "جی شجاع صاحب، ڈرافٹ تیار کر دیا گیا ہے۔ دائیں پینل پر چیک کر لیں۔",
    "شجاع صاحب، سوشل میڈیا ڈرافٹ بار کونسل کے قواعد کے مطابق تیار ہے۔",
  ],
  roman: [
    "Shujha sahab, aap ka kaam ho gaya hai. Draft tayyar hai, aap dekh lein.",
    "Ji Shujha sahab, draft tayyar hai. Right panel par review kar lein.",
    "Shujha sahab, content aur design dono tayyar hain, manzoori darkaar hai.",
  ],
  english: [
    "Advocate Shujha, your task is complete. The draft is ready for your review.",
    "Shujha sahab, the preview has been generated according to Bar Council standards.",
    "The creative and legal draft is prepared on your desk, Shujha sahab.",
  ],
};

export function getRandomAcknowledgement(lang: "urdu" | "roman" | "english"): string {
  const list = ACKNOWLEDGEMENTS[lang] || ACKNOWLEDGEMENTS.roman;
  return list[Math.floor(Math.random() * list.length)];
}

export function getRandomCompletion(lang: "urdu" | "roman" | "english"): string {
  const list = COMPLETION_ANNOUNCEMENTS[lang] || COMPLETION_ANNOUNCEMENTS.roman;
  return list[Math.floor(Math.random() * list.length)];
}

export function detectLanguage(text: string): "urdu" | "roman" | "english" {
  if (/[\u0600-\u06FF]/.test(text)) return "urdu";
  if (/karo|karein|banao|bhejo|sunao|sahib|shujha|court|post|faislah|faisla|kesa|kya|hai|haan|ji|aur/i.test(text)) {
    return "roman";
  }
  return "english";
}
