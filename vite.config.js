import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Node server (server/index.js) owns port 53300: it receives GSI posts from
// Dota, serves the built UI, and exposes /api + /ws. In dev, Vite proxies to it.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:53300',
      '/ws': { target: 'ws://127.0.0.1:53300', ws: true },
    },
  },
});
