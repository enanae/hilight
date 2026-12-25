/**
 * The one way HiLight fetches files and keeps them on the device: language packs, voices and the translation engine
 * with its models each have a store of their own (a cache of the Cache API), made by createFileStore, and say only which
 * files they need. What every store promises (docs/downloads.md):
 * - a file is stored only once it has arrived whole and been checked, so a lost connection leaves whole files only, and
 *   the next download fetches the others;
 * - a file asked for twice at once is fetched once;
 * - a file removed while it downloads is not stored;
 * - a file that the device has no room for works this time, and the reader is told once (no-room.ts).
 * Where the Cache API is missing or fails (private windows, some embedded browsers), files are fetched each time.
 */
import { limiter } from '../limiter';
import type { DownloadFailed } from './download-failure';
import { fetchChecked, type ExpectedFile } from './fetch-checked';
import { noteNotStored } from './no-room';

/** How much of a download has arrived, in bytes, of how much is to come. */
export interface DownloadBytes {
  received: number;
  total: number;
}

/** Hears a download's progress: the fraction 0..1, and the bytes behind it. */
export type DownloadProgress = (fraction: number, bytes?: DownloadBytes) => void;

export interface StoredData {
  files: number;
  bytes: number;
}

/** The files kept in one cache, with what a failed download throws. */
export interface FileStore {
  /** Which of the files are stored on this device (see storedOf below). */
  storedOf(files: readonly (string | ExpectedFile)[]): Promise<Set<string>>;
  /** Look these files up in the cache again next time (they may have been cleared by the browser). */
  forget(files: readonly (string | ExpectedFile)[]): void;
  /** How many files are stored and how many bytes they take. */
  storedData(): Promise<StoredData>;
  /** Delete every stored file, and stop every download. */
  removeStored(): Promise<void>;
  /** Delete these files and stop their downloads. */
  remove(urls: readonly string[]): Promise<void>;
  /** Stop the downloads of these files: whoever waits for one hears that it failed, and nothing is stored. */
  stop(urls: readonly string[]): void;
  /** Delete stored files whose URL is not in `keep`. */
  pruneStored(keep: string[]): Promise<void>;
  /** The files' bytes, in order, each from the cache or fetched, checked and stored (see fetchFiles below). */
  fetchFiles(files: readonly ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal, atOnce?: number): Promise<ArrayBuffer[]>;
  /** Make sure the files are on this device, without holding them all in memory (see keepFiles below). */
  keepFiles(files: readonly ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<(ArrayBuffer | null)[]>;
}

/** What the promise gives, or an error as soon as one of the signals is aborted. */
async function unlessStopped<T>(promise: Promise<T>, ...signals: (AbortSignal | undefined)[]): Promise<T> {
  // Lets go of the signals at the end: one that lives on would hold the file in memory with it.
  const done = new AbortController();
  const stopped = new Promise<never>((_, reject) => {
    for (const signal of signals) {
      if (signal?.aborted) reject(signal.reason);
      signal?.addEventListener('abort', () => reject(signal.reason), { signal: done.signal });
    }
  });
  try {
    return await Promise.race([promise, stopped]);
  } finally {
    done.abort();
  }
}

/** For each of the files to fetch, who hears how much of it has arrived; `onProgress` hears it of all of them together. */
function progressOf(missing: readonly ExpectedFile[], onProgress?: DownloadProgress): (file: ExpectedFile) => (received: number) => void {
  const total = missing.reduce((sum, file) => sum + file.size, 0);
  const received = new Map<string, number>();
  let told = 0;
  return (file) => (bytes) => {
    received.set(file.url, bytes);
    const all = [...received.values()].reduce((sum, part) => sum + part, 0);
    // Each percent once: a report per piece of each of nine files kept the page busy re-drawing.
    if (all < total && all - told < total / 100) return;
    told = all;
    onProgress?.(Math.min(1, all / total), { received: all, total });
  };
}

/** The store of the files kept in the cache named, whose failed downloads throw what `failure` makes. */
export function createFileStore(cacheName: string, failure: DownloadFailed): FileStore {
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
  async function storedOf(files: readonly (string | ExpectedFile)[]): Promise<Set<string>> {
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

  /** How many files are on this device and how many bytes they take; none when there is no cache. */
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

  function stop(urls: readonly string[]): void {
    for (const url of urls) running.get(url)?.stop.abort();
  }

  async function remove(urls: readonly string[]): Promise<void> {
    stop(urls);
    await Promise.all(urls.map(discard));
  }

  /** Delete every stored file, and stop every download. */
  async function removeStored(): Promise<void> {
    stop([...running.keys()]);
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
      if (!hit) {
        known.delete(file.url);
        return null;
      }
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
      // No space, or no permission: it works this time and is fetched again next time.
      // Nothing of it is left behind.
      await discard(url);
      return false;
    }
  }

  /**
   * The files' bytes, in order: each from the cache when stored there, else
   * fetched, checked and stored, `atOnce` at a time. `onProgress` gets the fraction 0..1 of the
   * bytes still to fetch that have arrived, and those bytes; it is not called when everything
   * is stored. Throws what `failure` makes when a fetch fails, ends
   * early, or brings a file of another size or hash. A file is stored only
   * once it has arrived whole and been checked, so after a failure the files
   * stored are complete ones and the others are fetched again next time.
   */
  async function fetchFiles(files: readonly ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal, atOnce = 1): Promise<ArrayBuffer[]> {
    const found = await Promise.all(files.map((file) => readStored(file)));
    const hear = progressOf(files.filter((_, i) => found[i] === null), onProgress);
    const limit = limiter(atOnce);
    let failed = false;
    const fetchOne = async (file: ExpectedFile): Promise<ArrayBuffer> => {
      // The files not yet begun when one fails are left for the next try.
      if (failed) throw failure('interrupted', `Download of ${file.url} not begun: another file failed`);
      try {
        return (await fetchAndStore(file, hear(file), signal)).bytes;
      } catch (error) {
        failed = true;
        throw error;
      }
    };
    return Promise.all(files.map((file, i) => found[i] ?? limit(() => fetchOne(file))));
  }

  /**
   * Make sure the files are on this device: those not stored are fetched one at a time, checked and stored, and let go
   * of once stored, so that no more than one file is held in memory (HiLight's big voice is 145 MB, and an iPhone
   * closes a page that holds too much: Ane, 17 Dec 2026). For each file, in order: null when it is on the device, to
   * be read from the cache by whoever needs it, or its bytes when it could not be stored (no space, or no cache).
   * `onProgress` and the errors thrown are as for fetchFiles.
   */
  async function keepFiles(files: readonly ExpectedFile[], onProgress?: DownloadProgress, signal?: AbortSignal): Promise<(ArrayBuffer | null)[]> {
    const stored = await storedOf(files);
    const hear = progressOf(files.filter((file) => !stored.has(file.url)), onProgress);
    const result: (ArrayBuffer | null)[] = [];
    for (const file of files) {
      if (stored.has(file.url) || known.has(file.url)) {
        result.push(null);
        continue;
      }
      const { bytes, kept } = await fetchAndStore(file, hear(file), signal);
      result.push(kept ? null : bytes);
    }
    return result;
  }

  interface Fetched {
    bytes: ArrayBuffer;
    /** Whether the file is stored on the device now. */
    kept: boolean;
  }

  /** The downloads under way, by URL: whoever asks for the same file meanwhile shares it. */
  const running = new Map<string, { fetched: Promise<Fetched>; hearers: Set<(received: number) => void>; waiting: number; stop: AbortController }>();

  async function fetchAndStore(file: ExpectedFile, onReceived: (bytes: number) => void, signal?: AbortSignal): Promise<Fetched> {
    signal?.throwIfAborted();
    // Stored meanwhile, by a download that has ended since this one looked.
    const stored = known.has(file.url) ? await readStored(file) : null;
    if (stored) return { bytes: stored, kept: true };
    const shared = running.get(file.url);
    const download = shared ?? startDownload(file);
    download.hearers.add(onReceived);
    download.waiting++;
    try {
      const { bytes, kept } = await unlessStopped(download.fetched, signal, download.stop.signal);
      // A copy for whoever joined: each may hand its bytes to a worker, which takes them away from the page.
      return { bytes: shared ? bytes.slice(0) : bytes, kept };
    } finally {
      download.hearers.delete(onReceived);
      // Given up by the last one who waits for it, the download is stopped; until then the others still get it.
      if (--download.waiting === 0) download.stop.abort();
    }
  }

  function startDownload(file: ExpectedFile) {
    const stop = new AbortController();
    const hearers = new Set<(received: number) => void>();
    const fetched = (async () => {
      const bytes = await fetchChecked(file, failure, (received) => hearers.forEach((hear) => hear(received)), stop.signal);
      // Stopped meanwhile (removed, or nobody waits for it any more): nothing more is stored.
      stop.signal.throwIfAborted();
      const kept = await store(file.url, bytes);
      if (!stop.signal.aborted) {
        if (kept) known.add(file.url);
      } else if (!known.has(file.url)) {
        // Stopped while it was being stored, and not downloaded again since: it goes.
        await discard(file.url);
      }
      return { bytes, kept };
    })();
    const download = { fetched, hearers, waiting: 0, stop };
    running.set(file.url, download);
    const forgetIt = () => {
      if (running.get(file.url) === download) running.delete(file.url);
    };
    stop.signal.addEventListener('abort', forgetIt, { once: true });
    fetched.then(forgetIt, forgetIt);
    return download;
  }

  function forget(files: readonly (string | ExpectedFile)[]): void {
    for (const file of files) known.delete(typeof file === 'string' ? file : file.url);
  }

  return { storedOf, forget, storedData, removeStored, remove, stop, pruneStored, fetchFiles, keepFiles };
}
