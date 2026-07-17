import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    sourcemap: false,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Key Trail - Keyboard Practice',
        short_name: 'Key Trail',
        description: 'A calm, local-first touch typing guide for young learners.',
        theme_color: '#17324d',
        background_color: '#fff8e7',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        cacheId: 'key-trail',
        globPatterns: ['**/*.{js,css,html,svg,json,txt,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
