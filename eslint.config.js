import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/**
 * Linter pilnuje realnych pułapek, nie stylu: reguły hooków (zależności
 * efektów!), literówki w JSX, nieużywane zmienne. Formatowania celowo nie
 * rusza — projekt ma własny, spójny sposób pisania komentarzy i kodu.
 */
export default [
  { ignores: ['dist/', 'node_modules/', 'server/', 'public/', '**/venv/'] },
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  reactHooks.configs.flat.recommended,
  {
    // Bez tego `eslint .` sprawdza WYŁĄCZNIE `**/*.js` — domyślna lista
    // rozszerzeń ESLinta. Cała warstwa `.jsx` (komponenty) i `.mjs` (testy,
    // skrypty) była poza zasięgiem lintera: `npx eslint Plik.jsx` odpowiadał
    // „File ignored because no matching configuration was supplied". Jedyną
    // siatką dla komponentów był `npm run build`, który nie widzi ani
    // zależności hooków, ani nieużywanych zmiennych — stąd martwy prop w
    // FlightPathSection.jsx, który przeżył 11 rund recenzji (docs/handoff.md).
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      // Kontrakty danych pilnują walidatory runtime (definePose/defineClip)
      // i schema JSON — PropTypes nie wnosiłyby tu nic poza szumem.
      'react/prop-types': 'off',
      // Nieużywany argument zaczynający się od _ jest deklaracją intencji
      // (np. sygnatura callbacku ustalona przez wołającego).
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Cała scena to react-three-fiber: `args`, `position-y`, `castShadow`
      // i reszta to propsy three.js, o których reguła DOM-owa nie ma pojęcia.
      // 98 z 120 zgłoszeń pochodziło stąd — sam szum.
      'react/no-unknown-property': 'off',
      // Reguły React Compilera. Kompilatora w tym projekcie nie ma (vite.config
      // ładuje goły @vitejs/plugin-react), więc sprawdzają zgodność z czymś,
      // czego nie uruchamiamy. `controls.enabled = false` z useThree() to
      // udokumentowany sposób drei na wstrzymanie OrbitControls przy
      // przeciąganiu — poprawny kod, który te reguły uznają za błąd.
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      // Ta jedna łapie realną pułapkę Reacta (mutacja refa w trakcie renderu),
      // ale App.jsx robi to świadomie w 8 miejscach. Ostrzeżenie, żeby lint był
      // użyteczną bramką już teraz — sprzątanie w dalszych fazach.
      'react-hooks/refs': 'warn',
    },
  },
];
