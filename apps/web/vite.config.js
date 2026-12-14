// Vite arma apps/web. Se publica en /web/ (tools/build.mjs lo deja en dist/web/). Desarrollo: npm run dev -w @growthfy/web.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/web/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
});
