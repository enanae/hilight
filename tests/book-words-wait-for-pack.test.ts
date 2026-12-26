// @vitest-environment node
/**
 * A book is read through once its language pack is in use, not also before with word splits that are thrown away: that
 * kept a very long Chinese book's page busy 13 seconds more at every opening (22 Dec 2026).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), sectionIndex: signal(0), sectionLengths: signal(null), progress: signal(null) } };
});
const readBook = vi.hoisted(() => vi.fn(async () => ({ words: new Map(), capitals: { mid: new Map(), opening: new Map(), lower: new Set(), alone: new Map() } })));
vi.mock('../src/vocab/book-scan', async (original) => ({ ...(await original<typeof import('../src/vocab/book-scan')>()), readBook }));

const { reader } = await import('../src/app/book-reader');
const { watchOpenBook } = await import('../src/app/book-words');
const { analyserDownloaded, analyserStates, language } = await import('../src/app/state');

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('waits for a pack that starts from the device, and not for one being downloaded', async () => {
  language.value = 'zh';
  analyserDownloaded.value = { zh: true };
  analyserStates.value = { zh: { kind: 'loading', progress: 0.5 } };
  watchOpenBook();
  (reader.book as { value: unknown }).value = { title: '', sectionCount: 0 };
  await vi.advanceTimersByTimeAsync(20_000);
  expect(readBook).not.toHaveBeenCalled();
  analyserStates.value = { zh: { kind: 'on' } };
  await vi.advanceTimersByTimeAsync(2000);
  expect(readBook).toHaveBeenCalledTimes(1);

  analyserDownloaded.value = { zh: false };
  analyserStates.value = { zh: { kind: 'loading', progress: 0 } };
  (reader.book as { value: unknown }).value = { title: '', sectionCount: 0 };
  await vi.advanceTimersByTimeAsync(2000);
  expect(readBook).toHaveBeenCalledTimes(2);
});
