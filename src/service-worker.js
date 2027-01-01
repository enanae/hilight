/**
 * The service worker: keeps the app's own files, so that the app opens
 * without a network. Not bundled with the app: offline-plugin.ts fills in the
 * cache name and the file list at build time and emits it as sw.js.
 *
 * - Install: store every listed file in this version's cache. A file whose name carries a hash of its content
 *   (assets/…-a1b2c3d4.js) is the same file in any version that names it, so it is copied from an earlier version's
 *   cache on this device rather than downloaded again: an update then downloads only what changed (capacity, 17 Dec:
 *   every update downloaded the whole app, about 2 MB, for each returning reader). The new worker
 *   then waits until no page uses the old one (all hilight tabs closed), so a
 *   running page never gets files of another version, or until the reader
 *   chooses "Reload to update" (see app/service-worker.ts), which sends
 *   'skip-waiting'.
 * - Activate: delete the caches of earlier versions, except the last one that started well on this device, so that
 *   a version that cannot start leaves a way back (docs/keeping-words-safe.md, threat 1). A page tells the worker
 *   once it has started ('started'); the safe start screen in index.html asks whether there is an earlier version
 *   ('previous-version') and asks to use it ('use-previous'), which serves that version's files until the next
 *   version takes over.
 * - Fetch: the page itself and the listed files come from the cache, falling
 *   back to the network. The language data files the page fetches by a fixed
 *   name (DATA_FILES: word families, grammar tables, compound lists, word
 *   lists, counting words, the starter books' definitions) come from the network while there is one, and a copy is kept in
 *   DATA_CACHE for when there is not (the Family tab and the grammar tables
 *   were missing offline once the browser's own short cache had let them go,
 *   17 Dec 2026). Everything else (the analyser files and the tables of word
 *   forms, which the page stores in caches of its own; dictionaries; fonts)
 *   is left to the browser.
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
/**
 * Of LATER, the lists of each language (usual senses, grammar words, expressions, own definitions), by language code.
 * A language's lists are stored together once a page says a book in it is on the shelf ('keep'), those not used yet
 * too, so that a word looked up for the first time offline still has what the app itself knows of it.
 */
const LANGUAGE_FILES = {/* __LANGUAGE_FILES__ */};
/** Of LATER, the files that cannot be loaded without others of LATER, and which those are. */
const NEEDED_WITH = {/* __NEEDED_WITH__ */};

/**
 * Where the language data files are kept for offline use. Not one version's cache: the files keep their names from
 * version to version, and a reader offline after an update still needs the copies the last version used.
 */
const DATA_CACHE = 'hilight-data-files';
/** The language data files, by path relative to this file. Each new version of one replaces the kept copy. */
const DATA_FILES = /^(counting\/[\w-]+\.txt\.gz|families\/[\w-]+\.json\.gz|forms\/(paradigms|compounds)\.[\w-]+\.txt\.gz|starters\/definitions-[\w-]+\.txt\.gz|words\/[\w-]+\.txt\.gz)$/;

/** Where the worker keeps which versions started well on this device, and the one to use instead of this one. */
const STATE = 'hilight-versions';

const SCOPE = new URL('./', self.location.href);
const STATE_KEY = new URL('versions.json', SCOPE).href;
/** The languages whose lists are kept on this device, from version to version. */
const LANGUAGES_KEY = new URL('languages.json', SCOPE).href;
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
  const earlier = await earlierCaches();
  const languages = await keptLanguages();
  // Before a page has said which languages are read here (an update from a version that did not ask), a language's
  // lists are kept as any other file: those the last version had.
  const lists = new Set(languages ? Object.values(LANGUAGE_FILES).flat() : []);
  const read = new Set(listsOf(languages ?? []));
  const usedNow = LATER.filter((file) => used.has(baseName(file)));
  // With what they need, which the last version may not have had: Korean and Japanese had a new file each in 2.5.0, and
  // without it their packs did not work offline after the update (26 Dec 2026).
  const needed = new Set(usedNow.flatMap((file) => [file, ...(NEEDED_WITH[file] ?? [])]));
  const wanted = (file) => !LATER.includes(file) || (lists.has(file) ? read : needed).has(file);
  await Promise.all(FILES.filter(wanted).map((file) => storeFile(cache, earlier, file)));
  // Removed while the files were stored (a page of the running version cleaning up as it started): this version
  // would take over with none of them. Failing the install leaves the running version in place until the next try.
  if (!(await caches.keys()).includes(CACHE)) throw new Error(`${CACHE} was removed during the install`);
}

