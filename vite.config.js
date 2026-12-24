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
      registerType: 'autoUpdate',
      workbox: {
        // Fonts are left out of the precache: each family ships a woff2 per
        // unicode-range subset, and precaching would download every script's file
        // up front. They're cached on first use instead.
        globPatterns: ['**/*.{js,css,html,svg,png}'],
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
        name: 'Timeliner',
        short_name: 'Timeliner',
        description: 'Turn text into interactive timelines with AI.',
        theme_color: '#f2f6fd',
        background_color: '#f2f6fd',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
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
