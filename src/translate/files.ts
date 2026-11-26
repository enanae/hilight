/**
 * The files of on-device translation (the engine and the language models),
 * fetched once, checked and kept in a Cache API cache of their own. Where the
 * Cache API is missing or fails (private windows, some embedded browsers),
 * files are fetched each time. A file whose size or SHA-256 differs from the
 * expected one is never stored or used.
 */
export const TRANSLATION_CACHE = 'hilight-translation-data';

export interface ExpectedFile {
  url: string;
  size: number;
  /** hex SHA-256 of the file */
  sha256: string;
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(TRANSLATION_CACHE);
  } catch {
    return null;
  }
}

/** Which of the files are stored on this device. */
export async function storedOf(urls: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  try {
    const cache = await openCache();
    if (!cache) return found;
    for (const url of urls) if ((await cache.match(url)) !== undefined) found.add(url);
  } catch {
    // Treated as not stored.
  }
  return found;
}

/** Delete every stored translation file. */
export async function removeStored(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete(TRANSLATION_CACHE);
  } catch {
    // Nothing stored that could be removed.
  }
}

/** Delete stored files whose URL is not in `keep` (files of an older table or engine). */
export async function pruneStored(keep: string[]): Promise<void> {
  try {
    const cache = await openCache();
    if (!cache) return;
    const wanted = new Set(keep.map((url) => new URL(url, location.href).href));
    for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
  } catch {
    // Housekeeping only.
  }
}

async function readStored(url: string): Promise<ArrayBuffer | null> {
  try {
    const hit = await (await openCache())?.match(url);
    return hit ? await hit.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function store(url: string, bytes: ArrayBuffer): Promise<void> {
  try {
    await (await openCache())?.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } }));
  } catch {
    // Not stored (no space, or no permission): it works this time and is fetched again next time.
  }
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The files' bytes, in order: each from the cache when stored there, else
 * fetched, checked and stored. `onProgress` gets the fraction 0..1 of the
 * bytes still to fetch that have arrived; it is not called when everything
 * is stored. Throws when a fetch fails, ends early, or brings a file of
 * another size or hash; nothing of that file is stored then.
 */
export async function fetchFiles(files: ExpectedFile[], onProgress?: (fraction: number) => void): Promise<ArrayBuffer[]> {
  const found = await Promise.all(files.map((file) => readStored(file.url)));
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
    const bytes = await fetchChecked(file, (received) => onProgress?.(Math.min(1, (done + received) / total)));
    done += file.size;
    await store(file.url, bytes);
    result.push(bytes);
  }
  return result;
}

async function fetchChecked(file: ExpectedFile, onReceived: (bytes: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(file.url);
  if (!response.ok) throw new Error(`Download of ${file.url} failed: HTTP ${response.status}`);
  let bytes: ArrayBuffer;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onReceived(Math.min(received, file.size));
    }
    const joined = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.length;
    }
    bytes = joined.buffer;
  } else {
    bytes = await response.arrayBuffer();
  }
  if (bytes.byteLength !== file.size) throw new Error(`Download of ${file.url} incomplete: ${bytes.byteLength} of ${file.size} bytes`);
  if ((await sha256(bytes)) !== file.sha256) throw new Error(`Download of ${file.url} does not match its SHA-256`);
  return bytes;
}
