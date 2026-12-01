/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0F172A',
        surface: '#1E293B',
        raised: '#273449',
        line: '#334155',
        amber: { DEFAULT: '#F59E0B' },
        emerald: { DEFAULT: '#10B981' },
        coral: '#EF4444',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Thai"', 'Prompt', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        piece: '0 3px 0 rgba(0,0,0,.35), 0 6px 10px rgba(0,0,0,.35)',
        board: '0 20px 50px -12px rgba(0,0,0,.6), inset 0 0 0 2px rgba(255,255,255,.06)',
      },
    },
  },
  plugins: [],
};
