import { OrbState } from '../../types';

export interface OrbPalette {
  primary: string;       // Main dominant glow
  secondary: string;     // Complementary accent
  tertiary: string;      // Supporting edge hue
  core: string;          // Central plasma color
  textGradient: string;  // Caption text gradient
  indicatorColor: string;// Status dot/bar color
  hudRing: string;       // HUD ring stroke
  aura: string;          // Ambient radial backdrop
}

export function getOrbPalette(state: OrbState): OrbPalette {
  switch (state) {
    case 'listening':
      return {
        primary: '#E0A93B',
        secondary: '#4DE3FF',
        tertiary: '#DFBE6E',
        core: '#FFD269',
        textGradient: 'from-[#FFD269] via-[#E0A93B] to-[#4DE3FF]',
        indicatorColor: '#E0A93B',
        hudRing: '#E0A93B',
        aura: 'radial-gradient(circle, rgba(224, 169, 59, 0.42) 0%, rgba(77, 227, 255, 0.16) 45%, transparent 72%)',
      };
    case 'thinking':
      return {
        primary: '#4DE3FF',
        secondary: '#8B7CFF',
        tertiary: '#7FB5FF',
        core: '#FFFFFF',
        textGradient: 'from-[#4DE3FF] via-[#7FB5FF] to-[#8B7CFF]',
        indicatorColor: '#4DE3FF',
        hudRing: '#4DE3FF',
        aura: 'radial-gradient(circle, rgba(77, 227, 255, 0.4) 0%, rgba(139, 124, 255, 0.22) 50%, transparent 72%)',
      };
    case 'working':
      return {
        primary: '#4DE3FF',
        secondary: '#C8A24A',
        tertiary: '#DFBE6E',
        core: '#7FB5FF',
        textGradient: 'from-[#4DE3FF] via-[#DFBE6E] to-[#C8A24A]',
        indicatorColor: '#4DE3FF',
        hudRing: '#C8A24A',
        aura: 'radial-gradient(circle, rgba(77, 227, 255, 0.35) 0%, rgba(200, 162, 74, 0.2) 48%, transparent 72%)',
      };
    case 'speaking':
      return {
        primary: '#3FB68B',
        secondary: '#4DE3FF',
        tertiary: '#6EE7B7',
        core: '#6EE7B7',
        textGradient: 'from-[#6EE7B7] via-[#3FB68B] to-[#4DE3FF]',
        indicatorColor: '#3FB68B',
        hudRing: '#3FB68B',
        aura: 'radial-gradient(circle, rgba(63, 182, 139, 0.42) 0%, rgba(77, 227, 255, 0.18) 50%, transparent 72%)',
      };
    case 'done':
      return {
        primary: '#3FB68B',
        secondary: '#DFBE6E',
        tertiary: '#C8A24A',
        core: '#6EE7B7',
        textGradient: 'from-[#6EE7B7] via-[#3FB68B] to-[#DFBE6E]',
        indicatorColor: '#3FB68B',
        hudRing: '#DFBE6E',
        aura: 'radial-gradient(circle, rgba(63, 182, 139, 0.48) 0%, rgba(200, 162, 74, 0.22) 52%, transparent 72%)',
      };
    case 'idle':
    default:
      return {
        primary: '#C8A24A',
        secondary: '#4DE3FF',
        tertiary: '#8B7CFF',
        core: '#DFBE6E',
        textGradient: 'from-[#DFBE6E] via-[#F3EEE3] to-[#4DE3FF]',
        indicatorColor: '#C8A24A',
        hudRing: '#C8A24A',
        aura: 'radial-gradient(circle, rgba(200, 162, 74, 0.32) 0%, rgba(77, 227, 255, 0.16) 46%, rgba(139, 124, 255, 0.08) 64%, transparent 75%)',
      };
  }
}
