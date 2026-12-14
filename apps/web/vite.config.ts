// Vite arma apps/web. Se publica en /web/ (tools/build.mjs lo deja en dist/web/). Desarrollo: npm run dev:web.
// La configuración pública llega en /config.js, la misma de las apps de Alpine: en producción la sirve el hosting
// (tools/build.mjs la genera) y en desarrollo este plugin, con las variables de entorno o el .env de la raíz.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { configJs, loadEnvFile } from '../../tools/site.mjs';

function appConfig(): Plugin {
  return {
    name: 'growthfy-config',
    configureServer(server) {
      loadEnvFile();
      server.middlewares.use('/config.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(configJs());
      });
    },
  };
}

export default defineConfig({
  base: '/web/',
  plugins: [react(), appConfig()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: {
    outDir: 'dist', emptyOutDir: true, sourcemap: false,
    // Chunks que cambian a distinto ritmo, para que el navegador los guarde aparte: librerías, la base de la demo y el resto.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            { name: 'vendor', test: /node_modules/ },
            { name: 'demo', test: /packages[\\/]client[\\/]src[\\/]demo/ },
          ],
        },
      },
    },
  },
});
