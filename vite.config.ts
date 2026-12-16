import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const adsenseClientId = (env.VITE_ADSENSE_CLIENT_ID || env.GOOGLE_ADSENSE_CLIENT_ID || '').trim();
  const adsenseEnabled = String(env.VITE_ADSENSE_ENABLED || 'false').toLowerCase() === 'true';
  const hasRealAdSenseId = adsenseEnabled && /^ca-pub-\d{16}$/.test(adsenseClientId);

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-google-analytics-head',
        transformIndexHtml(html) {
          if (!hasValidGaMeasurementId) return html;
          const gaScript = `<script async src=\"https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}\"></script>`;
          const gaBootstrap = `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaMeasurementId}',{send_page_view:false});</script>`;
          return html.replace('</head>', `    ${gaScript}\\n    ${gaBootstrap}\\n  </head>`);
        },
      },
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
          navigateFallbackDenylist: [/\/[^/]+\.[^/]+$/],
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      exclude: ['@imgly/background-removal', 'onnxruntime-web', 'onnxruntime-web/webgpu'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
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
