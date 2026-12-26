/**
 * The form tables' files (public/forms/, listed in its index.json): fetched
 * when a book in their language opens, kept in a cache of their own
 * ('hilight-form-tables', not the service worker's and not the analysers'),
 * so they are fetched once and work offline afterwards.
 *
 * The files are gzipped and decompressed here (DecompressionStream), so they
 * travel and are stored compressed whatever the server does; a file a server
 * has already decompressed is recognised by its first bytes and read as it is.
 *
 * A language's files are stored all together or not at all: every file is
 * downloaded and checked (size and SHA-256) before any is stored, and a store
 * that fails part-way removes what it stored. Each file's URL carries its
 * hash (?v=), so a table rebuilt later is a new entry and the old one is
 * deleted once the new one is stored.
 */

import { noteNotStored } from '../downloads/no-room';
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

export interface FormsStorage {
  /** The cache, or null where the browser has none or refuses it. */
  open(): Promise<Cache | null>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
  /** Gzip bytes to text. */
  gunzip(bytes: Uint8Array): Promise<string>;
  /** The folder of the tables, ending in "/". */
  base: string;
}

/** The app's folder for the tables: forms/ beside the page. */
function defaultBase(): string {
  const root = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
  return new URL(`${root}forms/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).href;
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  // Already plain text: a server that sent it with Content-Encoding has had it decompressed by the browser.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === 'function') {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }
  const { gunzipSync } = await import('fflate');
  return new TextDecoder().decode(gunzipSync(bytes));
}

export function defaultStorage(): FormsStorage {
  return {
    open: async () => {
      try {
        return typeof caches === 'undefined' ? null : await caches.open(FORMS_CACHE);
      } catch {
        return null;
      }
    },
    fetch: (url, init) => fetch(url, init),
    gunzip: gunzipText,
    base: defaultBase(),
  };
}

const fileUrl = (storage: FormsStorage, file: TableFile) => `${storage.base}${file.path}?v=${file.sha256}`;
const manifestUrl = (storage: FormsStorage) => `${storage.base}index.json`;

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
    const kept = await (await storage.open())?.match(manifestUrl(storage));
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

async function sha256Prefix(bytes: Uint8Array): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchChecked(storage: FormsStorage, file: TableFile, signal?: AbortSignal): Promise<Uint8Array> {
  const response = await storage.fetch(fileUrl(storage, file), { signal });
  if (!response.ok) throw new Error(`${file.path}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const encoded = response.headers.get('Content-Encoding');
  // A server may send it compressed again; the browser then gives the gzip file back as it is stored.
  if (bytes.length !== file.bytes && (!encoded || encoded === 'identity')) throw new Error(`${file.path}: received ${bytes.length} of ${file.bytes} bytes`);
  const hash = bytes.length === file.bytes ? await sha256Prefix(bytes) : null;
  if (hash !== null && hash !== file.sha256) throw new Error(`${file.path}: the file is not the one listed`);
  return bytes;
}

/**
 * A language's table files as text, in the manifest's order: from the cache,
 * else downloaded (when `download`) and stored. Null when they are not stored
 * and may not or cannot be downloaded. A failed download throws and stores
 * nothing.
 */
export async function loadTableTexts(storage: FormsStorage, files: TableFile[], options: { download: boolean }): Promise<string[] | null> {
  const all = await loadTableBytes(storage, files, options);
  return all && Promise.all(all.map((bytes) => storage.gunzip(bytes)));
}

/** As loadTableTexts, but the files' bytes as stored (gzip), for reading them in a worker (index-aside.ts). `signal`: the table was removed, and nothing is stored any more. */
export async function loadTableBytes(storage: FormsStorage, files: TableFile[], { download, signal }: { download: boolean; signal?: AbortSignal }): Promise<Uint8Array[] | null> {
  const cache = await storage.open();
  const stored = await Promise.all(
    files.map(async (file) => {
      try {
        const hit = await cache?.match(fileUrl(storage, file));
        return hit ? new Uint8Array(await hit.arrayBuffer()) : null;
      } catch {
        return null;
      }
    }),
  );
  if (stored.every((bytes) => bytes !== null)) return stored as Uint8Array[];
  if (!download) return null;
  const fetched = await Promise.all(files.map((file, i) => stored[i] ?? fetchChecked(storage, file, signal)));
  signal?.throwIfAborted();
  if (cache) {
    const put: string[] = [];
    try {
      for (const [i, file] of files.entries()) {
        if (stored[i]) continue;
        const url = fileUrl(storage, file);
        await cache.put(url, new Response(fetched[i] as BodyInit, { headers: { 'Content-Type': 'application/gzip' } }));
        put.push(url);
      }
    } catch (error) {
      // Not stored (no space, no permission): nothing half-stored is left; the table works this time.
      noteNotStored(error);
      for (const url of put) await cache.delete(url).catch(() => false);
    }
    await pruneOldVersions(storage, files);
  }
  return fetched;
}

/** Delete stored versions of these files other than the listed ones. */
async function pruneOldVersions(storage: FormsStorage, files: TableFile[]): Promise<void> {
  try {
    const cache = await storage.open();
    if (!cache) return;
    const wanted = new Set(files.map((file) => fileUrl(storage, file)));
    const paths = new Set(files.map((file) => `${storage.base}${file.path}`));
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      const path = `${url.origin}${url.pathname}`;
      if (paths.has(path) && !wanted.has(request.url)) await cache.delete(request);
    }
  } catch {
    // Housekeeping only.
  }
}

/** Bytes stored on this device for a language's files (any version), 0 when none. */
export async function storedBytes(storage: FormsStorage, files: TableFile[]): Promise<number> {
  try {
    const cache = await storage.open();
    if (!cache) return 0;
    const paths = new Set(files.map((file) => `${storage.base}${file.path}`));
    let total = 0;
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      if (!paths.has(`${url.origin}${url.pathname}`)) continue;
      const hit = await cache.match(request);
      total += hit ? (await hit.arrayBuffer()).byteLength : 0;
    }
    return total;
  } catch {
    return 0;
  }
}

/** Delete every stored version of a language's files. */
export async function removeTableFiles(storage: FormsStorage, files: TableFile[]): Promise<void> {
  try {
    const cache = await storage.open();
    if (!cache) return;
    const paths = new Set(files.map((file) => `${storage.base}${file.path}`));
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      if (paths.has(`${url.origin}${url.pathname}`)) await cache.delete(request);
    }
  } catch {
    // Nothing stored that could be removed.
  }
}
