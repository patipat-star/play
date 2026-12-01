import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base './' ทำให้ทำงานได้ทั้งบน GitHub Pages (/play/) และโดเมนราก
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
});
