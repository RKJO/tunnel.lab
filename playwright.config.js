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

// Lokalnie `python3 manage.py runserver` gołym systemowym Pythonem nie ma
// Django zainstalowanego — trzeba interpretera z `server/.venv` (patrz
// `dev.sh`, ten sam wymóg). Bez tego `npm run test:e2e` samo nie podnosi
// backendu i milcząco wywala się na "Cannot GET /api/me/" — pułapka, która
// wracała w każdej sesji. Ale w CI (`.github/workflows/ci.yml`, job `e2e`)
// zależności idą wprost do systemowego Pythona przez `pip install`, bez
// żadnego `server/.venv` — tam `python3` z PATH ma Django poprawnie. Stąd
// preferencja, nie twardy wymóg: venv, jeśli jest, inaczej zwykły `python3`.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const venvPython = path.join(__dirname, 'server', '.venv', 'bin', 'python');
const serverPython = existsSync(venvPython) ? venvPython : 'python3';

/*
 * Adres backendu — ten sam `API_URL`, który czyta `vite.config.js` (port 8000 bywa zajęty
 * przez inny projekt: `API_URL=http://localhost:8001 npm run test:e2e`). Vite dostaje go
 * z env sam; tu z niego wynika port, na którym ma wstać Django.
 */
const API = process.env.API_URL || 'http://localhost:8000';
const apiPort = new URL(API).port || '8000';

export default defineConfig({
  testDir: 'e2e',
  // Każda akcja Playwrighta czeka na klatki, a scena three.js rysuje się bez
  // przerwy na programowym WebGL (swiftshader). Na runnerze CI (2 vCPU) klik
  // kosztuje ~2 s, przy 2 flyerach więcej — najdłuższy scenariusz (Figura, T3)
  // doszedł tam do 60 s i padał na limicie, lokalnie trwając ~30 s.
  timeout: 120_000,
  // Scenariusze piszą do wspólnej bazy dev — sekwencyjnie, żeby nie ścigały
  // się o te same rekordy.
  workers: 1,
  // Na runnerze CI (2 vCPU, programowy WebGL) pojedynczy scenariusz bywa raz na jakiś czas zawieszony
  // na limicie (bieg PR #25: studio „przeciąganie waypointu” padło raz, przy powtórce przeszło).
  // Jedna powtórka tylko tam; lokalnie czerwony ma zostać czerwony.
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:5174',
    /*
     * Scenariusze startują BEZ hali (`scenery.hall: 'none'`, klucz i normalizacja: `src/scene/sky.js`).
     * Hala to pełnoekranowe bryły i mapa otoczenia, którą na programowym WebGL próbkuje każdy
     * materiał PBR (szyba dwustronnie, dyfuzor, metal, flyer) — na 2 rdzeniach klatka kosztuje
     * 379 ms zamiast 116 ms (3,3×), zrzut płótna 7 s zamiast 2,6 s. CI z halą trwał godzinę (studio.spec
     * 26 min zamiast 6–11) i długie scenariusze padały na limicie 120 s (PR #18). Na prawdziwym
     * GPU to nic nie kosztuje, więc wygląd zostaje, a halę włączają tylko jej testy (scenery.spec.js).
     */
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:5174',
          localStorage: [
            { name: 'tunnel.scenery', value: '{"hall":"none","plane":false}' },
            { name: 'tunnel.render', value: 'lite' },
          ],
        },
        // Aplikacja „Wideo” (e2e/wideo.spec.js) ma własny adres, więc i własny localStorage.
        { origin: 'http://127.0.0.1:5190', localStorage: [{ name: 'tunnel.scenery', value: '{"hall":"none","plane":false}' }, { name: 'tunnel.render', value: 'lite' }] },
      ],
    },
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      // Software WebGL: scena three.js musi wstać także bez GPU.
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: [
    {
      command: `${serverPython} manage.py runserver ${apiPort}`,
      cwd: 'server',
      url: `${API}/api/me/`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npx vite --port 5174',
      url: 'http://localhost:5174',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npx vite --config vite.wideo.config.js',
      url: 'http://127.0.0.1:5190/wideo.html',
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
