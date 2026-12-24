import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#06070a',
        charcoal: {
          950: '#0a0c10',
          900: '#0f1218',
          850: '#141820',
          800: '#1a1f2b',
          700: '#252c3b',
          600: '#353f52',
        },
        silver: {
          100: '#f3f5f8',
          200: '#dce1ea',
          300: '#b8c1d1',
          400: '#8b95a8',
          500: '#646e82',
        },
        accent: {
          blue: '#3b82f6',
          cyan: '#38bdf8',
          violet: '#8b5cf6',
          indigo: '#6366f1',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Cascadia Code"', '"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        panel: '0 8px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
        glowBlue: '0 0 28px rgba(59, 130, 246, 0.22)',
        glowViolet: '0 0 28px rgba(139, 92, 246, 0.22)',
      },
      backgroundImage: {
        'grid-subtle':
          'linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)',
      },
      backgroundSize: {
        grid: '32px 32px',
      },
    },
  },
  plugins: [],
};

export default config;
