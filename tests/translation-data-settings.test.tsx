import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoragePage } from '../src/app/components/settings/StoragePage';
import { pressesAreDeliberate } from './support/deliberate-press';
import { TRANSLATION_CACHE } from '../src/translate/files';

// The engine's own removal stops its worker and then deletes the cache, as bergamot.ts does.
const onDevice = vi.hoisted(() => ({ removeOnDeviceData: vi.fn(async () => {}) }));
vi.mock('../src/translate/bergamot', async () => {
  const { removeStored } = await import('../src/translate/files');
  onDevice.removeOnDeviceData.mockImplementation(removeStored);
  return onDevice;
});

/** A stand-in for the Cache API holding a cache of ours (files of the given sizes) and one of another part of the app. */
function fakeCaches(mine: number[]) {
  const stores = new Map<string, Map<string, Response>>();
  const make = (name: string, sizes: number[]) => {
    stores.set(name, new Map(sizes.map((n, i) => [`https://models.example/${name}/${i}`, new Response(new Uint8Array(n))])));
  };
  if (mine.length > 0) make(TRANSLATION_CACHE, mine);
  make('other', [10]);
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      match: async (request: RequestInfo | URL) => store.get(request instanceof Request ? request.url : String(request))?.clone(),
      put: async () => {},
      delete: async () => false,
    };
  };
  return { stores, api: { open, keys: async () => [...stores.keys()], has: async (name: string) => stores.has(name), delete: async (name: string) => stores.delete(name) } };
}

beforeEach(() => {
  vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

/** The row of translation data on the Storage page, once it is there. */
const row = () => screen.getByText('Translation of sentences').closest<HTMLElement>('.stored-row')!;

describe('Settings → Storage, translation data', () => {
  it('shows what is stored and removes it after one confirmation, leaving other caches alone', async () => {
    const caches = fakeCaches([30_000_000, 28_000_000]);
    vi.stubGlobal('caches', caches.api);
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row().textContent).toContain('58\u00a0MB'));

    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Translation of sentences' }));
    // Nothing is deleted until it is confirmed, and Keep leaves it.
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(true);
    fireEvent.click(within(row()).getByRole('button', { name: 'Keep' }));
    expect(row().textContent).toContain('58\u00a0MB');
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(true);

    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Translation of sentences' }));
    pressesAreDeliberate();
    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Translation of sentences' }));
    await waitFor(() => expect(row().textContent).toContain('Removed. HiLight downloads it again when you need it.'));
    await waitFor(() => expect(caches.stores.has(TRANSLATION_CACHE)).toBe(false));
    expect(caches.stores.has('other')).toBe(true);
    expect(onDevice.removeOnDeviceData).toHaveBeenCalledOnce();
    expect(within(row()).queryByRole('button', { name: /^Remove/ })).toBeNull();
  });

  it('says it comes when a sentence is translated, when nothing is stored but this build can download', async () => {
    vi.stubGlobal('caches', fakeCaches([]).api);
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row().textContent).toContain('HiLight downloads it the first time you translate a sentence.'));
  });

  it('is not listed without a model address and nothing stored, and still offers removal when something is stored', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', '');
    vi.stubGlobal('caches', fakeCaches([]).api);
    const first = render(<StoragePage onGo={() => {}} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('Translation of sentences')).toBeNull();
    first.unmount();

    const caches = fakeCaches([5_000_000]);
    vi.stubGlobal('caches', caches.api);
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row().textContent).toContain('5.0\u00a0MB'));
    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Translation of sentences' }));
    pressesAreDeliberate();
    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Translation of sentences' }));
    await waitFor(() => expect(row().textContent).toContain('Removed.'));
    await waitFor(() => expect(caches.stores.has(TRANSLATION_CACHE)).toBe(false));
    expect(onDevice.removeOnDeviceData).not.toHaveBeenCalled();
  });
});
