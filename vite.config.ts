import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Served from GitHub Pages at https://<user>.github.io/finance-tracker/
const base = process.env.BASE_PATH ?? '/finance-tracker/';

// The ONNX runtime's WebAssembly engine, served from this site instead of a CDN.
const ORT_FILES = ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm'];
const ortDir = () => fileURLToPath(new URL('./node_modules/onnxruntime-web/dist', import.meta.url));
function selfHostOrt(): Plugin {
  return {
    name: 'self-host-ort',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = ORT_FILES.find((f) => req.url?.endsWith(`/ort/${f}`));
        if (!name) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.end(readFileSync(join(ortDir(), name)));
      });
    },
    generateBundle() {
      for (const f of ORT_FILES) this.emitFile({ type: 'asset', fileName: `ort/${f}`, source: readFileSync(join(ortDir(), f)) });
    },
  };
}

/** onnxruntime-web also bundles its own copy of the engine; the app uses /ort/ instead, so drop it. */
function dropBundledOrt(): Plugin {
  return {
    name: 'drop-bundled-ort',
    generateBundle(_, bundle) {
      for (const name of Object.keys(bundle)) if (/assets\/ort-wasm-.*\.wasm$/.test(name)) delete bundle[name];
    },
  };
}

// Shown in Settings → About.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? '').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  worker: { format: 'es', plugins: () => [dropBundledOrt()] },
  plugins: [
    preact(),
    selfHostOrt(),
    VitePWA({
      // A new version waits and is put in place at a quiet moment (src/updates.ts), never mid-task. It
      // needs no button: if the page can't run at all, it takes over on the next fresh start.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: 'Finance Tracker',
        short_name: 'Finances',
        description: 'Private, on-device personal finance tracker.',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#050506',
        theme_color: '#050506',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Inter's Latin letters are kept for offline use (73 KB); other scripts load only if a name needs them.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', '**/inter-latin-opsz-normal-*.woff2'],
        // AI files are big and optional; they're cached separately once downloaded.
        globIgnores: ['ort/**', 'models/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
});
