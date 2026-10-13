import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import base from '../../playwright.config.js';

/*
 * Pomiar ładowania Nieba (`npm run perf:sky`, opis: docs/niebo-ladowanie.md). Nie jest to e2e:
 * testDir wskazuje tu, więc `npm run test:e2e` (testDir `e2e`) tych scenariuszy nie widzi.
 *
 * Mierzymy BUILD PRODUKCYJNY (`vite preview`), nie `vite` dev: dev serwuje niespakowane moduły,
 * a o chunkach i bajtach decyduje dopiero build. Front stoi pod `/lab/` jak na produkcji — build
 * z `APP_BASE=/lab/`, `baseURL` z tym przedrostkiem (CI robi tak samo, ci.yml job `front`).
 * Preview dziedziczy `server.proxy` z vite.config.js, więc `/api` i `/login` idą do Django.
 *
 * Porty (domyślnie 5184 i 8011) są osobne od e2e (5174/8000); `DB_PATH` jest wymagany — logowanie
 * zakłada sesję w bazie, a baza dev nie jest do tego.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const venvPython = path.join(root, 'server', '.venv', 'bin', 'python');
const serverPython = existsSync(venvPython) ? venvPython : 'python3';

const WEB_PORT = process.env.PERF_WEB_PORT || '5184';
const API_PORT = process.env.PERF_API_PORT || '8011';
const WEB = `http://localhost:${WEB_PORT}`;
const API = `http://localhost:${API_PORT}`;
const APP_BASE = '/lab/';

if (!process.env.DB_PATH) {
  throw new Error('perf:sky: ustaw DB_PATH na kopię bazy z kontem E2E_USER/E2E_PASS (patrz e2e/helpers.js)');
}

const env = {
  ...process.env,
  APP_BASE,
  API_URL: API,
  CSRF_TRUSTED_ORIGINS: WEB,
};

export default {
  ...base,
  testDir: here,
  // Osobny katalog artefaktów: Playwright czyści `outputDir` przy starcie, a `test-results/perf-sky/`
  // trzyma wiersze poprzednich pomiarów (baseline-1, baseline-2, ...).
  outputDir: path.join(root, 'test-results', 'perf-sky-pw'),
  // Trzy przebiegi × dwa scenariusze; telefon (CPU ×4, 1,1 MB/s) na programowym WebGL jest wolny.
  timeout: 900_000,
  retries: 0,
  reporter: 'list',
  use: {
    ...base.use,
    baseURL: `${WEB}${APP_BASE}`,
    // Każdy scenariusz buduje własny kontekst i stan localStorage (sky-load.spec.mjs).
    storageState: undefined,
  },
  webServer: [
    {
      command: `${serverPython} manage.py runserver --noreload ${API_PORT}`,
      cwd: path.join(root, 'server'),
      url: `${API}/api/me/`,
      reuseExistingServer: false,
      timeout: 60_000,
      env,
    },
    {
      // Build przy każdym uruchomieniu: pomiar ma dotyczyć bieżącego kodu, nie starego `dist/`.
      command: `npm run build && npx vite preview --port ${WEB_PORT} --strictPort`,
      cwd: root,
      url: `${WEB}${APP_BASE}`,
      reuseExistingServer: false,
      timeout: 300_000,
      env,
    },
  ],
};
