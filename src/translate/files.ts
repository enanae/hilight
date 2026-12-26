import { noteNotStored } from '../downloads/no-room';

/**
 * Files downloaded for use on the device (translation's engine and language models, the built-in voices), fetched
 * once, checked and kept in a Cache API cache of their own. Where the Cache API is missing or fails (private windows,
 * some embedded browsers), files are fetched each time. A file whose size, or whose known SHA-256, differs from the expected one is
 * never stored or used.
 */

export const TRANSLATION_CACHE = 'hilight-translation-data';

/** Why a download failed. */
export type DownloadFailure =
  /** The device says it has no connection. */
  | 'offline'
  /** The server holding the files did not answer. */
  | 'unreachable'
  /** The server answered with an error status. */
  | 'server'
  /** The connection ended before the whole file arrived. */
  | 'interrupted'
  /** A file arrived whole but is not the one expected. */
  | 'mismatch';

/** What the reader is told, per failure, about files of the kind named ("translation files"). */
export function downloadFailureMessages(files: string): Record<DownloadFailure, string> {
  return {
    offline: 'This device is offline. Connect to the internet and try again.',
    unreachable: `Could not reach the server that holds the ${files}. Check your connection and try again.`,
    server: `The server that holds the ${files} could not send them. Try again in a few minutes.`,
    interrupted: 'The download stopped before it finished. Try again.',
    mismatch: 'The downloaded files were incomplete or damaged, so HiLight did not keep them. Try again in a few minutes.',
  };
}

/** What the reader is told, per failure of a translation download. */
export const DOWNLOAD_FAILURE_MESSAGES = downloadFailureMessages('translation files');

