import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const adsenseClientId = (
    env.VITE_ADSENSE_CLIENT_ID ||
    env.GOOGLE_ADSENSE_CLIENT_ID ||
    'ca-pub-5423492032142984'
  ).trim();
  const envAdsenseEnabled = env.VITE_ADSENSE_ENABLED;
  const adsenseEnabled =
    envAdsenseEnabled === undefined || String(envAdsenseEnabled).trim() === ''
      ? true
      : String(envAdsenseEnabled).toLowerCase() === 'true';
  const hasRealAdSenseId = adsenseEnabled && /^ca-pub-\d{16}$/.test(adsenseClientId);

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-adsense-head',
        transformIndexHtml(html) {
          if (!hasRealAdSenseId) {
            return html;
          }
          const adsenseMeta = `<meta name="google-adsense-account" content="${adsenseClientId}" />`;
          const adsenseScript = `<script id="google-adsense-script" async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adsenseClientId)}" crossorigin="anonymous"></script>`;
          return html.replace('</head>', `    ${adsenseMeta}\n    ${adsenseScript}\n  </head>`);
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'BGPic — Free Online Image Studio',
          short_name: 'BGPic',
          description:
            'Free privacy-first online image editing platform — remove backgrounds, resize, compress to target KB, convert formats, create passport photos, and process batches locally.',
          theme_color: '#0f172a',
          background_color: '#f8fafc',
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
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [
            /\/[^/]+\.[^/]+$/,
            /^\/mediapipe-wasm\//,
            /^\/ort-wasm\//,
            /^\/tools\/(image-enhancer|bulk-processor|social-media-maker|pdf-to-image|ocr|metadata|utilities)\/?$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/staticimgly\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'imgly-ai-models-cache',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(?:huggingface\.co|cas-bridge\.xethub\.hf\.co|cdn-lfs[^/]*\.hf\.co)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'hf-ormbg-models-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/storage\.googleapis\.com\/mediapipe-models\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'mediapipe-models-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/mediapipe-wasm\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'mediapipe-wasm-cache',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/ort-wasm\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ort-wasm-cache',
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'mediapipe-wasm-assets',
        configureServer(server) {
          const wasmDir = path.resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
          server.middlewares.use('/mediapipe-wasm', (req, res, next) => {
            const reqPath = (req.url || '/').split('?')[0].replace(/^\/+/, '');
            const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
            const target = path.join(wasmDir, safePath);
            if (!target.startsWith(wasmDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
              return next();
            }
            if (target.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else if (target.endsWith('.js')) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
            res.setHeader('Cache-Control', 'public, max-age=604800');
            fs.createReadStream(target).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const wasmSrc = path.resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
          const wasmDist = path.resolve(distDir, 'mediapipe-wasm');
          if (fs.existsSync(distDir) && fs.existsSync(wasmSrc)) {
            fs.cpSync(wasmSrc, wasmDist, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'ort-wasm-assets',
        configureServer(server) {
          const ortDistDir = path.resolve(import.meta.dirname, 'node_modules/onnxruntime-web/dist');
          server.middlewares.use('/ort-wasm', (req, res, next) => {
            const reqPath = (req.url || '/').split('?')[0].replace(/^\/+/, '');
            const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
            const target = path.join(ortDistDir, safePath);
            if (!target.startsWith(ortDistDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
              return next();
            }
            if (target.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else if (target.endsWith('.mjs') || target.endsWith('.js')) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
            res.setHeader('Cache-Control', 'public, max-age=604800');
            fs.createReadStream(target).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const ortSrc = path.resolve(import.meta.dirname, 'node_modules/onnxruntime-web/dist');
          const ortDist = path.resolve(distDir, 'ort-wasm');
          if (!fs.existsSync(distDir) || !fs.existsSync(ortSrc)) {
            return;
          }
          fs.mkdirSync(ortDist, {recursive: true});
          for (const file of [
            'ort-wasm-simd-threaded.mjs',
            'ort-wasm-simd-threaded.wasm',
            'ort-wasm-simd-threaded.jsep.mjs',
            'ort-wasm-simd-threaded.jsep.wasm',
          ]) {
            const srcFile = path.join(ortSrc, file);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, path.join(ortDist, file));
            }
          }
        },
      },
    ],
    worker: {
      format: 'es',
    },
    optimizeDeps: {
      exclude: ['@imgly/background-removal', 'onnxruntime-web', 'onnxruntime-web/wasm', 'onnxruntime-web/webgpu'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'ui-icons';
            }
            if (id.includes('node_modules/pdf-lib') || id.includes('node_modules/pdfjs-dist')) {
              return 'pdf-tools';
            }
            if (id.includes('node_modules/jszip') || id.includes('node_modules/tesseract.js')) {
              return 'archive-ocr';
            }
            if (
              id.includes('node_modules/qrcode') ||
              id.includes('node_modules/jsbarcode') ||
              id.includes('node_modules/exifr')
            ) {
              return 'code-gen';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
