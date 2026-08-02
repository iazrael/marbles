import { defineConfig } from 'vite';

// Mobile-first web game. Keep the dev server reachable from phones on the LAN.
export default defineConfig({
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    // Landing-page budget: < 150kb JS gzipped. matter.js is the only runtime dep.
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
});
