// Space on this device lists every part that takes room, so that the sizes add up to what the browser reports (Ane,
// 18 Dec 2026: "HiLight uses 669 MB" over a list of about 10 MB), and clears out voice files the device cannot use.
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pressesAreDeliberate } from './support/deliberate-press';

/** A stand-in for the Cache API: caches of files of the given sizes, each stored with its length. */
function fakeCaches(contents: Record<string, number[]>) {
  const stores = new Map<string, Map<string, Response>>();
  for (const [name, sizes] of Object.entries(contents)) {
    stores.set(name, new Map(sizes.map((n, i) => [`https://site.example/${name}/${i}`, new Response(new Uint8Array(n), { headers: { 'Content-Length': String(n) } })])));
  }
  const key = (request: RequestInfo | URL) => new URL(String(request instanceof Request ? request.url : request), location.href).href;
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      match: async (request: RequestInfo | URL) => store.get(key(request))?.clone(),
      put: async (request: RequestInfo | URL, response: Response) => void store.set(key(request), response),
      delete: async (request: RequestInfo | URL) => store.delete(key(request)),
    };
  };
  const api = { open, keys: async () => [...stores.keys()], has: async (name: string) => stores.has(name), delete: async (name: string) => stores.delete(name) };
  return { stores, api };
}

const MB = 1e6;

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('what else is kept', () => {
  it('measures the app itself, the offline files and at a start removes caches no longer used, and only those', async () => {
    const caches = fakeCaches({
      'hilight-app-aaaa': [2 * MB, 1 * MB],
      'hilight-app-bbbb': [3 * MB],
      'hilight-versions': [100],
      'hilight-data-files': [500_000],
      'hilight-book-splits': [1_500_000],
      'hilight-voice-data': [60 * MB],
      'hilight-old-models': [40 * MB],
      // Another page of the same site.
      'other-app-files': [9 * MB],
    });
    vi.stubGlobal('caches', caches.api);
    const { dropUnusedFiles, storedParts } = await import('../src/app/space');
    const parts = await storedParts();
    const byKey = Object.fromEntries(parts.map((part) => [part.key, part]));
    expect(byKey.app?.bytes).toBe(6 * MB + 100);
    expect(byKey.offline?.bytes).toBe(2 * MB);
    // The voices are a download, listed by the Data page with its own Remove: not counted here.
    expect(parts.reduce((sum, part) => sum + part.bytes, 0)).toBe(8 * MB + 100);
    expect(byKey.app?.free).toBeUndefined();
    await dropUnusedFiles();
    expect([...caches.stores.keys()].sort()).toEqual(['hilight-app-aaaa', 'hilight-app-bbbb', 'hilight-book-splits', 'hilight-data-files', 'hilight-versions', 'hilight-voice-data', 'other-app-files']);
  });

  it('measures the words and the definitions looked up, without creating a database that is not there', async () => {
    vi.stubGlobal('caches', fakeCaches({}).api);
    const db = await import('../src/vocab/db');
    await db.putWords([{ language: 'es', word: 'casa', level: '1' } as never]);
    const { storedParts, databaseBytes } = await import('../src/app/space');
    expect(await databaseBytes('hilight-nothing', ['words'])).toBe(0);
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain('hilight-nothing');
    const parts = await storedParts();
    expect(parts.find((part) => part.key === 'words')?.bytes ?? 0).toBeGreaterThan(0);
    expect(parts.find((part) => part.key === 'words')?.free).toBeUndefined();
  });
});

describe('the rest', () => {
  it('names what the browser reports beyond the parts listed, so the list adds up', async () => {
    const { otherPart } = await import('../src/app/space');
    expect(otherPart(669 * MB, [{ bytes: 7.1 * MB }, { bytes: 600 * MB }])?.bytes).toBeCloseTo(61.9 * MB);
    // Too little to mention.
    expect(otherPart(100 * MB, [{ bytes: 99.5 * MB }])).toBeNull();
    expect(otherPart(100 * MB, [{ bytes: 120 * MB }])).toBeNull();
  });
});

describe('voice files the device cannot use', () => {
  it('go, and the voices it can use stay', async () => {
    const caches = fakeCaches({});
    vi.stubGlobal('caches', caches.api);
    vi.stubEnv('VITE_VOICES', 'https://voices.example/one/,https://voices.example/two/');
    const table = await import('../src/voice/voice-table');
    const piper = table.builtInVoice('nb')!;
    expect(piper).not.toBeNull();
    const voice = await caches.api.open('hilight-voice-data');
    for (const file of piper.files) await voice.put(file.url, new Response('x'));
    await voice.put(new URL('supertonic-3/vocoder.onnx', table.voiceSites()[1]).href, new Response('x'));
    await voice.put('https://site.example/assets/ort-wasm-simd-threaded-OLD12345.wasm', new Response('x'));
    // On an iPhone, where Supertonic is left out.
    vi.doMock('../src/home-screen', async (original) => ({ ...(await original<object>()), currentPlace: () => 'ios-home-screen' }));
    vi.resetModules();
    const onPhone = await import('../src/voice/built-in-voice');
    await onPhone.dropUnusableVoices();
    const left = (await voice.keys()).map((request) => request.url);
    expect(left.sort()).toEqual(piper.files.map((file) => file.url).sort());
    vi.doUnmock('../src/home-screen');
    vi.unstubAllEnvs();
  });
});

