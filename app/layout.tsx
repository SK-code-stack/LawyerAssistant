import type { Metadata } from "next";
import { Cormorant_Garamond, EB_Garamond, Noto_Nastaliq_Urdu } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cormorant",
  display: "swap",
});

const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-eb-garamond",
  display: "swap",
});

const notoUrdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-noto-urdu",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ADVOCATE RANA SHUJHA — Midnight Chambers Command Desk",
  description: "Private Chambers Console for Advocate Rana Shujha, Family Law, Lahore.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${cormorant.variable} ${ebGaramond.variable} ${notoUrdu.variable}`}>
      <body className="font-body text-[#F1EBDD] bg-[#070B14] antialiased selection:bg-[#C9A24B]/30 selection:text-[#F1EBDD]">
        {children}
      </body>
    </html>
  );
}
