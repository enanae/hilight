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
 * styles, the book font (about 0.8 MB, so books look the same offline), the
 * sound clips (fetched when first played, not written into the first script),
 * and from `public/` the manifest and icons. Not the analyser WASM
 * files (12 to 38 MB, optional, stored by the page itself), not the tables of
 * word forms in public/forms/ (about 1 MB per language, fetched and kept by
 * the page, see src/forms/download.ts), not source maps, not the test epub,
 * not the worker itself.
 */
export function precacheFiles(bundleFiles: string[], publicFiles: string[] = []): string[] {
  const shell = bundleFiles.filter((name) => /\.(html|m?js|css|woff2|mp3)$/.test(name) && name !== WORKER_FILE);
  // Not preview.png: the picture for link previews, which the app never shows.
  const extras = publicFiles.filter((name) => /\.(webmanifest|svg|png|ico)$/.test(name) && name !== 'preview.png');
  return [...new Set([...shell, ...extras])].sort();
}

/**
 * Of the files kept for offline use, those only some readers need, stored by the worker when first used rather than
 * at install: other languages' analysers and word lists (Chinese, Japanese, Korean, Vietnamese), the translation
 * engine, each language's fixed expressions, the readers for PDFs and Kindle books, the book font's Cyrillic, Greek and Vietnamese letters, and the book faces of other scripts (only the slices
 * a book's characters need). A first visit on a slow line then downloads
 * about half as much in the background while the reader starts reading (felt speed, 9 Dec).
 * The lists of each language (languageFiles) are left for later too: they are told by what they hold, not by name.
 */
const LATER = /^assets\/(pdf-|pdf\.worker|convert-|mobi-|expressions-|hanzi-table|simplified|vietnamese-(words-list|describing-words)|chinese|japanese|korean|lindera|kiwi|sudachi|ipadic\.worker|cedict\.worker|bergamot|voice\.worker)|^assets\/literata-(cyrillic|greek|vietnamese)|^assets\/(noto-serif-(kr|sc|tc)|zen-old-mincho|scheherazade-new|eczar|noto-sans-thai-looped)-|^assets\/(ko|ja|zh|ar|hi|th)-[\w-]+\.css$/;

/**
 * `imports`: each script's static imports, as the bundle names them. A file that a script stored at install imports
 * statically is stored at install too: the page cannot load that script without it. Otherwise a file the shell needs
 * on a first visit, fetched before the worker controlled the page and so never stored, made the book fail to open
 * offline (storage:offlineReload, 14 Dec: the sentence translator imports the simplified-Chinese table).
 *
 * `languageLists`: the files that hold one language's lists (languageFiles), left for later whatever their name.
 */
export function laterFiles(files: string[], imports: ReadonlyMap<string, readonly string[]> = new Map(), languageLists: Iterable<string> = []): string[] {
  const lists = new Set(languageLists);
  const later = new Set(files.filter((name) => LATER.test(name) || lists.has(name)));
  const needed = importedBy(files.filter((name) => !later.has(name)), imports);
  return files.filter((name) => later.has(name) && !needed.has(name));
}

/** Every file that these import statically, themselves or through another. */
function importedBy(files: readonly string[], imports: ReadonlyMap<string, readonly string[]>): Set<string> {
  const found = new Set<string>();
  const visit = (name: string) => {
    for (const imported of imports.get(name) ?? []) {
      if (found.has(imported)) continue;
      found.add(imported);
      visit(imported);
    }
  };
  files.forEach(visit);
  return found;
}

/**
 * For each file of `later`, the other files of `later` it cannot be loaded without: those it imports statically, itself
 * or through another. A new version may have split off a part that the version before did not have.
 */
export function neededWith(later: readonly string[], imports: ReadonlyMap<string, readonly string[]>): Record<string, string[]> {
  const isLater = new Set(later);
  const needs: Record<string, string[]> = {};
  for (const name of later) {
    const needed = [...importedBy([name], imports)].filter((file) => file !== name && isLater.has(file));
    if (needed.length > 0) needs[name] = needed.sort();
  }
  return needs;
}

/** The language a list is for, by its file's name: "da" for glosses-da-own.txt, "zh" for zh-characters.txt. */
const LIST_LANGUAGE = /(?:^|-)([a-z]{2})(?=[-.])/;
/** Lists whose names do not say their language. */
const NAMED_OTHERWISE: Readonly<Record<string, string>> = { 'hindi-nukta.txt': 'hi' };

/** The language of a list the app reads as text ("…/glosses/glosses-da.txt?raw"), or null for any other module. */
function languageOfList(moduleId: string): string | null {
  const file = moduleId.match(/([^/]+\.txt)\?raw$/)?.[1];
  if (!file) return null;
  return NAMED_OTHERWISE[file] ?? file.match(LIST_LANGUAGE)?.[1] ?? null;
}

/**
 * The files that hold nothing but one language's lists (its usual senses, grammar words, expressions, own
 * definitions), by language. A reader of Danish needs the Danish ones only: every reader downloaded those of all 21
 * languages after a first visit, about 1 MB of the 2.3 MB (check for needless work, 22 Dec 2026). The worker keeps a
 * whole language once a book in it is on the shelf, so that the lists not used yet are there offline too.
 */
export function languageFiles(modules: ReadonlyMap<string, readonly string[]>): Record<string, string[]> {
  const byLanguage: Record<string, string[]> = {};
  for (const [name, ids] of modules) {
    const languages = new Set(ids.map(languageOfList));
    const [language] = languages;
    if (languages.size === 1 && language) (byLanguage[language] ??= []).push(name);
  }
  return byLanguage;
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
export function fillWorker(source: string, cache: string, files: string[], later: string[] = laterFiles(files), languages: Record<string, string[]> = {}, needs: Record<string, string[]> = {}): string {
  const values: [placeholder: string, value: unknown][] = [
    ["'__CACHE_NAME__'", cache],
    ["'__CACHE_PREFIX__'", APP_CACHE_PREFIX],
    ['[/* __FILES__ */]', files],
  ];
  // Optional: a worker written before files were stored on first use (the emergency worker in the recovery note)
  // stores every file at install.
  const optional: [placeholder: string, value: unknown][] = [
    ['[/* __LATER__ */]', later],
    ['{/* __LANGUAGE_FILES__ */}', languages],
    ['{/* __NEEDED_WITH__ */}', needs],
  ];
  const withOptional = optional.reduce((filled, [placeholder, value]) => filled.replace(placeholder, JSON.stringify(value)), source);
  return values.reduce((filled, [placeholder, value]) => {
    if (!filled.includes(placeholder)) throw new Error(`${WORKER_SOURCE}: the placeholder ${placeholder} is missing`);
    return filled.replace(placeholder, JSON.stringify(value));
  }, withOptional);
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
        const imports = new Map<string, readonly string[]>();
        const modules = new Map<string, readonly string[]>();
        for (const [name, item] of Object.entries(bundle)) {
          contents.set(name, item.type === 'chunk' ? item.code : item.source);
          if (item.type !== 'chunk') continue;
          imports.set(name, item.imports);
          modules.set(name, item.moduleIds);
        }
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
        const languages = languageFiles(modules);
        const later = laterFiles(files, imports, Object.values(languages).flat());
        this.emitFile({ type: 'asset', fileName: WORKER_FILE, source: fillWorker(source, cache, files, later, languages, neededWith(later, imports)) });
      },
    },
  };
}
