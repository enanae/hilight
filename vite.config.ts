import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { csp } from './csp-plugin.ts';
import { offline } from './offline-plugin.ts';
import { paddedWasm } from './padded-wasm-plugin.ts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: '/hilight/',
  // offline() writes the service worker; see offline-plugin.ts. csp() puts the Content Security Policy in the page; see csp-plugin.ts.
  // paddedWasm() builds WebAssembly imported with ?padded-url with its largest functions padded; see padded-wasm-plugin.ts.
  plugins: [paddedWasm(), preact(), offline(), csp()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // A lazy chunk's own imports are fetched with it, not one after another (the reading app comes after the start
  // page, main.tsx). Every browser HiLight supports has modulepreload, so the 0.5 kB polyfill is left out.
  // license: the licences of the npm packages in the bundle, written beside the hand-kept ones (public/licences/README.txt).
  // assetsInlineLimit: pdf.js's character maps stay files of their own, fetched only by a PDF that needs one
  // (src/import/convert.ts), not written into the code as text. The sound clips too: written in, they were 6 kB of the
  // start page's first download, fetched now when sounds are first played (launch checklist 4.7).
  build: {
    sourcemap: true,
    modulePreload: { polyfill: false },
    license: { fileName: 'licences/packages.md' },
    assetsInlineLimit: (file: string) => (file.endsWith('.bcmap') || file.endsWith('.mp3') ? false : undefined),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
