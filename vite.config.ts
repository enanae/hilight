import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { buildNameInPage } from './build-name-plugin.ts';
import { csp } from './csp-plugin.ts';
import { offline } from './offline-plugin.ts';
import { smallPage } from './small-page-plugin.ts';
import { splittingCodeInPage } from './splitting-code-plugin.ts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: '/hilight/',
  // Each changes the built page or lists the built files, so in this order: the page made smaller (small-page-plugin.ts), the build's name in it
  // (build-name-plugin.ts), the hash of the code that splits text into words (splitting-code-plugin.ts), its Content Security Policy (csp-plugin.ts), then the service worker with the list of files (offline-plugin.ts).
  plugins: [preact(), smallPage(), buildNameInPage(), splittingCodeInPage(), csp(), offline()],
  // __DEV_COMMIT__: set only when the dev site is built (docs/dev-site.md).
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __DEV_COMMIT__: JSON.stringify(process.env.HILIGHT_DEV_COMMIT ?? '') },
  // A lazy chunk's own imports are fetched with it, not one after another (the reading app comes after the start
  // page, main.tsx). Every browser HiLight supports has modulepreload, so the 0.5 kB polyfill is left out.
  // chunkImportMap: scripts name each other by names that stay, and a map in the page says which file each is now. An
  // update then downloads only the scripts that changed: 139 kB, not 627, for one changed sentence (23 Dec 2026).
  // license: the licences of the npm packages in the bundle, written beside the hand-kept ones (public/licences/README.txt).
  // assetsInlineLimit: pdf.js's character maps stay files of their own, fetched only by a PDF that needs one
  // (src/import/convert.ts), not written into the code as text. The sound clips too: written in, they were 6 kB of the
  // start page's first download, fetched now when sounds are first played (launch checklist 4.7).
  build: {
    sourcemap: true,
    modulePreload: { polyfill: false },
    chunkImportMap: true,
    license: { fileName: 'licences/packages.md' },
    assetsInlineLimit: (file: string) => (file.endsWith('.bcmap') || file.endsWith('.mp3') ? false : undefined),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
