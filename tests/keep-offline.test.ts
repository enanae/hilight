import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepShelfOffline } from '../src/app/keep-offline';
import { shelf } from '../src/app/shelf';
import type { ShelfBook } from '../src/vocab/db';

const book = (id: string, language: string) => ({ id, language, name: `${id}.epub`, title: id, author: '', sectionIndex: 0, scrollFraction: 0, openedAt: 0 }) as ShelfBook;

/** The page's side of the service worker: no worker at first, as on a first visit. */
function fakeContainer() {
  const events = new EventTarget();
  const postMessage = vi.fn();
  const container = { controller: null as { postMessage: typeof postMessage } | null, addEventListener: events.addEventListener.bind(events) };
  const takeOver = () => {
    container.controller = { postMessage };
    events.dispatchEvent(new Event('controllerchange'));
  };
  return { container: container as unknown as ServiceWorkerContainer, takeOver, asked: () => postMessage.mock.calls.map(([message]) => message.languages) };
}

/** The app asks when nothing nearer to the reader's reading waits (prepare-ahead.ts). */
const whenItsTurnComes = () => vi.advanceTimersByTimeAsync(60_000);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  shelf.value = [];
  vi.useRealTimers();
});

describe('keeping the shelf’s languages offline', () => {
  it('waits for the worker on a first visit, then asks for the languages on the shelf', async () => {
    const { container, takeOver, asked } = fakeContainer();
    keepShelfOffline(container);
    shelf.value = [book('a', 'da'), book('b', 'zh-Hant'), book('c', 'da')];
    expect(asked()).toEqual([]);
    takeOver();
    await whenItsTurnComes();
    expect(asked()).toEqual([['da', 'zh']]);
  });

  it('asks again for a book in another language, and not for one in the same', async () => {
    const { container, takeOver, asked } = fakeContainer();
    keepShelfOffline(container);
    takeOver();
    await whenItsTurnComes();
    expect(asked()).toEqual([]);
    shelf.value = [book('a', 'da')];
    await whenItsTurnComes();
    shelf.value = [book('b', 'da'), book('a', 'da')];
    shelf.value = [book('c', 'ko'), book('b', 'da')];
    await whenItsTurnComes();
    expect(asked()).toEqual([['da'], ['da', 'ko']]);
  });

  it('names the app’s files this page loaded, and no address outside the app', async () => {
    const own = new URL(`${import.meta.env.BASE_URL}assets/bergamot-BPdj7Ae3.js`, location.href).href;
    const entries = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ name: own }, { name: 'https://en.wiktionary.org/w/api.php?titles=casa' }] as PerformanceEntry[]);
    const posted: { urls: string[] }[] = [];
    shelf.value = [book('a', 'es')];
    keepShelfOffline({ controller: { postMessage: (message: { urls: string[] }) => posted.push(message) }, addEventListener: () => {} } as unknown as ServiceWorkerContainer);
    await whenItsTurnComes();
    expect(posted.map((message) => message.urls)).toEqual([[own]]);
    entries.mockRestore();
  });
});
