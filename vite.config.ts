import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * The home-screen icon is written into the page itself. Every file on the site sits behind the Cloudflare Access
 * login, and iOS fetches /apple-touch-icon.png without it, gets the login page, and shows a plain letter instead.
 */
function inlineTouchIcon(): Plugin {
  return {
    name: 'inline-touch-icon',
    transformIndexHtml(html) {
      const b64 = readFileSync(new URL('./public/apple-touch-icon.png', import.meta.url)).toString('base64');
      return html.replace('href="/apple-touch-icon.png"', `href="data:image/png;base64,${b64}"`);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    inlineTouchIcon(),
    VitePWA({
      // 'prompt': a new version waits and the app shows an "Update" bar (see src/pwa.ts).
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Sigil',
        short_name: 'Sigil',
        description: 'Your food log and tasks, in the style of a passive skill tree',
        theme_color: '#0c0a08',
        background_color: '#0c0a08',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // json: the food database (public/data), so food search works offline
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,json}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//],
      },
    }),
  ],
  server: {
    // `npm run dev` serves the UI; API calls go to `npm run cf:dev` if it's running.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
