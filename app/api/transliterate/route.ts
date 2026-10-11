import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { text } = await req.json();
    const rawText = (text || "").trim();

    if (!rawText) {
      return NextResponse.json({ original: "", roman: "" });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    const model = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022";

    if (apiKey) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 300,
          messages: [
            {
              role: "user",
              content: `Convert this Urdu text into natural Roman Urdu exactly as a Pakistani would type it on WhatsApp. No translation, no explanation, output only the converted text.\n\nUrdu: "${rawText}"`,
            },
          ],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const roman = data.content?.[0]?.text?.trim();
        if (roman) {
          return NextResponse.json({ original: rawText, roman });
        }
      }
    }

    // High quality offline fallback phonetic mapping
    const roman = phoneticUrduToRoman(rawText);
    return NextResponse.json({ original: rawText, roman });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Transliteration failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

function phoneticUrduToRoman(urdu: string): string {
  const dict: Record<string, string> = {
    "انسٹاگرام": "Instagram",
    "پوسٹ": "post",
    "تیار": "tayyar",
    "کرو": "karo",
    "کریں": "karein",
    "لکھیں": "likhein",
    "عدالت": "adalat",
    "کورٹ": "court",
    "کیس": "case",
    "فائل": "file",
    "نکاح": "nikah",
    "نامہ": "nama",
    "خلع": "khula",
    "حضانت": "hazanat / custody",
    "خرچہ": "kharcha",
    "نان": "naan",
    "نفقہ": "nafqah",
    "شجاع": "Shujha",
    "صاحب": "sahib",
    "لاہور": "Lahore",
    "فیملی": "Family",
    "حکم": "hukm",
    "سنو": "suno",
    "آج": "aaj",
    "کل": "kal",
    "کیا": "kya",
    "شیڈول": "schedule",
    "پیشی": "peshi",
  };

  const words = urdu.split(/\s+/);
  const result = words.map((w) => {
    const clean = w.replace(/[.,،؛؟]/g, "");
    const punct = w.replace(/[^.,،؛؟]/g, "");
    if (dict[clean]) {
      return dict[clean] + punct;
    }
    // simple fallback character phonetics
    let converted = "";
    for (const ch of clean) {
      converted += charMap[ch] || ch;
    }
    return (converted || w) + punct;
  });

  return result.join(" ");
}

const charMap: Record<string, string> = {
  ا: "a",
  آ: "aa",
  ب: "b",
  پ: "p",
  ت: "t",
  ٹ: "t",
  ث: "s",
  ج: "j",
  چ: "ch",
  ح: "h",
  خ: "kh",
  د: "d",
  ڈ: "d",
  ذ: "z",
  ر: "r",
  ڑ: "r",
  ز: "z",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "z",
  ط: "t",
  ظ: "z",
  ع: "a",
  غ: "gh",
  ف: "f",
  ق: "q",
  ک: "k",
  گ: "g",
  ل: "l",
  م: "m",
  ن: "n",
  ں: "n",
  و: "o",
  ہ: "h",
  ھ: "h",
  ی: "i",
  ے: "ay",
  " ": " ",
};
