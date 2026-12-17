import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Nos recettes',
        short_name: 'Recettes',
        description: 'Nos recettes, notre planning et notre liste de courses',
        lang: 'fr',
        theme_color: '#2f6b4f',
        background_color: '#f6f4ee',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        runtimeCaching: [
          { urlPattern: /\/storage\/v1\/object\/public\//, handler: 'CacheFirst', options: { cacheName: 'photos' } },
        ],
      },
    }),
  ],
})
