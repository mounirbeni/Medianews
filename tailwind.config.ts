import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      opacity: { 2: '0.02', 3: '0.03', 4: '0.04', 6: '0.06', 7: '0.07', 8: '0.08', 12: '0.12' },
      colors: {
        slate: { 500: '#8190a6', 600: '#74819a' },
        primary: {
          50: '#f0e7ff', 100: '#dcc5ff', 200: '#c39eff', 300: '#a976ff', 400: '#924fff',
          500: '#7c3aed', 600: '#6d28d9', 700: '#5b21b6', 800: '#4c1d95', 900: '#2e1065',
        },
        neon: { purple: '#a855f7', blue: '#3b82f6', cyan: '#06b6d4' },
        dark: { 50: '#18181b', 100: '#141417', 200: '#0f0f12', 300: '#0a0a0d', 400: '#050508' },
        surface: { DEFAULT: '#111115', 2: '#17171c' },
        bg: '#08080b',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'JetBrains Mono', 'monospace'],
      },
      backgroundImage: {
        'hero-gradient': 'linear-gradient(135deg, #0a0a0d 0%, #0f0620 50%, #0a0a0d 100%)',
        'btn-primary': 'linear-gradient(135deg, #7c3aed, #6d28d9)',
      },
    },
  },
  plugins: [],
};
export default config;
