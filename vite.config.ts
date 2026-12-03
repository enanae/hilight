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
  // The only lazy chunks are the word analysers, which have nothing to
  // preload, so the 0.5 kB modulepreload polyfill is left out.
  build: { sourcemap: true, modulePreload: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
