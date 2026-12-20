import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// `npm run dev:ui` proxies /api to a running `npm run dev` (port 8787).
export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
