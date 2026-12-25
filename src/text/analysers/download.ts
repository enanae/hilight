import { noteNotStored } from '../../downloads/no-room';

/**
 * Fetch a file whole, keeping it in the Cache API so it is downloaded once
 * and can be listed and removed. Where the Cache API is missing or fails
 * (private windows, some embedded browsers), files are fetched each time.
 * The cache is keyed by URL; the build gives each file a hashed name, so a
 * file from an older version of the app is never used for a new URL.
 */

const CACHE_NAME = 'hilight-word-data';

/** The cache, or null where the browser has none or refuses it. */
async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

/** Whether the file at `url` is stored on this device. */
export async function isDownloaded(url: string): Promise<boolean> {
  try {
    return (await (await openCache())?.match(url)) !== undefined;
  } catch {
    return false;
  }
}

/** Stop the download of the file at `url`, if one runs: whoever waits for it hears that it failed, and nothing is stored. */
export function stopDownload(url: string): void {
  running.get(url)?.stop.abort();
  running.delete(url);
}

/** Delete the stored file at `url`, if there is one, and stop its download, if one runs. */
export async function removeDownload(url: string): Promise<void> {
  stopDownload(url);
  try {
    await (await openCache())?.delete(url);
  } catch {
    // Nothing stored that could be removed.
  }
}

/** Delete every stored file whose URL is not in `keep`, such as files of an older version of the app. */
export async function pruneDownloads(keep: string[]): Promise<void> {
  try {
    const cache = await openCache();
    if (!cache) return;
    const wanted = new Set(keep.map((url) => new URL(url, location.href).href));
    for (const request of await cache.keys()) {
      if (!wanted.has(request.url)) await cache.delete(request);
    }
  } catch {
    // Pruning is housekeeping; leave the files as they are.
  }
}

/**
 * The stored file, or null when none is stored. A stored file of the wrong size (`expected` bytes, when known) is
 * deleted and counts as not stored, so that it is downloaded again instead of failing at every start (crash red team,
 * 21 Dec 2026: a damaged copy was kept for good).
 */
async function readCached(url: string, expected?: number): Promise<Uint8Array | null> {
  try {
    const cache = await openCache();
    const hit = await cache?.match(url);
    if (!hit) return null;
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (expected === undefined || bytes.length === expected) return bytes;
    await cache?.delete(url);
    return null;
  } catch {
    return null;
  }
}

async function store(url: string, bytes: Uint8Array): Promise<void> {
  try {
    await (await openCache())?.put(url, new Response(bytes as BodyInit, { headers: { 'Content-Type': 'application/wasm' } }));
  } catch (error) {
    // Not stored (no space, or no permission): the file works this time and is fetched again next time.
    noteNotStored(error);
  }
}

/**
 * The file's bytes: from the cache when stored there (progress 1), else
 * fetched and then stored. `onProgress` gets the downloaded fraction 0..1
 * when the server states the file's size; when it does not, or sends the
 * file compressed (so the stated size is not the size of what arrives),
 * only the final 1 is reported. 1 is reported exactly once, when all bytes
 * are in memory (before they are stored). A download that ends early throws
 * and stores nothing; so does one of another size than `expected` bytes,
 * when the app knows the file's size (a compressed answer states none).
 */
export async function download(url: string, onProgress?: (fraction: number) => void, expected?: number): Promise<Uint8Array> {
  const cached = await readCached(url, expected);
  if (cached) {
    onProgress?.(1);
    return cached;
  }
  const shared = running.get(url);
  const { bytes, hearers } = shared ?? startDownload(url, expected);
  if (onProgress) hearers.add(onProgress);
  // A copy for whoever joined: each hands its bytes to a worker, which takes them away from the page.
  return shared ? bytes.then((whole) => whole.slice()) : bytes;
}

/** A download under way, which everyone who asks for the same file meanwhile shares. */
interface RunningDownload {
  bytes: Promise<Uint8Array>;
  hearers: Set<(fraction: number) => void>;
  stop: AbortController;
}
const running = new Map<string, RunningDownload>();

function startDownload(url: string, expected?: number): RunningDownload {
  const stop = new AbortController();
  const hearers: RunningDownload['hearers'] = new Set();
  const tell = (fraction: number) => hearers.forEach((hear) => hear(fraction));
  const bytes = (async () => {
    const whole = checkComplete(await fetchWhole(url, tell, stop.signal), expected ?? NaN);
    // Removed while it arrived: nothing is stored.
    stop.signal.throwIfAborted();
    // Reported before storing, so callers can tell when the download part is over.
    tell(1);
    await store(url, whole);
    return whole;
  })().finally(() => {
    if (running.get(url)?.stop === stop) running.delete(url);
  });
  const download = { bytes, hearers, stop };
  running.set(url, download);
  return download;
}

async function fetchWhole(url: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Download of ${url} failed: HTTP ${response.status}`);
  const encoding = response.headers.get('Content-Encoding');
  const total = encoding && encoding !== 'identity' ? NaN : Number(response.headers.get('Content-Length'));
  if (!response.body || !(total > 0)) return checkComplete(new Uint8Array(await response.arrayBuffer()), total);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    // 1 is left to download(), which reports it once the bytes are checked.
    if (received < total) onProgress(received / total);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return checkComplete(bytes, total);
}

/** The bytes, or an error when the server stated a size and fewer or more arrived (a cut connection must not be stored). */
function checkComplete(bytes: Uint8Array, total: number): Uint8Array {
  if (total > 0 && bytes.length !== total) {
    throw new Error(`Download incomplete: received ${bytes.length} of ${total} bytes`);
  }
  return bytes;
}

/** A file to download, with its size in bytes: for weighing its share of the progress, and checked once downloaded. */
export interface SizedFile {
  url: string;
  bytes: number;
}

/**
 * Download every file at once (see download), reporting the fraction of all
 * their bytes, each percent once; 1 is reported once, when the last file is
 * in memory.
 */
export async function downloadAll(files: readonly SizedFile[], onProgress: (fraction: number) => void): Promise<Uint8Array[]> {
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const got = new Map<string, number>();
  let reported = 0;
  const report = () => {
    const done = [...got.values()].reduce((sum, bytes) => sum + bytes, 0);
    const fraction = Math.min(done / total, 0.999);
    // Each percent once: a report per chunk of each of nine files kept the page busy re-drawing.
    if (fraction - reported < 0.01) return;
    reported = fraction;
    onProgress(fraction);
  };
  const bytes = await Promise.all(
    files.map((file) =>
      download(
        file.url,
        (fraction) => {
          got.set(file.url, fraction * file.bytes);
          report();
        },
        file.bytes,
      ),
    ),
  );
  onProgress(1);
  return bytes;
}
