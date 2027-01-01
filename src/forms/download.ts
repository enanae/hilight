/**
 * The form tables' files (public/forms/, listed in its tables.json): fetched
 * when a book in their language opens, kept in a cache of their own
 * ('hilight-form-tables', not the service worker's and not the analysers'),
 * so they are fetched once and work offline afterwards.
 *
 * The files are gzipped and decompressed here (DecompressionStream), so they
 * travel and are stored compressed whatever the server does; a file a server
 * has already decompressed is recognised by its first bytes and read as it is.
 *
 * The files are fetched, checked and stored as every download is
 * (downloads/file-store.ts). Each file's URL carries its
 * hash (?v=), so a table rebuilt later is a new entry and the old one is
 * deleted once the new one is stored.
 */

import { downloadFailed } from '../downloads/download-failure';
import type { ExpectedFile } from '../downloads/fetch-checked';
import { browserAccess, fileStoresIn, type DownloadProgress, type FileAccess } from '../downloads/file-store';
import { gunzipText, siteFolder } from '../downloads/site-lists';
import { inTime } from '../in-time';

export const FORMS_CACHE = 'hilight-form-tables';

export interface TableFile {
  path: string;
  bytes: number;
  /** The first 16 hex digits of the file's SHA-256. */
  sha256: string;
  forms: number;
  pairs: number;
  lemmas: number;
  source: string;
  licence: string;
  licenceUrl: string;
  /** The credit line shown in Settings (from NOTICE.txt). */
  credit: string;
  /** What was changed from the source, shown in Settings (from NOTICE.txt). */
  changes: string;
}

export interface FormsManifest {
  format: number;
  built: string;
  notice: string;
  languages: Record<string, { files: TableFile[] }>;
}

export interface FormsStorage extends FileAccess {
  /** Gzip bytes to text. */
  gunzip(bytes: Uint8Array): Promise<string>;
  /** The folder of the tables, ending in "/". */
  base: string;
}

export function defaultStorage(): FormsStorage {
  return {
    ...browserAccess(FORMS_CACHE),
    gunzip: gunzipText,
    base: siteFolder('forms'),
  };
}

const fileUrl = (storage: FormsStorage, file: TableFile) => `${storage.base}${file.path}?v=${file.sha256}`;
const manifestUrl = (storage: FormsStorage) => `${storage.base}tables.json`;
/**
 * The list that versions up to 2.5 read. They ask for the newest one at every start, also in the days after a new
 * version came out, so it names no language that got its table later (tools/forms-index.mjs): 2.5.0 found the English
 * table and joined "is", marked Known, and "are", marked Learning, which app/first-table.ts keeps apart. A device
 * without a connection just after the update has only this one.
 */
const listUpTo2_5Url = (storage: FormsStorage) => `${storage.base}index.json`;

function isManifest(value: unknown): value is FormsManifest {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Partial<FormsManifest>;
  return m.format === 1 && typeof m.languages === 'object' && m.languages !== null;
}

/** How long a kept list of tables waits for the server's, ms: on a slow connection the words' levels waited for it. */
const NEWER_LIST_WAIT_MS = 2000;

/**
 * The list of tables: from the server (and then kept), else the copy kept
 * last time, also when the server takes long; null when neither is there
 * (offline before the first download, or a build without tables).
 */
export async function readManifest(storage: FormsStorage): Promise<FormsManifest | null> {
  const newest = serversManifest(storage);
  const inGoodTime = await inTime(newest, NEWER_LIST_WAIT_MS);
  return inGoodTime ?? (await keptManifest(storage)) ?? newest;
}

async function serversManifest(storage: FormsStorage): Promise<FormsManifest | null> {
  const url = manifestUrl(storage);
  try {
    const response = await storage.fetch(url, { cache: 'no-cache' });
    if (!response.ok) return null;
    const text = await response.text();
    const parsed: unknown = JSON.parse(text);
    if (!isManifest(parsed)) return null;
    try {
      await (await storage.open())?.put(url, new Response(text, { headers: { 'Content-Type': 'application/json' } }));
    } catch {
      // Not kept: read from the server again next time.
    }
    return parsed;
  } catch {
    // Offline or unreadable.
    return null;
  }
}

