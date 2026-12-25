/**
 * A language pack's files are stored only when they arrived whole, and a stored copy of the wrong size is downloaded
 * again (crash red team, 21 Dec 2026: a damaged copy would have failed the same way at every start).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arePackFilesStored, packFiles, readPackFiles } from '../src/text/analysers/download';

/** A Cache API stand-in holding bytes by URL. */
function fakeCaches() {
  const stored = new Map<string, Uint8Array>();
  const cache = {
    match: async (url: string) => (stored.has(url) ? new Response(stored.get(url)! as BodyInit) : undefined),
    put: async (url: string, response: Response) => void stored.set(url, new Uint8Array(await response.arrayBuffer())),
    delete: async (key: string | Request) => stored.delete(typeof key === 'string' ? key : key.url),
    keys: async () => [...stored.keys()].map((url) => new Request(url)),
  };
  return { stored, caches: { open: async () => cache } };
}

let store: ReturnType<typeof fakeCaches>;
let served: Uint8Array;

beforeEach(() => {
  packFiles.forget([URL_A, URL_B]);
  store = fakeCaches();
  vi.stubGlobal('caches', store.caches);
  served = new Uint8Array(100).fill(7);
  // A compressed answer: no size stated, so only the app's own size can tell a cut file.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(served as BodyInit, { headers: { 'Content-Encoding': 'gzip' } })));
});

afterEach(() => vi.unstubAllGlobals());

const URL_A = 'https://example.test/kiwi/sj.knlm';
const URL_B = 'https://example.test/kiwi/cong.mdl';
const A = { url: URL_A, size: 100 };
const B = { url: URL_B, size: 300 };

/** The fractions heard while the files are read. */
async function progressOf(files: (typeof A)[]): Promise<number[]> {
  const heard: number[] = [];
  await readPackFiles(files, (fraction) => heard.push(fraction));
  return heard;
}

describe('the files of a language pack', () => {
  it('are downloaded once, stored, and read from this device from then on', async () => {
    expect(await arePackFilesStored([A])).toBe(false);
    expect((await readPackFiles([A]))[0]).toEqual(served);
    expect(store.stored.get(URL_A)).toEqual(served);
    expect(await arePackFilesStored([A])).toBe(true);
    expect((await readPackFiles([A]))[0]).toEqual(served);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('are not stored when fewer bytes arrive than the app knows the file has', async () => {
    served = served.subarray(0, 60);
    await expect(readPackFiles([A])).rejects.toMatchObject({ reason: 'interrupted' });
    expect(store.stored.size).toBe(0);
  });

  it('are not stored when the server answers with an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(readPackFiles([A])).rejects.toMatchObject({ reason: 'server' });
    expect(store.stored.size).toBe(0);
  });

  it('are downloaded again when the stored copy has the wrong size, and the whole one is kept', async () => {
    store.stored.set(URL_A, new Uint8Array(60));
    expect((await readPackFiles([A]))[0]).toHaveLength(100);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.stored.get(URL_A)).toHaveLength(100);
  });

  it('stored by an earlier version of the app, which wrote no size beside them, are used as they are', async () => {
    store.stored.set(URL_A, served);
    expect(await arePackFilesStored([A])).toBe(true);
    expect((await readPackFiles([A]))[0]).toEqual(served);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('report how much has arrived of all of them, and 1 once at the end', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(new Uint8Array(url === URL_A ? 100 : 300))));
    expect(await progressOf([A, B])).toEqual([0.25, 1]);
    // All on this device: only the end.
    expect(await progressOf([A, B])).toEqual([1]);
  });

  it('are deleted when they are removed, and when this version of the app does not use them', async () => {
    store.stored.set(URL_A, served).set(URL_B, served);
    await packFiles.remove([URL_A]);
    expect([...store.stored.keys()]).toEqual([URL_B]);
    store.stored.set(URL_A, served);
    await packFiles.pruneStored([URL_A]);
    expect([...store.stored.keys()]).toEqual([URL_A]);
  });

  it('are not stored when the connection is lost halfway, and are downloaded whole the next time', async () => {
    const whole = vi.mocked(fetch);
    let sent = false;
    const cut = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent) controller.error(new Error('connection lost'));
        else controller.enqueue(new Uint8Array(40));
        sent = true;
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(cut)));
    await expect(readPackFiles([A])).rejects.toMatchObject({ reason: 'interrupted' });
    expect(store.stored.size).toBe(0);
    vi.stubGlobal('fetch', whole);
    expect((await readPackFiles([A]))[0]).toEqual(served);
  });

  it('are downloaded each time in a browser that can store none, or refuses to', async () => {
    for (const none of [undefined, { open: () => Promise.reject(new Error('denied')) }]) {
      vi.stubGlobal('caches', none);
      vi.mocked(fetch).mockClear();
      await readPackFiles([A]);
      expect((await readPackFiles([A]))[0]).toEqual(served);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await arePackFilesStored([A])).toBe(false);
      await expect(packFiles.remove([URL_A])).resolves.toBeUndefined();
    }
  });
});
