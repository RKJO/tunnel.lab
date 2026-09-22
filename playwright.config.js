import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * Testy E2E: prawdziwy stos (Django + Vite + przeglądarka), scenariusze
 * instruktora. Wymagają konta do logowania hasłem — patrz e2e/helpers.js
 * (E2E_USER/E2E_PASS) i sekcja „Testy E2E" w README.
 *
 * `CHROMIUM_PATH` wskazuje gotową przeglądarkę (np. w kontenerze CI);
 * bez niego Playwright używa własnej z `npx playwright install chromium`.
 */

// `python3 manage.py runserver` gołym systemowym Pythonem nie ma Django
// zainstalowanego — trzeba interpretera z `server/.venv` (patrz `dev.sh`,
// ten sam wymóg). Bez tego `npm run test:e2e` samo nie podnosi backendu i
// milcząco wywala się na "Cannot GET /api/me/" — pułapka, która wracała
// w każdej sesji.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const venvPython = path.join(__dirname, 'server', '.venv', 'bin', 'python');
if (!existsSync(venvPython)) {
  throw new Error(
    'Brak server/.venv — utwórz go najpierw (README, sekcja Backend):\n' +
      '  cd server && uv venv .venv && uv pip install -r requirements.txt -r requirements-dev.txt'
  );
}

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
      command: `${venvPython} manage.py runserver 8000`,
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
