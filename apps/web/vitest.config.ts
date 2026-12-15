// Tests de componentes de apps/web: Vitest con happy-dom y Testing Library (docs/REACT.md → «Tests de componentes»).
// La URL lleva ?demo: lib/client.ts conecta packages/client con la base en memoria, la misma de /web/?demo.
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    environmentOptions: { happyDOM: { url: 'http://localhost/web/?demo' } },
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/testing/setup.ts'],
    restoreMocks: true,
  },
});
