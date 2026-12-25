// Space on this device lists every part that takes room, so that the sizes add up to what the browser reports (Ane,
// 18 Dec 2026: "HiLight uses 669 MB" over a list of about 10 MB), and clears out voice files the device cannot use.
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  vi.unstubAllGlobals();
});

describe('what else is kept', () => {
  it('measures the app itself, the offline files and caches no longer used, and removes only the last', async () => {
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
    const { storedParts } = await import('../src/app/space');
    const parts = await storedParts();
    const byKey = Object.fromEntries(parts.map((part) => [part.key, part]));
    expect(byKey.app?.bytes).toBe(6 * MB + 100);
    expect(byKey.offline?.bytes).toBe(2 * MB);
    expect(byKey.leftovers?.bytes).toBe(40 * MB);
    // The voices are a download, listed by the Data page with its own Remove: not counted here twice.
    expect(parts.reduce((sum, part) => sum + part.bytes, 0)).toBe(48 * MB + 100);
    expect(byKey.app?.free).toBeUndefined();
    await byKey.leftovers!.free!();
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
    const es = table.builtInVoice('es')!;
    expect(es).not.toBeNull();
    const voice = await caches.api.open('hilight-voice-data');
    for (const file of es.files) await voice.put(file.url, new Response('x'));
    await voice.put(new URL('supertonic-3/vocoder.onnx', table.voiceSites()[1]).href, new Response('x'));
    await voice.put('https://site.example/assets/ort-wasm-simd-threaded-OLD12345.wasm', new Response('x'));
    // On an iPhone, where Supertonic is left out.
    vi.doMock('../src/home-screen', async (original) => ({ ...(await original<object>()), currentPlace: () => 'ios-home-screen' }));
    vi.resetModules();
    const onPhone = await import('../src/voice/built-in-voice');
    await onPhone.dropUnusableVoices();
    const left = (await voice.keys()).map((request) => request.url);
    expect(left.sort()).toEqual(es.files.map((file) => file.url).sort());
    vi.doUnmock('../src/home-screen');
    vi.unstubAllEnvs();
  });
});

describe('Settings → Data, Space on this device', () => {
  it('lists the downloads and the rest beside the books, adding up to the total', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 120 * MB, quota: 40e9 }) } });
    vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
    vi.stubGlobal('caches', fakeCaches({ 'hilight-translation-data': [30 * MB, 28 * MB], 'hilight-app-aaaa': [5 * MB], 'hilight-old-models': [20 * MB] }).api);
    const { DataPage } = await import('../src/app/components/settings/DataPage');
    render(<DataPage onGo={() => {}} />);
    const card = () => document.querySelector('.space-card') as HTMLElement;
    await waitFor(() => expect(card().textContent).toContain('Translation for sentences'));
    await waitFor(() => expect(card().textContent).toContain('Files from older versions of HiLight'));
    const text = card().textContent ?? '';
    expect(text).toContain('HiLight itself');
    expect(text).toContain('58\u00a0MB');
    // 120 MB reported, 83 MB measured: the 37 MB left is named, not hidden.
    const other = screen.getByText('Other').closest('li')!;
    expect(other.textContent).toContain('37\u00a0MB');
    expect(within(other).queryByRole('button')).toBeNull();
    fireEvent.click(within(screen.getByText('Files from older versions of HiLight').closest('li')!).getByRole('button', { name: /Remove/ }));
    vi.unstubAllEnvs();
  });

  /** The list with an old cache of 20 MB whose deleting ends when the test says so. */
  async function listWithOldFiles() {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 120 * MB, quota: 40e9 }) } });
    const { api } = fakeCaches({ 'hilight-app-aaaa': [5 * MB], 'hilight-old-models': [20 * MB] });
    let finishDeleting!: () => void;
    const deleting = new Promise<boolean>((resolve) => (finishDeleting = () => resolve(true)));
    const open = vi.fn(api.open);
    vi.stubGlobal('caches', { ...api, open, delete: () => deleting });
    const { DataPage } = await import('../src/app/components/settings/DataPage');
    render(<DataPage onGo={() => {}} />);
    const row = () => screen.queryByText('Files from older versions of HiLight')?.closest('li') ?? null;
    await waitFor(() => expect(row()).not.toBeNull());
    await waitFor(() => expect(document.querySelector('.space-summary')?.textContent).toContain('120\u00a0MB'));
    return { row, open, finishDeleting };
  }

  it('takes a row away as soon as Remove is confirmed, and measures nothing again', async () => {
    const { row, open, finishDeleting } = await listWithOldFiles();
    const button = within(row()!).getByRole('button', { name: /^Remove/ });
    fireEvent.click(button);
    // The same button asks, in its place, with Keep after it.
    await waitFor(() => expect(within(row()!).getByRole('button', { name: 'Keep' })).toBeTruthy());
    expect(within(row()!).getAllByRole('button')[0]).toBe(button);
    open.mockClear();
    fireEvent.click(button);
    // Gone while the deleting still goes on.
    await waitFor(() => expect(row()).toBeNull());
    finishDeleting();
    await waitFor(() => expect(document.querySelector('.space-summary')?.textContent).toContain('100\u00a0MB'));
    expect(row()).toBeNull();
    expect(open).not.toHaveBeenCalled();
    // What was not measured is as much as before.
    expect(screen.getByText('Other').closest('li')!.textContent).toContain('95\u00a0MB');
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
