import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import videoStudio from './tools/pose-from-video/studio.mjs';

/*
 * Video app (`npm run wideo`): dev only, never built. Its own page (`wideo.html`) and the local helper, on this
 * computer's loopback address only. The production key is read from the environment file here and stays in
 * this process.
 */
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    plugins: [react(), videoStudio({ api: env.WIDEO_API_URL, token: env.WIDEO_API_TOKEN })],
    // Własna pamięć bibliotek: Laboratorium włączone obok przebudowałoby wspólną i nagranie rolki padłoby na `mediabunny`.
    cacheDir: 'node_modules/.vite-wideo',
    server: {
      host: '127.0.0.1',
      port: 5190,
      strictPort: true,
      watch: { ignored: ['**/server/**', '**/tools/pose-from-video/venv/**', '**/tools/pose-from-video/body3d/**', '**/tools/pose-from-video/work/**'] },
    },
  };
});
