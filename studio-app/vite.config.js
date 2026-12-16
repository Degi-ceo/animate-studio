import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// dev: `npm run dev` here, with the studio server on 4310 (API, episode files, events)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://127.0.0.1:4310', '/ep': 'http://127.0.0.1:4310' } },
});
