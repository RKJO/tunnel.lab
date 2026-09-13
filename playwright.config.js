import { defineConfig } from '@playwright/test';

/**
 * Testy E2E: prawdziwy stos (Django + Vite + przeglądarka), scenariusze
 * instruktora. Wymagają konta do logowania hasłem — patrz e2e/helpers.js
 * (E2E_USER/E2E_PASS) i sekcja „Testy E2E" w README.
 *
 * `CHROMIUM_PATH` wskazuje gotową przeglądarkę (np. w kontenerze CI);
 * bez niego Playwright używa własnej z `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // Scenariusze piszą do wspólnej bazy dev — sekwencyjnie, żeby nie ścigały
  // się o te same rekordy.
  workers: 1,
  use: {
    baseURL: 'http://localhost:5174',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      // Software WebGL: scena three.js musi wstać także bez GPU.
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: [
    {
      command: 'python3 manage.py runserver 8000',
      cwd: 'server',
      url: 'http://localhost:8000/api/me/',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npx vite --port 5174',
      url: 'http://localhost:5174',
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
