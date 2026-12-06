/**
 * Design Tokens for Rana Shujaa Farooq Adv. - Advocates and Legal Consultants
 * Social Media Command Room: Law-firm grade, calm, dignified, deep midnight navy with brass gold accents.
 */
export const THEME = {
  colors: {
    bg: {
      midnight: '#0A1020',
      vignette: 'radial-gradient(circle at 50% 30%, #111A2E 0%, #0A1020 75%, #050811 100%)',
    },
    surface: {
      card: '#111A2E',
      elevated: '#16223A',
      floating: '#1C2945',
      border: 'rgba(255, 255, 255, 0.08)',
      borderHover: 'rgba(200, 162, 74, 0.3)',
      borderActive: 'rgba(200, 162, 74, 0.6)',
    },
    accent: {
      gold: '#C8A24A',
      goldHover: '#DFBE6E',
      goldMuted: 'rgba(200, 162, 74, 0.15)',
      goldGlow: '0 0 25px rgba(200, 162, 74, 0.28)',
      emerald: '#3FB68B',
      emeraldMuted: 'rgba(63, 182, 139, 0.15)',
      amber: '#E0A93B',
      amberMuted: 'rgba(224, 169, 59, 0.15)',
      cyan: '#4DE3FF',
      cyanMuted: 'rgba(77, 227, 255, 0.15)',
      iceBlue: '#7FB5FF',
      violet: '#8B7CFF',
    },
    text: {
      ivory: '#F3EEE3',
      muted: '#9AA4B8',
      faint: '#647087',
      gold: '#C8A24A',
    },
  },
  typography: {
    heading: "'Cormorant Garamond', Georgia, serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  radii: {
    card: '14px',
    control: '10px',
    pill: '9999px',
  },
  transitions: {
    dignified: 'all 280ms cubic-bezier(0.16, 1, 0.3, 1)',
  },
} as const;