/** A download that failed. `message` is for the reader; `detail` is for the console. */
export class DownloadError extends Error {
  constructor(
    readonly reason: DownloadFailure,
    readonly detail: string,
    message: string,
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

/** A download of translation files that failed. */
export class TranslationDownloadError extends DownloadError {
  constructor(reason: DownloadFailure, detail: string) {
    super(reason, detail, DOWNLOAD_FAILURE_MESSAGES[reason]);
    this.name = 'TranslationDownloadError';
  }
}

/** How much of a download has arrived, in bytes, of how much is to come. */
export interface DownloadBytes {
  received: number;
  total: number;
}

/** Hears a download's progress: the fraction 0..1, and the bytes behind it. */
export type DownloadProgress = (fraction: number, bytes?: DownloadBytes) => void;

export interface ExpectedFile {
  url: string;
  size: number;
  /** Hex SHA-256 of the file. Without one, for the app's own files, whose names change with their contents, the size alone is checked. */
  sha256?: string;
}

export interface StoredData {
  files: number;
  bytes: number;
}

/** The files kept in one cache, with what a failed download throws. */
export interface FileStore {
  /** Which of the files are stored on this device (see storedOf below). */
  storedOf(files: (string | ExpectedFile)[]): Promise<Set<string>>;
  /** Look these files up in the cache again next time (they may have been cleared by the browser). */
  forget(files: (string | ExpectedFile)[]): void;
  /** How many files are stored and how many bytes they take. */
  storedData(): Promise<StoredData>;
  /** Delete every stored file. */
  removeStored(): Promise<void>;
  /** Delete stored files whose URL is not in `keep`. */
  pruneStored(keep: string[]): Promise<void>;
  /** The files' bytes, in order, each from the cache or fetched, checked and stored (see fetchFiles below). */
  fetchFiles(files: ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<ArrayBuffer[]>;
  /** Make sure the files are on this device, without holding them all in memory (see keepFiles below). */
  keepFiles(files: ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<(ArrayBuffer | null)[]>;
}

/** The store of the files kept in the cache named, whose failed downloads throw what `failure` makes. */
export function createFileStore(cacheName: string, failure: (reason: DownloadFailure, detail: string) => DownloadError): FileStore {
  /**
   * Files found stored, at their expected size, in this visit: looked up in the cache once. Each look-up made iPhone
   * Safari hold the whole file in memory: with translation on the device, the engine's and model's 40 MB at each of
   * the two checks a word makes (about 80 MB more for each word in WebKit, 21 Dec 2026), as the voices' files did
   * before (18 Dec). A file deleted here is forgotten; one deleted by another tab is found missing when it is read,
   * and fetched again.
   */
  const known = new Set<string>();
  async function openCache(): Promise<Cache | null> {
    try {
      return typeof caches === 'undefined' ? null : await caches.open(cacheName);
    } catch {
      return null;
    }
  }

  /** The size of a stored response: the length it was stored with, else what it holds. */
  async function sizeOf(response: Response): Promise<number> {
    const header = Number(response.headers.get('Content-Length'));
    return Number.isSafeInteger(header) && header > 0 ? header : (await response.clone().blob()).size;
  }

  async function discard(url: string): Promise<void> {
    known.delete(url);
    try {
      await (await openCache())?.delete(url);
    } catch {
      // Housekeeping only.
    }
  }

  /**
   * Which of the files are stored on this device. A file given with its
   * expected size counts only when what is stored has that size; one that has
   * not is deleted, so that a damaged entry never looks like a finished download.
   */
  async function storedOf(files: (string | ExpectedFile)[]): Promise<Set<string>> {
    const found = new Set<string>();
    try {
      const cache = await openCache();
      if (!cache) return found;
      for (const file of files) {
        const url = typeof file === 'string' ? file : file.url;
        if (known.has(url)) {
          found.add(url);
          continue;
        }
        const hit = await cache.match(url);
        if (hit === undefined) continue;
        if (typeof file !== 'string' && (await sizeOf(hit)) !== file.size) await discard(url);
        else {
          found.add(url);
          if (typeof file !== 'string') known.add(url);
        }
      }
    } catch {
      // Treated as not stored.
    }
    return found;
  }

  /** How many translation files are on this device and how many bytes they take; none when there is no cache. */
  async function storedData(): Promise<StoredData> {
    const result = { files: 0, bytes: 0 };
    try {
      if (typeof caches === 'undefined' || !(await caches.has(cacheName))) return result;
      const cache = await caches.open(cacheName);
      for (const request of await cache.keys()) {
        const hit = await cache.match(request);
        if (!hit) continue;
        result.files++;
        result.bytes += await sizeOf(hit);
      }
    } catch {
      // What could not be read is not counted.
    }
    return result;
  }

  /** Delete every stored translation file. */
  async function removeStored(): Promise<void> {
    known.clear();
    try {
      if (typeof caches !== 'undefined') await caches.delete(cacheName);
    } catch {
      // Nothing stored that could be removed.
    }
  }

  /** Delete stored files whose URL is not in `keep` (files of an older table or engine). */
  async function pruneStored(keep: string[]): Promise<void> {
    try {
      const cache = await openCache();
      if (!cache) return;
      const wanted = new Set(keep.map((url) => new URL(url, location.href).href));
      for (const url of known) if (!wanted.has(url)) known.delete(url);
      for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
    } catch {
      // Housekeeping only.
    }
  }

  /** A stored file's bytes, or null when it is not stored or is not the expected size (it is deleted then, and fetched again). */
  async function readStored(file: ExpectedFile): Promise<ArrayBuffer | null> {
    try {
      const hit = await (await openCache())?.match(file.url);
      if (!hit) return null;
      const bytes = await hit.arrayBuffer();
      if (bytes.byteLength === file.size) return bytes;
      await discard(file.url);
      return null;
    } catch {
      return null;
    }
  }

  /** Store the bytes; whether they were stored. */
  async function store(url: string, bytes: ArrayBuffer): Promise<boolean> {
    try {
      const cache = await openCache();
      if (!cache) return false;
      const headers = { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.byteLength) };
      await cache.put(url, new Response(bytes, { headers }));
      return true;
    } catch (error) {
      noteNotStored(error);
      // Not stored (no space, or no permission): it works this time and is fetched again next time.
      // Nothing of it is left behind.
      await discard(url);
      return false;
    }
  }

  async function sha256(bytes: ArrayBuffer): Promise<string> {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
    return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  /**
   * The files' bytes, in order: each from the cache when stored there, else
   * fetched, checked and stored. `onProgress` gets the fraction 0..1 of the
   * bytes still to fetch that have arrived, and those bytes; it is not called when everything
   * is stored. Throws a TranslationDownloadError when a fetch fails, ends
   * early, or brings a file of another size or hash. A file is stored only
   * once it has arrived whole and been checked, so after a failure the files
   * stored are complete ones and the others are fetched again next time.
   */
  async function fetchFiles(files: ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<ArrayBuffer[]> {
    const found = await Promise.all(files.map((file) => readStored(file)));
    const missing = files.filter((_, i) => found[i] === null);
    const total = missing.reduce((sum, file) => sum + file.size, 0);
    let done = 0;
    const result: ArrayBuffer[] = [];
    for (const [i, file] of files.entries()) {
      const stored = found[i];
      if (stored) {
        result.push(stored);
        continue;
      }
      const bytes = await fetchChecked(file, (received) => onProgress?.(Math.min(1, (done + received) / total), { received: done + received, total }), signal);
      // Stopped meanwhile (the data was removed, or another language pair began): nothing more is stored.
      signal?.throwIfAborted();
      done += file.size;
      await store(file.url, bytes);
      result.push(bytes);
    }
    return result;
  }

  /**
   * Make sure the files are on this device: those not stored are fetched one at a time, checked and stored, and let go
   * of once stored, so that no more than one file is held in memory (HiLight's big voice is 145 MB, and an iPhone
   * closes a page that holds too much: Ane, 17 Dec 2026). For each file, in order: null when it is on the device, to
   * be read from the cache by whoever needs it, or its bytes when it could not be stored (no space, or no cache).
   * `onProgress` and the errors thrown are as for fetchFiles.
   */
  async function keepFiles(files: ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<(ArrayBuffer | null)[]> {
    const stored = await storedOf(files);
    const missing = files.filter((file) => !stored.has(file.url));
    const total = missing.reduce((sum, file) => sum + file.size, 0);
    let done = 0;
    const result: (ArrayBuffer | null)[] = [];
    for (const file of files) {
      if (stored.has(file.url)) {
        result.push(null);
        continue;
      }
      const bytes = await fetchChecked(file, (received) => onProgress?.(Math.min(1, (done + received) / total), { received: done + received, total }), signal);
      signal?.throwIfAborted();
      done += file.size;
      result.push((await store(file.url, bytes)) ? null : bytes);
    }
    return result;
  }

  /**
   * Whether the browser says the device is offline. Used only to word a failure that has already happened:
   * the flag is not reliable enough to refuse a download on (iOS Safari reported offline on a working
   * connection, on the page and in the worker these downloads run in), so the request is always made.
   */
  const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

  async function fetchChecked(file: ExpectedFile, onReceived: (bytes: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
    let response: Response;
    try {
      response = await fetch(file.url, { signal });
    } catch (error) {
      throw failure(isOffline() ? 'offline' : 'unreachable', `Download of ${file.url} failed: ${String(error)}`);
    }
    if (!response.ok) throw failure('server', `Download of ${file.url} failed: HTTP ${response.status}`);
    let bytes: ArrayBuffer;
    let tooLarge = false;
    try {
      if (response.body) {
        // Written straight into one buffer of the expected size, so that a big file is not held twice (its pieces and
        // then the whole) while it arrives.
        const reader = response.body.getReader();
        const joined = new Uint8Array(file.size);
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (received + value.length > file.size) {
            tooLarge = true;
            await reader.cancel().catch(() => undefined);
            break;
          }
          joined.set(value, received);
          received += value.length;
          onReceived(received);
        }
        bytes = received === file.size ? joined.buffer : joined.slice(0, received).buffer;
      } else {
        bytes = await response.arrayBuffer();
      }
    } catch (error) {
      throw failure(isOffline() ? 'offline' : 'interrupted', `Download of ${file.url} interrupted: ${String(error)}`);
    }
    if (tooLarge) throw failure('mismatch', `Download of ${file.url} is larger than expected: more than ${file.size} bytes`);
    if (bytes.byteLength < file.size) {
      throw failure('interrupted', `Download of ${file.url} incomplete: ${bytes.byteLength} of ${file.size} bytes`);
    }
    if (bytes.byteLength !== file.size) {
      throw failure('mismatch', `Download of ${file.url} is larger than expected: ${bytes.byteLength} of ${file.size} bytes`);
    }
    if (file.sha256 !== undefined && (await sha256(bytes)) !== file.sha256) throw failure('mismatch', `Download of ${file.url} does not match its SHA-256`);
    return bytes;
  }

  function forget(files: (string | ExpectedFile)[]): void {
    for (const file of files) known.delete(typeof file === 'string' ? file : file.url);
  }

  return { storedOf, forget, storedData, removeStored, pruneStored, fetchFiles, keepFiles };
}

const translationFiles = createFileStore(TRANSLATION_CACHE, (reason, detail) => new TranslationDownloadError(reason, detail));
export const { storedOf, forget: forgetStored, storedData, removeStored, pruneStored, fetchFiles } = translationFiles;
