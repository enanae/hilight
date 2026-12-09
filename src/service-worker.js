/**
 * The service worker: keeps the app's own files, so that the app opens
 * without a network. Not bundled with the app: offline-plugin.ts fills in the
 * cache name and the file list at build time and emits it as sw.js.
 *
 * - Install: store every listed file in this version's cache. The new worker
 *   then waits until no page uses the old one (all hilight tabs closed), so a
 *   running page never gets files of another version, or until the reader
 *   chooses "Reload to update" (see app/service-worker.ts), which sends
 *   'skip-waiting'.
 * - Activate: delete the caches of earlier versions.
 * - Fetch: the page itself and the listed files come from the cache, falling
 *   back to the network. Everything else (the analyser files and the tables
 *   of word forms, which the page stores in caches of its own; dictionaries;
 *   fonts) is left to the browser.
 */
const CACHE = '__CACHE_NAME__';
const PREFIX = '__CACHE_PREFIX__';
/** Paths relative to this file. */
const FILES = [/* __FILES__ */];
/**
 * Of FILES, those only some readers need (another language's analyser and word lists, other scripts' fonts, the
 * translation engine): stored the first time the page asks for one, not at install, so that a first visit does not
 * spend a slow line on them while the reader starts reading (felt speed, 9 Dec). At an update, those the last
 * version had stored are stored again at install, so a reader who used one keeps it offline.
 */
const LATER = [/* __LATER__ */];

const SCOPE = new URL('./', self.location.href);
const PAGE = new URL('index.html', SCOPE).href;
const STORED = new Set(FILES.map((file) => new URL(file, SCOPE).href));
const LATER_URLS = new Set(LATER.map((file) => new URL(file, SCOPE).href));

/** A file's name without its content hash: "assets/hanzi-table.js" for "assets/hanzi-table-CYrkn6NR.js". */
function baseName(path) {
  return path.replace(/-[\w-]{8}(\.\w+)$/, '$1');
}

self.addEventListener('install', (event) => {
  event.waitUntil(storeFiles());
});

async function storeFiles() {
  const cache = await caches.open(CACHE);
  const used = await usedBefore();
  await Promise.all(FILES.filter((file) => !LATER.includes(file) || used.has(baseName(file))).map((file) => store(cache, new URL(file, SCOPE).href)));
}

/** The base names of the files of LATER that an earlier version of the app had stored, because the page used them. */
async function usedBefore() {
  const used = new Set();
  const later = new Set(LATER.map(baseName));
  for (const name of await caches.keys().catch(() => [])) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const old = await caches.open(name);
    for (const request of await old.keys()) {
      const base = baseName(new URL(request.url).href.slice(SCOPE.href.length));
      if (later.has(base)) used.add(base);
    }
  }
  return used;
}

async function store(cache, url) {
  // Past the HTTP cache, so that a stale copy is not stored for good.
  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  // A browser refuses a redirected response as the answer to a navigation.
  await cache.put(url, response.redirected ? new Response(await response.blob(), { headers: response.headers }) : response);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Only this worker's own caches; the analyser files are in another one.
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      }
      // Pages opened before the first install are of this same version.
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (request.mode === 'navigate') {
    if (url.href === SCOPE.href || url.href === PAGE) event.respondWith(fromCache(PAGE, request));
    return;
  }
  if (STORED.has(url.href)) event.respondWith(fromCache(url.href, request));
});

async function fromCache(key, request) {
  // A cache the browser refuses to read is skipped, so the page still loads online.
  const hit = await caches
    .open(CACHE)
    .then((cache) => cache.match(key))
    .catch(() => undefined);
  if (hit) return hit;
  const response = await fetch(request);
  // A file of LATER the page asks for: kept from now on, for offline use.
  if (response.ok && LATER_URLS.has(key)) {
    const copy = response.clone();
    void caches
      .open(CACHE)
      .then((cache) => cache.put(key, copy))
      .catch(() => undefined);
  }
  return response;
}
