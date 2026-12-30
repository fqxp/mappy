import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Served from https://<user>.github.io/mappy/
  base: '/mappy/',
  plugins: [react()],
  // MapLibre starts its worker as an ES module worker.
  worker: { format: 'es' },
  build: {
    // MapLibre alone is ~1 MB (260 kB gzipped); it is loaded lazily after the app shell.
    chunkSizeWarningLimit: 1100,
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