/** Stores one of FILES: an earlier version's copy when it is the same file, else downloaded. */
async function storeFile(cache, earlier, file) {
  const url = new URL(file, SCOPE).href;
  if (!HASHED.test(file)) return store(cache, url, 'reload');
  if (!(await copyFrom(earlier, cache, url))) await store(cache, url, 'default');
}

/** The files with these languages' lists. */
function listsOf(languages) {
  return languages.flatMap((language) => (Object.hasOwn(LANGUAGE_FILES, language) ? LANGUAGE_FILES[language] : []));
}

/** The languages whose lists are kept, or null when no page has said yet. */
async function keptLanguages() {
  try {
    const hit = await (await caches.open(STATE)).match(LANGUAGES_KEY);
    const languages = hit ? await hit.json() : null;
    return Array.isArray(languages) ? languages : null;
  } catch {
    return null;
  }
}

/**
 * What a page asks to have offline: the lists of the languages of the books on the shelf, and the files of LATER it
 * loaded itself, `urls`. On a first visit it loads some before this worker controls it, which so never sees them.
 */
async function keep(languages, urls) {
  const known = (await keptLanguages()) ?? [];
  const added = languages.filter((language) => !known.includes(language));
  if (added.length > 0) await (await caches.open(STATE)).put(LANGUAGES_KEY, new Response(JSON.stringify([...known, ...added])));
  const cache = await caches.open(CACHE);
  const asked = new Set(urls);
  const wanted = new Set([...listsOf(languages), ...LATER.filter((file) => asked.has(new URL(file, SCOPE).href))]);
  const earlier = await earlierCaches();
  // One that cannot be fetched now is left for the next time a page asks.
  await Promise.all(
    [...wanted].map(async (file) => {
      if (!(await cache.match(new URL(file, SCOPE).href))) await storeFile(cache, earlier, file).catch(() => undefined);
    }),
  );
}

/** A file named by its content: Vite's assets, with an 8-character hash before the extension. */
const HASHED = /^assets\/.+-[\w-]{8}\.\w+$/;

/** The caches of earlier versions of the app on this device, unreadable ones left out. */
async function earlierCaches() {
  const names = (await caches.keys().catch(() => [])).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  return (await Promise.all(names.map((name) => caches.open(name).catch(() => null)))).filter(Boolean);
}

/**
 * Puts an earlier version's copy of this file in `cache`; false when none holds it or it cannot be read, so that the
 * file is downloaded instead: a copy whose body cannot be read failed the whole install, at every update.
 */
async function copyFrom(earlier, cache, url) {
  for (const old of earlier) {
    const hit = await old.match(url).catch(() => undefined);
    if (!hit?.ok) continue;
    try {
      await cache.put(url, hit);
      return true;
    } catch {
      // Read on in the next earlier version, else download it.
    }
  }
  return false;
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

/**
 * `mode` 'reload' goes past the HTTP cache, so that a stale copy of a file whose name stays the same across versions
 * (the page, the manifest, icons) is not stored for good. A file named by its content cannot be stale, so it takes
 * 'default': on a first visit the browser already holds the copy the page just loaded, and it is not downloaded twice.
 */
async function store(cache, url, mode) {
  const response = await fetch(url, { cache: mode });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  // A browser refuses a redirected response as the answer to a navigation.
  await cache.put(url, response.redirected ? new Response(await response.blob(), { headers: response.headers }) : response);
}

/**
 * { good, previous, pinned }: `good` the last version (cache name) a page started well with, `previous` the one good
 * before it, `pinned` the version to serve in place of this one, after the reader chose it on the safe start screen.
 */
async function readState() {
  try {
    const hit = await (await caches.open(STATE)).match(STATE_KEY);
    const state = hit ? await hit.json() : null;
    return state && typeof state === 'object' ? state : {};
  } catch {
    return {};
  }
}

async function writeState(state) {
  await (await caches.open(STATE)).put(STATE_KEY, new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json' } }));
  pinned = state.pinned ?? null;
}

/** The version served in place of this one, or null; read once as the worker starts, kept in step by writeState. */
let pinned = null;
const stateRead = readState().then((state) => {
  pinned = state.pinned ?? null;
});

/** The version to go back to: the last one that started well, if not this one, else the one before it; null if none is kept. */
async function earlierVersion() {
  const state = await readState();
  const earlier = state.good && state.good !== CACHE ? state.good : state.previous;
  return earlier && earlier !== CACHE && (await caches.has(earlier)) ? earlier : null;
}

/** The app's caches other than this version's and those in `keep` go. */
async function dropCachesBut(keep) {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== CACHE && !keep.includes(name)) await caches.delete(name);
  }
}

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  const reply = (answer) => event.ports?.[0]?.postMessage(answer);
  if (type === 'skip-waiting') self.skipWaiting();
  else if (type === 'started') event.waitUntil(started());
  else if (type === 'keep') event.waitUntil(keep(event.data.languages, event.data.urls));
  else if (type === 'previous-version') event.waitUntil(earlierVersion().then((earlier) => reply({ available: earlier !== null })));
  else if (type === 'use-previous') {
    event.waitUntil(
      (async () => {
        const earlier = await earlierVersion();
        if (earlier) await writeState({ ...(await readState()), pinned: earlier });
        reply({ pinned: earlier });
      })(),
    );
  }
});

