import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsModal } from '../src/app/components/SettingsModal';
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
  return { stores, api: { open, has: async (name: string) => stores.has(name), delete: async (name: string) => stores.delete(name) } };
}

beforeEach(() => {
  vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('Settings, translation data', () => {
  it('shows what is stored and removes it after one confirmation, leaving other caches alone', async () => {
    const caches = fakeCaches([30_000_000, 28_000_000]);
    vi.stubGlobal('caches', caches.api);
    render(<SettingsModal />);
    expect(await screen.findByText(/On this device: about 58 MB/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove translation data' }));
    expect(screen.getByText(/Remove about 58 MB of translation data\?/)).toBeTruthy();
    // Nothing is deleted until it is confirmed, and Cancel leaves it.
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText(/On this device: about 58 MB/)).toBeTruthy();
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Remove translation data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Nothing is stored on this device.')).toBeTruthy();
    expect(caches.stores.has(TRANSLATION_CACHE)).toBe(false);
    expect(caches.stores.has('other')).toBe(true);
    expect(onDevice.removeOnDeviceData).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Remove translation data' })).toBeNull();
  });

  it('says so when nothing is stored but this build can download', async () => {
    vi.stubGlobal('caches', fakeCaches([]).api);
    render(<SettingsModal />);
    expect(await screen.findByText('Nothing is stored on this device.')).toBeTruthy();
  });

  it('is not shown without a model address and nothing stored, and still offers removal when something is stored', async () => {
    vi.stubEnv('VITE_TRANSLATION_MODELS', '');
    vi.stubGlobal('caches', fakeCaches([]).api);
    const first = render(<SettingsModal />);
    await waitFor(() => expect(document.querySelector('.settings-section')).not.toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('Offline translation data')).toBeNull();
    first.unmount();

    vi.stubGlobal('caches', fakeCaches([5_000_000]).api);
    render(<SettingsModal />);
    expect(await screen.findByText(/On this device: about 5 MB/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove translation data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    // Nothing left and nothing to download: the section goes.
    await waitFor(() => expect(screen.queryByText('Offline translation data')).toBeNull());
    expect(onDevice.removeOnDeviceData).not.toHaveBeenCalled();
  });
});
