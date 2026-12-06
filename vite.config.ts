/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// A app é servida em https://talissonbsantos.github.io/forja/
export default defineConfig({
  base: '/forja/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: 'Forja',
        short_name: 'Forja',
        description: 'Registo de treinos de força, circuitos e Hyrox, offline.',
        lang: 'pt-PT',
        start_url: '/forja/',
        scope: '/forja/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#E6E9EC',
        theme_color: '#E6E9EC',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test-setup.ts'],
  },
});
