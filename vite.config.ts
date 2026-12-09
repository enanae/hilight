import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { csp } from './csp-plugin';
import { offline } from './offline-plugin';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: '/hilight/',
  // offline() writes the service worker; see offline-plugin.ts. csp() puts the Content Security Policy in the page; see csp-plugin.ts.
  plugins: [preact(), offline(), csp()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // A lazy chunk's own imports are fetched with it, not one after another (the reading app comes after the start
  // page, main.tsx). Every browser HiLight supports has modulepreload, so the 0.5 kB polyfill is left out.
  build: { sourcemap: true, modulePreload: { polyfill: false } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
