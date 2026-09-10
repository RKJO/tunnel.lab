import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * Adres backendu. Zmienna, bo port 8000 bywa zajęty przez inny projekt —
 * wtedy `API_URL=http://localhost:8001 npm run dev` i nic więcej.
 */
const API = process.env.API_URL ?? 'http://localhost:8000';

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
      '/api': API,
      '/accounts': API,
      // Logowanie hasłem i panel kont — muszą iść przez ten sam origin, bo
      // inaczej sesja zakładana przez Django ląduje na innym adresie niż front.
      '/login': API,
      '/logout': API,
      '/admin': API,
      // Bez tego formularz logowania i /admin przychodzą bez CSS: Django trzyma
      // swoje statyki pod /static, a Vite nic tam nie ma (public/ to /models).
      '/static': API,
    },
  },
});
