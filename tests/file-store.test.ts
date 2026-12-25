/** What every kind of download is promised by the one store of files (src/downloads/file-store.ts, docs/downloads.md). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DownloadError } from '../src/downloads/download-failure';
import type { ExpectedFile } from '../src/downloads/fetch-checked';
import { createFileStore, type FileStore } from '../src/downloads/file-store';
import { Device } from './support/device-storage';

const CACHE = 'hilight-test-files';
const file = (name: string, size: number): ExpectedFile => ({ url: `https://site.example/${name}`, size });
const ONE = file('one.bin', 4);
const TWO = file('two.bin', 8);

let device: Device;
let store: FileStore;

const requested = (name: string) => vi.waitFor(() => expect(asked(name)).toBeGreaterThan(0));
const asked = (name: string) => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith(name)).length;
const sizes = (files: ArrayBuffer[]) => files.map((bytes) => bytes.byteLength);

beforeEach(() => {
  device = new Device().use();
  device.site.set('one.bin', new Uint8Array(4)).set('two.bin', new Uint8Array(8));
  store = createFileStore(CACHE, (reason, detail) => new DownloadError(reason, detail, reason));
});
afterEach(() => vi.unstubAllGlobals());

describe('a file asked for twice at once', () => {
  it('is fetched once, and each gets bytes of their own', async () => {
    const letThrough = device.hold('one.bin');
    const both = Promise.all([store.fetchFiles([ONE]), store.fetchFiles([ONE])]);
    await requested('one.bin');
    letThrough();
    const [[first], [second]] = (await both) as [[ArrayBuffer], [ArrayBuffer]];
    expect(first).not.toBe(second);
    expect(sizes([first, second])).toEqual([4, 4]);
    expect(asked('one.bin')).toBe(1);
  });

  it('goes on for the one who still waits when the other gives up', async () => {
    const letThrough = device.hold('one.bin');
    const givesUp = new AbortController();
    const first = store.fetchFiles([ONE], undefined, givesUp.signal);
    const second = store.fetchFiles([ONE]);
    await requested('one.bin');
    givesUp.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    letThrough();
    expect(sizes(await second)).toEqual([4]);
    expect(asked('one.bin')).toBe(1);
  });

  it('is not fetched again by one who looked before the other had stored it', async () => {
    const letThrough = device.hold('one.bin');
    const first = store.fetchFiles([ONE, TWO]);
    const second = store.fetchFiles([ONE, TWO]);
    await requested('one.bin');
    letThrough();
    await Promise.all([first, second]);
    expect([asked('one.bin'), asked('two.bin')]).toEqual([1, 1]);
  });
});

describe('a download that is given up', () => {
  it('ends at once and stores nothing', async () => {
    const letThrough = device.hold('one.bin');
    const stop = new AbortController();
    const download = store.keepFiles([ONE, TWO], undefined, stop.signal);
    await requested('one.bin');
    stop.abort();
    await expect(download).rejects.toMatchObject({ name: 'AbortError' });
    letThrough();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(device.stored(CACHE)).toEqual([]);
    expect(asked('two.bin')).toBe(0);
  });

  it('ends when its files are removed, and stores nothing', async () => {
    const letThrough = device.hold('one.bin');
    const download = store.fetchFiles([ONE]).catch((error: unknown) => error);
    await requested('one.bin');
    await store.remove([ONE.url]);
    letThrough();
    expect(await download).toMatchObject({ name: 'AbortError' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(device.stored(CACHE)).toEqual([]);
  });
});

describe('several files', () => {
  it('keep what arrived when one fails, and the next download fetches only the others', async () => {
    const second = device.site.get('two.bin')!;
    device.site.set('two.bin', new Uint8Array(3));
    await expect(store.fetchFiles([ONE, TWO, file('three.bin', 1)])).rejects.toMatchObject({ reason: 'interrupted' });
    // The third is left for the next try.
    expect(asked('three.bin')).toBe(0);
    device.site.set('two.bin', second);
    expect(sizes(await store.fetchFiles([ONE, TWO]))).toEqual([4, 8]);
    expect([asked('one.bin'), asked('two.bin')]).toEqual([1, 2]);
  });
});

describe('files that are of use only once they are all on the device', () => {
  it('are there once the download ends, and it says how much of all of them is', async () => {
    await store.fetchFiles([ONE]);
    const heard: number[] = [];
    await store.download([ONE, TWO], (fraction) => heard.push(fraction));
    expect(heard).toEqual([1]);
    expect(device.stored(CACHE)).toEqual([ONE.url, TWO.url]);
    expect(asked('one.bin')).toBe(1);
  });

  it('are not taken to be there when the device has no room for one', async () => {
    device.cache(CACHE).noRoomFor = ['two.bin'];
    await expect(store.download([ONE, TWO])).rejects.toMatchObject({ reason: 'no-room' });
    expect(device.stored(CACHE)).toEqual([ONE.url]);
  });

  it('are not taken to be there when another tab removes some while the others are downloaded', async () => {
    const otherTab = createFileStore(CACHE, (reason, detail) => new DownloadError(reason, detail, reason));
    const letThrough = device.hold('two.bin');
    const download = store.download([ONE, TWO]);
    await requested('two.bin');
    await otherTab.remove([ONE.url]);
    letThrough();
    await expect(download).rejects.toMatchObject({ reason: 'interrupted' });
    await store.download([ONE, TWO]);
    expect(device.stored(CACHE)).toEqual([ONE.url, TWO.url]);
  });
});

describe('a download of which nothing arrives any more', () => {
  it('fails after a while, keeps what arrived whole, and can be begun again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const letThrough = device.hold('two.bin');
      const download = store.download([ONE, TWO]).catch((error: unknown) => error);
      await requested('two.bin');
      await vi.advanceTimersByTimeAsync(45_000);
      expect(await download).toMatchObject({ reason: 'unreachable' });
      letThrough();
      await store.download([ONE, TWO]);
      expect(device.stored(CACHE)).toEqual([ONE.url, TWO.url]);
      expect(asked('one.bin')).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
