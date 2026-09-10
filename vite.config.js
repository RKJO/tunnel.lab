import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
    // Testy na realnym telefonie w sieci lokalnej — punkt 5 weryfikacji.
    host: true,
    /*
     * Front i API na jednym origin także w devie. Dzięki temu sesyjna cookie
     * i CSRF zachowują się dokładnie tak, jak na produkcji — i odpada
     * django-cors-headers, którego wtedy nie potrzebujemy nigdzie.
     */
    proxy: {
      '/api': 'http://localhost:8000',
      '/accounts': 'http://localhost:8000',
    },
  },
});