async function keptManifest(storage: FormsStorage): Promise<FormsManifest | null> {
  try {
    const cache = await storage.open();
    const kept = (await cache?.match(manifestUrl(storage))) ?? (await cache?.match(listUpTo2_5Url(storage)));
    const parsed: unknown = kept ? JSON.parse(await kept.text()) : null;
    return isManifest(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** The manifest's files for a language (primary subtag), or null. */
export function filesFor(manifest: FormsManifest | null, language: string): TableFile[] | null {
  const files = manifest?.languages[language]?.files;
  return Array.isArray(files) && files.length > 0 ? files : null;
}

/** The store of the tables' files: the browser's, or a test's own. */
const storeIn = fileStoresIn(FORMS_CACHE, downloadFailed('tables of word forms'));

const expected = (storage: FormsStorage, file: TableFile): ExpectedFile => ({ url: fileUrl(storage, file), size: file.bytes, sha256: file.sha256, gzipped: true });

/**
 * A language's table files as text, in the manifest's order: from the cache,
 * else downloaded (when `download`) and stored. Null when they are not stored
 * and may not be downloaded. A failed download throws.
 */
export async function loadTableTexts(storage: FormsStorage, files: TableFile[], options: { download: boolean }): Promise<string[] | null> {
  const all = await loadTableBytes(storage, files, options);
  return all && Promise.all(all.map((bytes) => storage.gunzip(bytes)));
}

/** As loadTableTexts, but the files' bytes as stored (gzip), for reading them in a worker (index-aside.ts). `signal`: the table was removed, and nothing is stored any more. */
export async function loadTableBytes(storage: FormsStorage, files: TableFile[], { download, signal, progress }: { download: boolean; signal?: AbortSignal; progress?: DownloadProgress }): Promise<Uint8Array[] | null> {
  const store = storeIn(storage);
  const wanted = files.map((file) => expected(storage, file));
  if (!download && (await store.storedOf(wanted)).size < wanted.length) return null;
  const bytes = await store.fetchFiles(wanted, progress, signal, wanted.length);
  const urls = new Set(wanted.map((file) => file.url));
  await store.remove((await storedVersions(storage, files)).filter((url) => !urls.has(url)));
  return bytes.map((file) => new Uint8Array(file));
}

/** Download a language's table files and keep them, for later: nothing is read from them now. */
export async function downloadTables(storage: FormsStorage, files: TableFile[], progress: DownloadProgress, signal: AbortSignal): Promise<void> {
  await storeIn(storage).download(files.map((file) => expected(storage, file)), progress, signal);
}

/** The addresses of every version of these files that is stored on this device. */
async function storedVersions(storage: FormsStorage, files: TableFile[]): Promise<string[]> {
  try {
    const paths = new Set(files.map((file) => `${storage.base}${file.path}`));
    const stored = (await (await storage.open())?.keys()) ?? [];
    return stored.map((request) => request.url).filter((url) => paths.has(url.split('?')[0]!));
  } catch {
    return [];
  }
}

/** Bytes stored on this device for a language's files (any version), 0 when none. */
export async function storedBytes(storage: FormsStorage, files: TableFile[]): Promise<number> {
  try {
    const cache = await storage.open();
    let total = 0;
    for (const url of await storedVersions(storage, files)) total += (await (await cache?.match(url))?.arrayBuffer())?.byteLength ?? 0;
    return total;
  } catch {
    return 0;
  }
}

/** Delete every stored version of a language's files, and stop their download. */
export async function removeTableFiles(storage: FormsStorage, files: TableFile[]): Promise<void> {
  await storeIn(storage).remove([...files.map((file) => fileUrl(storage, file)), ...(await storedVersions(storage, files))]);
}
