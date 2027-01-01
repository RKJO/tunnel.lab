import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileVersions } from './tools/file-versions.mjs';

/*
 * Konfiguracja czyta ten sam plik `.env` co backend (patrz `server/config/env.py`)
 * — jeden plik na cały projekt, front i Django razem. Prawdziwe zmienne
 * środowiska wygrywają z plikiem, żeby `API_URL=… npm run dev` i job deploya
 * w CI dalej działały bez dotykania `.env`.
 */
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };

  /*
   * Adres backendu. Zmienna, bo port 8000 bywa zajęty przez inny projekt —
   * wtedy `API_URL=http://localhost:8001 npm run dev` i nic więcej.
   */
  const API = env.API_URL || 'http://localhost:8000';

  /*
   * Przedrostek, pod którym stoi zbudowany front. Na produkcji studio mieszka
   * pod `/lab/` (w korzeniu domeny jest strona), w devie i w testach e2e pod
   * `/`. Wszystko, co w kodzie sięga po plik z `public/`, musi iść przez
   * `import.meta.env.BASE_URL` — ścieżka wpisana od ukośnika trafiłaby pod
   * `/lab/` w pustkę.
   */
  const base = env.APP_BASE || '/';

  return {
    base,
    plugins: [react()],
    define: { __FILE_VERSIONS__: JSON.stringify(fileVersions()) },
    build: {
      rollupOptions: {
        /*
         * Brakujący eksport ma wywalić build, a nie tylko ostrzec.
         *
         * Rollup domyślnie traktuje import nieistniejącej nazwy jako OSTRZEŻENIE
         * i kończy budowanie zielonym "built in 3s". W przeglądarce ten sam import
         * jest twardym `SyntaxError`, który zabija całą aplikację — i dokładnie tak
         * się to raz skończyło: `applyBank` został usunięty z `Flyer.jsx`, import
         * w `PoseHandles.jsx` przeoczony, build przeszedł, a strona nie wstała.
         *
         * `npm run build` jest tu jedyną bramką łapiącą złe importy (dev Vite je
         * przepuszcza), więc musi być głośna.
         */
        onwarn(warning, warn) {
          if (warning.code === 'MISSING_EXPORT') {
            throw new Error(`Brakujący eksport: ${warning.message}`);
          }
          warn(warning);
        },
      },
    },
    server: {
      port: 5174,
      /*
       * Backend nie jest źródłem dla frontu, a `server/.venv` to dziesiątki
       * tysięcy plików — chokidar zjadał na nim cały limit inotify i `npm run
       * dev` padał z ENOSPC. Vite dokłada tę listę do swoich domyślnych.
       *
       * Narzędzie wideo ma własny venv i katalog roboczy z filmami: też nie są źródłem frontu.
       */
      watch: { ignored: ['**/server/**', '**/tools/pose-from-video/venv/**', '**/tools/pose-from-video/work/**'] },
      // Testy na realnym telefonie w sieci lokalnej — punkt 5 weryfikacji.
      host: true,
      /*
       * Filmy z narzędzia wideo (work/) nie wychodzą do sieci lokalnej, także jako /@fs/. Własna lista `deny`
       * zastępuje domyślną Vite, więc jej wpisy są tu powtórzone.
       */
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/tools/pose-from-video/work/**'] },
      /*
       * Front i API na jednym origin także w devie. Dzięki temu sesyjna cookie
       * i CSRF zachowują się dokładnie tak, jak na produkcji — i odpada
       * django-cors-headers, którego wtedy nie potrzebujemy nigdzie.
       */
      proxy: {
        '/api': API,
        '/accounts': API,
        // Logowanie hasłem i panel kont — muszą iść przez ten sam origin, bo
        // inaczej sesja zakładana przez Django ląduje na innym adresie niż front.
        '/login': API,
        '/logout': API,
        '/start': API,
        '/wycena': API,
        '/dokumentacja': API,
        '/admin': API,
        // Bez tego formularz logowania i /admin przychodzą bez CSS: Django trzyma
        // swoje statyki pod /static, a Vite nic tam nie ma (public/ to /models).
        '/static': API,
        // Wgrane pliki (okładki, zdjęcia artykułów) — Django oddaje je w devie.
        '/media': API,
      },
    },
  };
});
