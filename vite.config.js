import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    VitePWA({
      // Registration and updates live in src/lib/serviceWorker.js
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        // Fonts are left out of the precache: each family ships a woff2 per
        // unicode-range subset, and precaching would download every script's file
        // up front. They're cached on first use instead.
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Only the browser's install dialog shows these, online
        globIgnores: ['screenshots/**', 'og-image.png'],
        clientsClaim: true,
        importScripts: ['/sw-extras.js'],
        // Navigations fall back to the cached app, except the ones the server
        // answers itself: share links (a returning visitor would otherwise get the
        // app's 404 instead of the redirect), images, and files like /llms.txt.
        navigateFallbackDenylist: [/^\/(api|share|og)\//, /^\/[^?]*\.\w+(\?|$)/],
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      manifest: {
        id: '/',
        name: 'Timeliner',
        short_name: 'Timeliner',
        description: 'Turn text into interactive timelines with AI.',
        theme_color: '#f2f6fd',
        background_color: '#f2f6fd',
        display: 'standalone',
        start_url: '/',
        categories: ['productivity', 'education'],
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          // Full-bleed, so Android can cut them to its own shape
          { src: '/pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          { src: '/screenshots/timeline.png', label: 'Your timeline, year by year' },
          { src: '/screenshots/event.png', label: 'Every event in detail' },
          { src: '/screenshots/import.png', label: 'Paste text to start' },
        ].map((shot) => ({ ...shot, sizes: '780x1688', type: 'image/png', form_factor: 'narrow' })),
        // Handled by src/lib/launch.js
        shortcuts: [
          { name: 'Add event', url: '/?action=add' },
          { name: 'Import text', url: '/?action=import' },
        ].map((item) => ({ ...item, icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }] })),
        // Answered by public/sw-extras.js
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [
              {
                name: 'file',
                accept: ['text/plain', 'text/csv', 'text/calendar', 'text/markdown', 'application/json', '.txt', '.csv', '.ics', '.md', '.json'],
              },
            ],
          },
        },
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Never inline fonts as data: URIs. The CSP's font-src is 'self', so an
    // inlined font subset is blocked in production and falls back silently.
    assetsInlineLimit: (filePath) => (/\.(woff2?|ttf|otf)$/.test(filePath) ? false : undefined),
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Package boundaries are anchored with a trailing slash so e.g.
            // `react-leaflet` doesn't match the `react` alternative and get
            // pulled into the eager vendor chunk (defeating MapView's lazy load).
            { name: 'vendor', test: /node_modules\/(react|react-dom|react-router-dom|zustand)\// },
            { name: 'supabase', test: /node_modules\/@supabase\// },
            { name: 'motion', test: /node_modules\/framer-motion\// },
            { name: 'date-fns', test: /node_modules\/date-fns\// },
            { name: 'leaflet', test: /node_modules\/(leaflet|react-leaflet)\// },
            // No manual group for jsPDF: it's only ever dynamically imported
            // (downloadPDF), so letting rolldown auto-split it keeps its ~400 KB
            // as an on-demand async chunk. A named group would instead catch a
            // shared symbol and drag the whole chunk onto the critical path.
            { name: 'export', test: /node_modules\/(papaparse|file-saver)\// },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
  },
})