/** A page of this version started: it is the version to go back to from now on, and the one good before it is kept. */
async function started() {
  await stateRead;
  // A page of an earlier version, served in this one's place, proves nothing about this one.
  if (pinned) return;
  const state = await readState();
  if (state.good !== CACHE) await writeState({ good: CACHE, previous: state.good ?? null });
  // A newer version installing or waiting has its cache among those that would go: removed, that version took over
  // later with no files, and the app no longer opened offline (17 Dec 2026: a reload while an update waited). Its own
  // activation removes the old caches instead.
  if (self.registration?.installing || self.registration?.waiting) return;
  const { previous } = await readState();
  await dropCachesBut(previous ? [previous] : []);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Only the app's own caches; the analyser files are in another one. The last version that started well stays,
      // and so does the one before it, until this one has started (see started). A version chosen in place of the
      // last one is not used past it.
      const state = await readState();
      await dropCachesBut([state.good, state.previous].filter(Boolean));
      if (state.pinned) await writeState({ ...state, pinned: null });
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
    if (url.href === SCOPE.href || url.href === PAGE) event.respondWith(stateRead.then(() => fromPinned(PAGE) ?? fromCache(PAGE, event)));
    return;
  }
  // The earlier version the reader chose: its own files, which this version's list does not name.
  if (pinned && url.href.startsWith(SCOPE.href)) {
    event.respondWith(fromPinned(url.href) ?? fetch(request));
    return;
  }
  if (STORED.has(url.href)) event.respondWith(fromCache(url.href, event));
  else if (url.href.startsWith(SCOPE.href) && DATA_FILES.test(url.href.slice(SCOPE.href.length))) event.respondWith(dataFile(url.href, event));
});

/**
 * Keep a copy of an answer on its way to the page. The worker says that it is still working: the browser may stop one
 * that has answered, and a large file (word families, 1 MB and more) was then not there offline.
 */
function keepCopy(event, cacheName, key, response) {
  const copy = response.clone();
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.put(key, copy))
      .catch(() => undefined),
  );
}

/** How long a language data file is waited for when a copy is kept, ms: a connection that is there and brings nothing. */
const NEWER_DATA_WAIT_MS = 3000;

/** A language data file: from the network, keeping a copy; the kept copy when the network fails or takes long. */
async function dataFile(key, event) {
  const newest = fetch(event.request).then((response) => {
    if (response.ok) keepCopy(event, DATA_CACHE, key, response);
    return response;
  });
  // Still under way when the kept copy is given: it replaces that copy for the next time.
  event.waitUntil(newest.catch(() => undefined));
  const waited = new Promise((resolve) => setTimeout(resolve, NEWER_DATA_WAIT_MS));
  const inTime = await Promise.race([newest, waited]).catch(() => undefined);
  if (inTime) return inTime;
  const kept = await caches
    .open(DATA_CACHE)
    .then((cache) => cache.match(key))
    .catch(() => undefined);
  return kept ?? newest;
}

/** The earlier version's copy of this file, or null when none was chosen; a file it does not hold comes from the network. */
function fromPinned(key) {
  if (!pinned) return null;
  const from = pinned;
  return caches
    .open(from)
    .then((cache) => cache.match(key))
    .catch(() => undefined)
    .then((hit) => hit ?? fetch(key));
}

async function fromCache(key, event) {
  // A cache the browser refuses to read is skipped, so the page still loads online.
  const hit = await caches
    .open(CACHE)
    .then((cache) => cache.match(key))
    .catch(() => undefined);
  if (hit) return hit;
  const response = await fetch(event.request);
  // A file of LATER the page asks for: kept from now on, for offline use.
  if (response.ok && LATER_URLS.has(key)) keepCopy(event, CACHE, key, response);
  return response;
}
