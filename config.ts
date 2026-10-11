/**
 * Midnight Chambers Configuration
 * Advocate Rana Shujha — Family Law Practice, Lahore
 */

export interface ChambersConfig {
  lawyer: {
    name: string;
    designation: string;
    practiceArea: string;
    city: string;
    courtEnrolment: string;
    chambersLabel: string;
  };
  schedule: Array<{
    time: string;
    court: string;
    cause: string;
    stage: string;
  }>;
  matters: Array<{
    category: string;
    urduCategory: string;
    activeCount: number;
    description: string;
  }>;
  professionalConduct: {
    title: string;
    urduTitle: string;
    body: string;
  };
  languageDefaults: {
    recognitionLang: "ur-PK" | "en-IN" | "auto";
    speechSynthesisEnabled: boolean;
  };
  palette: {
    bgDark: string;
    bgSurface: string;
    brassGold: string;
    brassGlow: string;
    slateLine: string;
    ivoryText: string;
    oxblood: string;
  };
}

export const CHAMBERS_CONFIG: ChambersConfig = {
  lawyer: {
    name: "Advocate Rana Shujha",
    designation: "Advocate High Court",
    practiceArea: "Family Law & Matrimonial Jurisprudence",
    city: "Lahore",
    courtEnrolment: "LHC Bar No. 28941 · Judicial Complex, Lahore",
    chambersLabel: "Private Chambers Command Room",
  },
  schedule: [
    {
      time: "09:30 AM",
      court: "Family Court VIII, Lahore",
      cause: "Suit for Dissolution of Marriage & Dowry Articles",
      stage: "Arguments on Interim Maintenance",
    },
    {
      time: "11:15 AM",
      court: "Court of Senior Guardian Judge",
      cause: "Custody & Visitation Schedule Petition",
      stage: "Recording of Guardian Evidence",
    },
    {
      time: "01:00 PM",
      court: "Family Court III, Model Town",
      cause: "Execution Petition for Recovery of Maintenance",
      stage: "Compliance Report of Bank Accounts",
    },
    {
      time: "03:30 PM",
      court: "Chambers Consultation Room",
      cause: "Pre-Litigation Nikah-Nama Clauses Advisory",
      stage: "Private Conciliation & Drafting",
    },
  ],
  matters: [
    {
      category: "Khula & Dissolution",
      urduCategory: "خلع و فسخِ نکاح",
      activeCount: 14,
      description: "Statutory rights, dower settlement & decree proceedings",
    },
    {
      category: "Child Custody & Guardianship",
      urduCategory: "حضانت و سرپرستی",
      activeCount: 9,
      description: "Welfare of minors, visitation regimes & overseas restrictions",
    },
    {
      category: "Maintenance & Recovery",
      urduCategory: "خرچہ نان نفقہ",
      activeCount: 18,
      description: "Interim allowances, child educational expenses & execution",
    },
    {
      category: "Nikah Nama Advisory",
      urduCategory: "نکاح نامہ شرائط",
      activeCount: 6,
      description: "Delegated divorce (Talaq-e-Tafweez) & protective stipulations",
    },
  ],
  professionalConduct: {
    title: "Canons of Professional Conduct",
    urduTitle: "آدابِ پیشہ ورانہ وکالت",
    body: "Statutory requirement under Pakistan Legal Practitioners & Bar Councils Act: All legal communiqués, social dispatches, and public educational notices issued from these Chambers must remain dignified, respect family privacy, and strictly refrain from advertising or soliciting professional employment.",
  },
  languageDefaults: {
    recognitionLang: "ur-PK",
    speechSynthesisEnabled: true,
  },
  palette: {
    bgDark: "#070B14",
    bgSurface: "#0D1526",
    brassGold: "#C9A24B",
    brassGlow: "#E8C979",
    slateLine: "#2A3550",
    ivoryText: "#F1EBDD",
    oxblood: "#8B2A31",
  },
};
