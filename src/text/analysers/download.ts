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

/** Delete the stored file at `url`, if there is one. */
export async function removeDownload(url: string): Promise<void> {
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

async function readCached(url: string): Promise<Uint8Array | null> {
  try {
    const hit = await (await openCache())?.match(url);
    return hit ? new Uint8Array(await hit.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

async function store(url: string, bytes: Uint8Array): Promise<void> {
  try {
    await (await openCache())?.put(url, new Response(bytes as BodyInit, { headers: { 'Content-Type': 'application/wasm' } }));
  } catch {
    // Not stored (no space, or no permission): the file works this time and is fetched again next time.
  }
}

/**
 * The file's bytes: from the cache when stored there (progress 1), else
 * fetched and then stored. `onProgress` gets the downloaded fraction 0..1
 * when the server states the file's size; when it does not, or sends the
 * file compressed (so the stated size is not the size of what arrives),
 * nothing is reported.
 */
export async function download(url: string, onProgress?: (fraction: number) => void): Promise<Uint8Array> {
  const cached = await readCached(url);
  if (cached) {
    onProgress?.(1);
    return cached;
  }
  const bytes = await fetchWhole(url, onProgress);
  await store(url, bytes);
  return bytes;
}

async function fetchWhole(url: string, onProgress?: (fraction: number) => void): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download of ${url} failed: HTTP ${response.status}`);
  const encoding = response.headers.get('Content-Encoding');
  const total = encoding && encoding !== 'identity' ? NaN : Number(response.headers.get('Content-Length'));
  if (!onProgress || !response.body || !(total > 0)) return new Uint8Array(await response.arrayBuffer());

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(Math.min(1, received / total));
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
