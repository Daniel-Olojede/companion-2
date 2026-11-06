import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import fs from 'fs';
import zlib from 'zlib';
import type {Plugin} from 'vite';

/**
 * Self-hosts the offline text scanner (Tesseract OCR) so scanning works with
 * no internet: the OCR worker, its WebAssembly engines and the English
 * language data are copied into /ocr/ instead of loading from a CDN.
 */
function selfHostOcr(): Plugin {
  const files: Record<string, string> = {
    'ocr/worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
    'ocr/core/tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
    'ocr/core/tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'ocr/lang/eng.traineddata': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  };
  // Language data is stored unzipped so no server can mangle its encoding.
  const read = (key: string) => {
    const buf = fs.readFileSync(path.resolve(__dirname, files[key]));
    return files[key].endsWith('.gz') ? zlib.gunzipSync(buf) : buf;
  };
  return {
    name: 'self-host-ocr',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = (req.url || '').split('?')[0].replace(/^\//, '');
        const src = files[key];
        if (!src) return next();
        res.setHeader('Content-Type', key.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(read(key));
      });
    },
    generateBundle() {
      for (const fileName of Object.keys(files)) {
        this.emitFile({type: 'asset', fileName, source: read(fileName)});
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      selfHostOcr(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Registered from src/main.tsx so the app can check for new features regularly.
        injectRegister: false,
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'Autonomous Companion AI',
          short_name: 'CompanionAI',
          description: 'A self-governing autonomous offline digital companion with dynamic facial expressions, spontaneous thoughts, and book learning.',
          theme_color: '#080c18',
          background_color: '#080c18',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Precache the whole app shell (JS, CSS, HTML, icons, self-hosted fonts)
          // so every screen loads with no network connection at all.
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
          // The OCR engine (~4 MB each) is cached on first use, not on install.
          globIgnores: ['ocr/**'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          // API calls are optional online enhancements; never answer them with the app shell.
          navigateFallbackDenylist: [/^\/api\//, /^\/\.netlify\//],
          // The on-device AI runtime (used by the offline brain, speech and image
          // models) is fetched from a CDN once and then served from cache offline.
          runtimeCaching: [
            {
              urlPattern: ({url}) => url.pathname.startsWith('/ocr/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'offline-ocr',
                expiration: { maxEntries: 20 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@.*/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'onnx-runtime',
                expiration: { maxEntries: 20 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
