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
  { ignores: ['dist/', 'node_modules/', 'server/', 'public/'] },
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  reactHooks.configs.flat.recommended,
  {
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
    },
  },
];