describe('the voice a language had before its present one', () => {
  it.each(['es', 'fi'])('stays and reads the language until the present one is downloaded (%s)', async (lang) => {
    const caches = fakeCaches({});
    vi.stubGlobal('caches', caches.api);
    vi.stubEnv('VITE_VOICES', 'https://voices.example/one/,https://voices.example/two/');
    vi.resetModules();
    const { builtInVoice, earlierVoice } = await import('../src/voice/voice-table');
    const start = async () => {
      vi.resetModules();
      const voices = await import('../src/voice/built-in-voice');
      await voices.dropUnusableVoices();
      return voices;
    };
    const { ENGINE_FILES } = await import('../src/voice/built-in-voice');
    const cache = await caches.api.open('hilight-voice-data');
    const keep = async (files: { url: string; size: number }[]) => {
      for (const { url, size } of files) await cache.put(url, new Response('x', { headers: { 'content-length': String(size) } }));
    };
    const urls = async () => (await cache.keys()).map((request) => request.url);
    const earlier = earlierVoice(lang)!;
    await keep([...earlier.files, ...Object.values(ENGINE_FILES).map((file) => ({ ...file, url: new URL(file.url, location.href).href }))]);

    let voices = await start();
    expect(await voices.voiceStored(lang)).toBe(true);
    expect(voices.voiceInUse(lang)?.id).toBe(earlier.id);
    expect(await urls()).toContain(earlier.files[0]!.url);

    await keep(builtInVoice(lang)!.files);
    voices = await start();
    expect(await voices.voiceStored(lang)).toBe(true);
    expect(voices.usesEarlierVoice(lang)).toBe(false);
    expect(await urls()).not.toContain(earlier.files[0]!.url);
    vi.unstubAllEnvs();
  });
});

describe('Settings → Storage', () => {
  const reportsUsage = (usage: number) => Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage, quota: 40e9 }) } });
  const row = (name: string) => screen.queryByText(name)?.closest<HTMLElement>('.fact-row') ?? null;

  it('lists the downloads, and one step in the rest, adding up to the total', async () => {
    reportsUsage(120 * MB);
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    vi.stubGlobal('caches', fakeCaches({ 'hilight-translation-data': [30 * MB, 28 * MB], 'hilight-app-aaaa': [5 * MB] }).api);
    const { StoragePage } = await import('../src/app/components/settings/StoragePage');
    const storage = render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row('Translation of sentences')?.textContent).toContain('58\u00a0MB'));
    // 120 MB reported, of which 58 MB can be removed.
    await waitFor(() => expect(row('HiLight and your words')?.textContent).toContain('62\u00a0MB'));
    storage.unmount();
    const { KeptFilesPage } = await import('../src/app/components/settings/KeptFilesPage');
    render(<KeptFilesPage />);
    expect(row('HiLight itself')?.textContent).toContain('5.0\u00a0MB');
    // What was not measured is named, not hidden.
    expect(row('Space the browser uses for HiLight')?.textContent).toContain('57\u00a0MB');
    expect(screen.queryByRole('button')).toBeNull();
    vi.unstubAllEnvs();
  });

  /** The page with a download of 20 MB whose deleting ends when the test says so. */
  async function pageWithDownload() {
    reportsUsage(120 * MB);
    const { api } = fakeCaches({ 'hilight-app-aaaa': [5 * MB], 'hilight-translation-data': [20 * MB] });
    let finishDeleting!: () => void;
    const deleting = new Promise<boolean>((resolve) => (finishDeleting = () => (void api.delete('hilight-translation-data'), resolve(true))));
    const opened: string[] = [];
    vi.stubGlobal('caches', { ...api, open: (name: string) => (opened.push(name), api.open(name)), delete: () => deleting });
    const { StoragePage } = await import('../src/app/components/settings/StoragePage');
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row('Translation of sentences')).not.toBeNull());
    await waitFor(() => expect(document.querySelector('.space-summary')?.textContent).toContain('120\u00a0MB'));
    return { opened, finishDeleting };
  }

  it('says a download is removed as soon as Remove is confirmed, and measures nothing else again', async () => {
    const { opened, finishDeleting } = await pageWithDownload();
    const button = within(row('Translation of sentences')!).getByRole('button', { name: /^Remove/ });
    fireEvent.click(button);
    // The same button asks, in its place, with Keep after it.
    await waitFor(() => expect(within(row('Translation of sentences')!).getByRole('button', { name: 'Keep' })).toBeTruthy());
    expect(within(row('Translation of sentences')!).getAllByRole('button')[0]).toBe(button);
    // A double press does not remove it.
    fireEvent.click(button);
    expect(row('Translation of sentences')!.textContent).not.toContain('Removed.');
    opened.length = 0;
    pressesAreDeliberate();
    fireEvent.click(button);
    // Said while the deleting still goes on.
    await waitFor(() => expect(row('Translation of sentences')!.textContent).toContain('Removed.'));
    finishDeleting();
    await waitFor(() => expect(document.querySelector('.space-summary')?.textContent).toContain('100\u00a0MB'));
    expect(opened.filter((name) => name !== 'hilight-translation-data')).toEqual([]);
    // What was not removed is as much as before.
    expect(row('HiLight and your words')?.textContent).toContain('100\u00a0MB');
  });
});

describe('a removal that fails', () => {
  it('shows the row again', async () => {
    const { useRemoval } = await import('../src/app/components/settings/use-removal');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail!: () => void;
    const work = () => new Promise<void>((_, reject) => (fail = () => reject(new Error('refused'))));
    function Row() {
      const removal = useRemoval();
      return removal.isGoing('a') ? null : <button onClick={() => void removal.remove('a', work)}>Remove</button>;
    }
    render(<Row />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    fail();
    await waitFor(() => expect(screen.getByRole('button')).toBeTruthy());
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});
