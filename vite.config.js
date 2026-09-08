import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    // Testy na realnym telefonie w sieci lokalnej — punkt 5 weryfikacji.
    host: true,
  },
});
