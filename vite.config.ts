import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/styrk/',
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString())
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg'],
      manifest: {
        name: 'Styrk',
        short_name: 'Styrk',
        description: 'Øktplaner og treningslogg for styrke- og kondisjonstrening',
        theme_color: '#132436',
        background_color: '#0c1826',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'nb',
        start_url: '/styrk/',
        scope: '/styrk/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/styrk/index.html',
        navigateFallbackDenylist: [/^\/styrk\/assets\//]
      }
    })
  ]
});
