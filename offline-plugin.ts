/**
 * Build step for offline use: lists the files the build emitted that the app
 * needs to open (the page, scripts, styles, manifest and icons), and writes
 * the service worker (src/service-worker.js) with that list and a cache name
 * derived from the files' contents. A build that changes any listed file
 * gives a new worker with a new cache; an identical build gives the same one.
 */
import type { Plugin } from 'vite';

/** Prefix of the worker's caches. The analyser files are in 'hilight-word-data', which this must not match. */
export const APP_CACHE_PREFIX = 'hilight-app-';

const WORKER_SOURCE = 'src/service-worker.js';
const WORKER_FILE = 'sw.js';

/**
 * The files the worker stores at install, sorted: the page, scripts,
 * styles and the book font (about 0.8 MB, so books look the same offline),
 * and from `public/` the manifest and icons. Not the analyser WASM
 * files (12 to 38 MB, optional, stored by the page itself), not the tables of
 * word forms in public/forms/ (about 1 MB per language, fetched and kept by
 * the page, see src/forms/download.ts), not source maps, not the test epub,
 * not the worker itself.
 */
export function precacheFiles(bundleFiles: string[], publicFiles: string[] = []): string[] {
  const shell = bundleFiles.filter((name) => /\.(html|js|css|woff2)$/.test(name) && name !== WORKER_FILE);
  const extras = publicFiles.filter((name) => /\.(webmanifest|svg|png|ico)$/.test(name));
  return [...new Set([...shell, ...extras])].sort();
}

/** The cache name for these files: the prefix and a hash of each file's name and contents, in order. */
export async function cacheName(files: [name: string, contents: string | Uint8Array][], worker: string): Promise<string> {
  const encoder = new TextEncoder();
  const parts = [encoder.encode(worker), ...files.flatMap(([name, contents]) => [encoder.encode(`\0${name}\0`), typeof contents === 'string' ? encoder.encode(contents) : contents])];
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', joined));
  const hex = [...digest.slice(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return APP_CACHE_PREFIX + hex;
}

/** The worker source with the cache name and file list filled in. */
export function fillWorker(source: string, cache: string, files: string[]): string {
  const values: [placeholder: string, value: unknown][] = [
    ["'__CACHE_NAME__'", cache],
    ["'__CACHE_PREFIX__'", APP_CACHE_PREFIX],
    ['[/* __FILES__ */]', files],
  ];
  return values.reduce((filled, [placeholder, value]) => {
    if (!filled.includes(placeholder)) throw new Error(`${WORKER_SOURCE}: the placeholder ${placeholder} is missing`);
    return filled.replace(placeholder, JSON.stringify(value));
  }, source);
}

/** Emits sw.js at the root of the build. Build only: the dev server registers no worker. */
export function offline(): Plugin {
  let root = '';
  let publicDir = '';
  return {
    name: 'hilight-offline',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      publicDir = config.publicDir;
    },
    generateBundle: {
      // After Vite has added index.html to the bundle.
      order: 'post',
      async handler(_options, bundle) {
        const contents = new Map<string, string | Uint8Array>();
        for (const [name, item] of Object.entries(bundle)) contents.set(name, item.type === 'chunk' ? item.code : item.source);
        const publicFiles = publicDir ? await this.fs.readdir(publicDir) : [];
        const files = precacheFiles([...contents.keys()], publicFiles);
        if (!files.includes('index.html')) throw new Error('offline plugin: index.html is not in the bundle');
        for (const name of files) {
          if (!contents.has(name)) contents.set(name, await this.fs.readFile(`${publicDir}/${name}`));
        }
        const source = await this.fs.readFile(`${root}/${WORKER_SOURCE}`, { encoding: 'utf8' });
        const cache = await cacheName(
          files.map((name) => [name, contents.get(name) ?? '']),
          source,
        );
        this.emitFile({ type: 'asset', fileName: WORKER_FILE, source: fillWorker(source, cache, files) });
      },
    },
  };
}
