import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchFiles, forgetStored, removeStored, storedData, storedOf, TRANSLATION_CACHE, TranslationDownloadError } from '../src/translate/files';
import type { DownloadFailure } from '../src/downloads/download-failure';
import { allModelKeys, modelBytes, modelFiles, modelMemoryMb, modelSteps } from '../src/translate/models';
import { removeTranslationData, translate, translationDataOnDevice, translationSupport } from '../src/translate/translator';

const onDevice = vi.hoisted(() => ({
  onDeviceInfo: vi.fn(async (): Promise<{ downloadMb: number; memoryMb: number } | null> => null),
  translateOnDevice: vi.fn(async (text: string) => `ON-DEVICE(${text})`),
  removeOnDeviceData: vi.fn(async () => {}),
}));
vi.mock('../src/translate/bergamot', () => onDevice);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('the model table', () => {
  it('translates through English in one or two steps, and not without a model', () => {
    expect(modelSteps('es', 'en')).toEqual(['esen']);
    expect(modelSteps('en', 'ja')).toEqual(['enja']);
    expect(modelSteps('es', 'nb')).toEqual(['esen', 'ennb']);
    expect(modelSteps('es', 'es')).toBeNull();
    expect(modelSteps('xx', 'en')).toBeNull();
  });

  it('has both directions for every language, each with a model and a vocabulary, sized and hashed', () => {
    const languages = 'es fr de it pt ko ja zh ar ru hi th vi tr pl nl sv nb da fi id uk'.split(' ');
    expect(allModelKeys().sort()).toEqual(languages.flatMap((l) => [`${l}en`, `en${l}`]).sort());
    for (const key of allModelKeys()) {
      const types = modelFiles(key).map((f) => f.type);
      expect(types).toContain('model');
      expect(types.includes('vocab') || (types.includes('srcvocab') && types.includes('trgvocab'))).toBe(true);
      for (const file of modelFiles(key)) {
        expect(file.size).toBeGreaterThan(0);
        expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  it('uses the smaller phone versions for Korean, Japanese and Chinese', () => {
    for (const key of ['koen', 'jaen', 'zhen', 'enko', 'enja', 'enzh']) {
      expect(modelFiles(key).find((f) => f.type === 'model')!.size).toBeLessThan(45e6);
    }
  });

  it('fetches from the configured base address', () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/hilight');
    expect(modelFiles('esen').map((f) => f.url)).toContain('https://models.example/hilight/esen/model.esen.intgemm.alphas.bin');
  });

  it('adds up download size and memory, counting the engine once for two steps', () => {
    expect(modelBytes(['esen'])).toBe(modelFiles('esen').reduce((sum, f) => sum + f.size, 0));
    expect(modelMemoryMb(['esen'])).toBe(196);
    expect(modelMemoryMb(['esen', 'ennb'])).toBe(270);
  });
});

/** An in-memory stand-in for the Cache API. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    const key = (request: RequestInfo | URL) => new URL(String(request instanceof Request ? request.url : request), location.href).href;
    return {
      match: async (request: RequestInfo | URL) => store.get(key(request))?.clone(),
      put: async (request: RequestInfo | URL, response: Response) => void store.set(key(request), response),
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      delete: async (request: RequestInfo | URL) => store.delete(key(request)),
    };
  };
  return { stores, api: { open, has: async (name: string) => stores.has(name), delete: async (name: string) => stores.delete(name) } };
}

async function hex(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('fetchFiles', () => {
  const good = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  let caches: ReturnType<typeof fakeCaches>;
  beforeEach(() => {
    caches = fakeCaches();
    vi.stubGlobal('caches', caches.api);
  });

  it('checks, stores and then reuses a file, reporting progress only while fetching', async () => {
    const fetch = vi.fn(async () => new Response(good));
    vi.stubGlobal('fetch', fetch);
    const file = { url: 'https://models.example/a.bin', size: good.length, sha256: await hex(good) };
    const progress: number[] = [];
    const [first] = await fetchFiles([file], (p) => progress.push(p));
    expect(new Uint8Array(first!)).toEqual(good);
    expect(progress.at(-1)).toBe(1);
    expect(await storedOf([file.url])).toEqual(new Set([file.url]));
    progress.length = 0;
    await fetchFiles([file], (p) => progress.push(p));
    expect(fetch).toHaveBeenCalledOnce();
    expect(progress).toEqual([]);
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(true);
  });

  it('stores nothing for a file of the wrong hash, a short file or an error status', async () => {
    const hash = await hex(good);
    const cases: [Response, DownloadFailure, RegExp][] = [
      [new Response(new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9])), 'mismatch', /SHA-256/],
      [new Response(good.slice(0, 5)), 'interrupted', /incomplete/],
      [new Response(new Uint8Array(12)), 'mismatch', /larger/],
      [new Response('missing', { status: 404 }), 'server', /HTTP 404/],
    ];
    for (const [response, reason, detail] of cases) {
      vi.stubGlobal('fetch', async () => response);
      const file = { url: 'https://models.example/b.bin', size: good.length, sha256: hash };
      const error = await fetchFiles([file]).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(TranslationDownloadError);
      expect(error).toMatchObject({ reason });
      expect((error as TranslationDownloadError).detail).toMatch(detail);
      expect((await storedOf([file.url])).size).toBe(0);
    }
  });

  it('says in plain words when the host cannot be reached, and tries again from the start next time', async () => {
    const file = { url: 'https://models.example/c.bin', size: good.length, sha256: await hex(good) };
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    const error = (await fetchFiles([file]).catch((e: unknown) => e)) as TranslationDownloadError;
    expect(error).toMatchObject({ reason: 'unreachable', message: 'Could not reach the server that holds the translation files. Check your connection and try again.' });
    expect((await storedOf([file.url])).size).toBe(0);
    vi.stubGlobal('fetch', async () => new Response(good));
    await fetchFiles([file]);
    expect((await storedOf([file.url])).size).toBe(1);
  });

  it('tries even when the browser says the device is offline, and says offline only when the request fails', async () => {
    const file = { url: 'https://models.example/d.bin', size: good.length, sha256: await hex(good) };
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    // The flag is wrong (seen in iOS Safari): the request goes out and succeeds.
    const fetch = vi.fn(async () => new Response(good));
    vi.stubGlobal('fetch', fetch);
    await fetchFiles([file]);
    expect(fetch).toHaveBeenCalledTimes(1);
    // The flag is right: the request fails, and the message says offline.
    const other = { ...file, url: 'https://models.example/e.bin' };
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Load failed'); }));
    await expect(fetchFiles([other])).rejects.toMatchObject({ reason: 'offline', message: 'This device is offline. Connect to the internet and try again.' });
    vi.restoreAllMocks();
  });

  it('keeps a file that arrived whole when a later one fails, stores nothing of the failed one, and completes on the next try', async () => {
    const other = new Uint8Array([8, 7, 6, 5, 4, 3, 2, 1]);
    const first = { url: 'https://models.example/e1.bin', size: good.length, sha256: await hex(good) };
    const second = { url: 'https://models.example/e2.bin', size: other.length, sha256: await hex(other) };
    // The second file's connection breaks after the first chunk.
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(other.slice(0, 3));
      },
      pull() {
        throw new TypeError('network error');
      },
    });
    vi.stubGlobal('fetch', async (url: string) => (url === first.url ? new Response(good) : new Response(broken)));
    await expect(fetchFiles([first, second])).rejects.toMatchObject({ reason: 'interrupted' });
    expect(await storedOf([first, second])).toEqual(new Set([first.url]));
    const fetch = vi.fn(async () => new Response(other));
    vi.stubGlobal('fetch', fetch);
    await fetchFiles([first, second]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(await storedOf([first, second])).toEqual(new Set([first.url, second.url]));
  });

  it('does not count a stored file of the wrong size as downloaded, and fetches it again', async () => {
    const file = { url: 'https://models.example/f.bin', size: good.length, sha256: await hex(good) };
    const damaged = await caches.api.open(TRANSLATION_CACHE);
    await damaged.put(file.url, new Response(good.slice(0, 4)));
    expect(await storedOf([file.url])).toEqual(new Set([file.url]));
    expect((await storedOf([file])).size).toBe(0);
    expect(await damaged.match(file.url)).toBeUndefined();
    await damaged.put(file.url, new Response(good.slice(0, 4)));
    const fetch = vi.fn(async () => new Response(good));
    vi.stubGlobal('fetch', fetch);
    const [bytes] = await fetchFiles([file]);
    expect(new Uint8Array(bytes!)).toEqual(good);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('looks a stored file up once a visit, as each look-up made iPhone Safari hold the whole file, and again once forgotten', async () => {
    const file = { url: 'https://models.example/once.bin', size: good.length, sha256: await hex(good) };
    const cache = await caches.api.open(TRANSLATION_CACHE);
    await cache.put(file.url, new Response(good, { headers: { 'Content-Length': String(good.length) } }));
    const opened = await caches.api.open(TRANSLATION_CACHE);
    const match = vi.fn(opened.match);
    vi.stubGlobal('caches', { ...caches.api, open: async () => ({ ...opened, match }) });
    expect(await storedOf([file])).toEqual(new Set([file.url]));
    expect(await storedOf([file])).toEqual(new Set([file.url]));
    expect(match).toHaveBeenCalledOnce();
    forgetStored([file]);
    expect(await storedOf([file])).toEqual(new Set([file.url]));
    expect(match).toHaveBeenCalledTimes(2);
    vi.stubGlobal('caches', caches.api);
    await removeStored();
    expect((await storedOf([file])).size).toBe(0);
  });

  it('stops storing once it is aborted', async () => {
    const file = { url: 'https://models.example/g.bin', size: good.length, sha256: await hex(good) };
    const stop = new AbortController();
    vi.stubGlobal('fetch', async () => {
      stop.abort();
      return new Response(good);
    });
    await expect(fetchFiles([file], undefined, stop.signal)).rejects.toThrow();
    expect((await storedOf([file.url])).size).toBe(0);
  });
});

describe('the translation data on this device', () => {
  const good = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  let caches: ReturnType<typeof fakeCaches>;
  beforeEach(() => {
    caches = fakeCaches();
    vi.stubGlobal('caches', caches.api);
  });

  it('is none before anything is stored, and counts what a download stores', async () => {
    expect(await storedData()).toEqual({ files: 0, bytes: 0 });
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(false);
    vi.stubGlobal('fetch', async () => new Response(good));
    await fetchFiles([
      { url: 'https://models.example/h1.bin', size: good.length, sha256: await hex(good) },
      { url: 'https://models.example/h2.bin', size: good.length, sha256: await hex(good) },
    ]);
    expect(await translationDataOnDevice()).toEqual({ files: 2, bytes: 16 });
  });

  it('is removed on its own: other caches stay, and it works without a model address', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', '');
    const mine = await caches.api.open(TRANSLATION_CACHE);
    await mine.put('https://models.example/i.bin', new Response(good));
    const others = await caches.api.open('hilight-definitions');
    await others.put('https://dict.example/x', new Response('definition'));
    await removeTranslationData();
    expect(await storedData()).toEqual({ files: 0, bytes: 0 });
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(false);
    expect([...caches.stores.keys()]).toEqual(['hilight-definitions']);
    expect(onDevice.removeOnDeviceData).not.toHaveBeenCalled();
  });

  it('stops the engine as well when a model address is set', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    await removeTranslationData();
    expect(onDevice.removeOnDeviceData).toHaveBeenCalledOnce();
  });
});

describe('the route order', () => {
  it('stays with the browser and the link when no model address is set', async () => {
    onDevice.onDeviceInfo.mockResolvedValue({ downloadMb: 42, memoryMb: 196 });
    expect(await translationSupport('es', 'en')).toBe('none');
    await expect(translate('Hola.', 'es', 'en')).rejects.toThrow();
    expect(onDevice.onDeviceInfo).not.toHaveBeenCalled();
  });

  it('prefers the browser translator when it has the pair', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    vi.stubGlobal('Translator', { availability: async () => 'available', create: async () => ({ translate: async (t: string) => `BROWSER(${t})` }) });
    expect(await translationSupport('es', 'en')).toBe('ready');
    expect(await translate('Uno.', 'es', 'en')).toBe('BROWSER(Uno.)');
    expect(onDevice.translateOnDevice).not.toHaveBeenCalled();
  });

  it('asks before the first on-device download, then translates on the device', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    vi.stubGlobal('Translator', { availability: async () => 'unavailable', create: async () => ({ translate: async () => '' }) });
    onDevice.onDeviceInfo.mockResolvedValue({ downloadMb: 42.1, memoryMb: 196 });
    expect(await translationSupport('es', 'en')).toEqual({ kind: 'ask', downloadMb: 42.1, memoryMb: 196 });
    onDevice.onDeviceInfo.mockResolvedValue({ downloadMb: 0, memoryMb: 196 });
    expect(await translationSupport('es', 'en')).toBe('ready');
    expect(await translate('Dos.', 'es', 'en')).toBe('ON-DEVICE(Dos.)');
  });

  it('reports none when the device cannot translate the pair', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    onDevice.onDeviceInfo.mockResolvedValue(null);
    expect(await translationSupport('xx', 'en')).toBe('none');
  });
});
