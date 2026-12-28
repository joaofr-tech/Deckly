import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      // The font also works without internet. Other alphabets come from the site when a word needs them.
      workbox: { globPatterns: ['**/*.{js,css,html}', '**/inter-latin-*.woff2'] },
      manifest: {
        name: 'Deckly - English Vocabulary Deck',
        short_name: 'Deckly',
        description: 'Offline-first vocabulary flashcards with gesture review and cloud sync',
        theme_color: '#F5F7F5',
        background_color: '#F5F7F5',
        display: 'standalone',
        orientation: 'portrait',
        // Chrome gives a new icon to an app that is already installed only when the file has a new name.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts'
  }
} as any);
