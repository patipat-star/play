/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ธีมขาว: พื้นขาวนวล แผงขาว ตัวหนังสือเข้ม อ่านง่ายบนมือถือ
        ink: '#F3F6FB',
        surface: '#FFFFFF',
        raised: '#F1F5FA',
        line: '#E2E8F0',
        slate: { 100: '#0F172A', 200: '#1E293B', 300: '#334155', 400: '#56657C', 500: '#7A879A' },
        amber: { DEFAULT: '#FFB020' },
        emerald: { DEFAULT: '#1FC77A' },
        coral: '#E5484D',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Thai"', 'Prompt', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        piece: '0 3px 0 rgba(0,0,0,.35), 0 6px 10px rgba(0,0,0,.35)',
        board: '0 16px 40px -14px rgba(15,23,42,.35)',
      },
    },
  },
  plugins: [],
};
