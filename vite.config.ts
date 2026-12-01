import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  base: './',
  build: { rollupOptions: { input: {
    landing: fileURLToPath(new URL('./index.html', import.meta.url)),
    app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
  }, output: { manualChunks: {
    animation: ['motion/react'],
    storage: ['dexie', 'fflate'],
  } } } },
  plugins: [{
    name: 'daybook-dev-playground',
    configureServer(server) {
      server.middlewares.use((request, _, next) => {
        if (request.url?.split('?')[0] === '/playground') request.url = '/app/index.html';
        next();
      });
    },
  }, react(), VitePWA({
    registerType: 'autoUpdate',
    injectRegister: null,
    includeAssets: ['daybook.svg', '*.ttf'],
    manifest: false,
    workbox: {
      globPatterns: ['**/*.{html,js,css,png,svg,webp,woff,woff2,ttf,webmanifest}'],
      navigateFallback: 'app/index.html',
      navigateFallbackAllowlist: [/\/app(?:\/|$)/],
      cleanupOutdatedCaches: true,
    },
  })],
});
