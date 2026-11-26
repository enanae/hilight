import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchFiles, storedOf, TRANSLATION_CACHE } from '../src/translate/files';
import { allModelKeys, modelBytes, modelFiles, modelMemoryMb, modelSteps } from '../src/translate/models';
import { translate, translationSupport } from '../src/translate/translator';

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
    const languages = 'es fr de it pt ko ja zh ar ru hi th vi tr pl nl sv nb da fi'.split(' ');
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
  return { stores, api: { open, delete: async (name: string) => stores.delete(name) } };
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
    const cases: [Response, RegExp][] = [
      [new Response(new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9])), /SHA-256/],
      [new Response(good.slice(0, 5)), /incomplete/],
      [new Response('missing', { status: 404 }), /HTTP 404/],
    ];
    for (const [response, message] of cases) {
      vi.stubGlobal('fetch', async () => response);
      const file = { url: 'https://models.example/b.bin', size: good.length, sha256: hash };
      await expect(fetchFiles([file])).rejects.toThrow(message);
      expect((await storedOf([file.url])).size).toBe(0);
    }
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
