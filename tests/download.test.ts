/**
 * A language pack's files are stored only when they arrived whole, and a stored copy of the wrong size is downloaded
 * again (crash red team, 21 Dec 2026: a damaged copy would have failed the same way at every start).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { download, downloadAll } from '../src/text/analysers/download';

/** A Cache API stand-in holding bytes by URL. */
function fakeCaches() {
  const stored = new Map<string, Uint8Array>();
  const cache = {
    match: async (url: string) => (stored.has(url) ? new Response(stored.get(url)! as BodyInit) : undefined),
    put: async (url: string, response: Response) => void stored.set(url, new Uint8Array(await response.arrayBuffer())),
    delete: async (url: string) => stored.delete(url),
    keys: async () => [...stored.keys()].map((url) => new Request(url)),
  };
  return { stored, caches: { open: async () => cache } };
}

let store: ReturnType<typeof fakeCaches>;
let served: Uint8Array;

beforeEach(() => {
  store = fakeCaches();
  vi.stubGlobal('caches', store.caches);
  served = new Uint8Array(100).fill(7);
  // A compressed answer: no size stated, so only the app's own size can tell a cut file.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(served as BodyInit, { headers: { 'Content-Encoding': 'gzip' } })));
});

afterEach(() => vi.unstubAllGlobals());

const URL_A = 'https://example.test/kiwi/sj.knlm';

describe('download', () => {
  it('stores a file of the size the app knows', async () => {
    expect((await download(URL_A, undefined, 100)).length).toBe(100);
    expect(store.stored.get(URL_A)?.length).toBe(100);
  });

  it('throws and stores nothing when fewer bytes arrive than the app knows the file has', async () => {
    served = served.subarray(0, 60);
    await expect(download(URL_A, undefined, 100)).rejects.toThrow(/incomplete/);
    expect(store.stored.has(URL_A)).toBe(false);
  });

  it('downloads again a stored copy of the wrong size, and keeps the whole one', async () => {
    store.stored.set(URL_A, new Uint8Array(60));
    expect((await download(URL_A, undefined, 100)).length).toBe(100);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.stored.get(URL_A)?.length).toBe(100);
  });

  it('checks each file of a pack against its stated size', async () => {
    served = served.subarray(0, 99);
    await expect(downloadAll([{ url: URL_A, bytes: 100 }], () => {})).rejects.toThrow(/incomplete/);
    expect(store.stored.size).toBe(0);
  });
});
