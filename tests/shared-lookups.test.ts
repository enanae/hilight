import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSharing } from '../src/dictionary/shared-lookups';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord, sharedLookupsRunning } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

/** A task that resolves when told to, and says whether its signal was aborted. */
function heldTask() {
  let finish: (value: string) => void = () => {};
  const run = vi.fn((signal: AbortSignal) => {
    const result = new Promise<string>((resolve) => (finish = resolve));
    return Object.assign(result, { signal });
  });
  return { run, finish: (value: string) => finish(value), signal: () => run.mock.calls[0]![0] };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('createSharing', () => {
  it('runs a key once for callers who ask while it runs, and gives each the answer', async () => {
    const { share } = createSharing('cancelled', 1000);
    const task = heldTask();
    const first = share('casa', undefined, task.run);
    const second = share('casa', undefined, task.run);
    task.finish('house');
    expect(await first).toBe('house');
    expect(await second).toBe('house');
    expect(task.run).toHaveBeenCalledTimes(1);
  });

  it('runs the key again once the first run has ended', async () => {
    const { share, running } = createSharing('cancelled', 1000);
    const task = heldTask();
    const first = share('casa', undefined, task.run);
    task.finish('house');
    await first;
    expect(running()).toBe(0);
    const again = heldTask();
    const second = share('casa', undefined, again.run);
    again.finish('home');
    expect(await second).toBe('home');
  });

  it('answers a caller whose signal aborts at once, and keeps the run going for the others', async () => {
    const { share } = createSharing('cancelled', 1000);
    const task = heldTask();
    const ahead = new AbortController();
    const background = share('casa', ahead.signal, task.run);
    const tap = share('casa', undefined, task.run);
    ahead.abort();
    expect(await background).toBe('cancelled');
    expect(task.signal().aborted).toBe(false);
    task.finish('house');
    expect(await tap).toBe('house');
  });

  it('lets a caller join within the grace time after the last one left, without cancelling', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { share } = createSharing('cancelled', 1000);
    const task = heldTask();
    const ahead = new AbortController();
    void share('casa', ahead.signal, task.run);
    ahead.abort();
    vi.advanceTimersByTime(500);
    const tap = share('casa', undefined, task.run);
    vi.advanceTimersByTime(1000);
    expect(task.signal().aborted).toBe(false);
    task.finish('house');
    expect(await tap).toBe('house');
    expect(task.run).toHaveBeenCalledTimes(1);
  });

  it('cancels the run when nobody has waited for it for the grace time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { share, running } = createSharing('cancelled', 1000);
    const task = heldTask();
    const ahead = new AbortController();
    void share('casa', ahead.signal, task.run);
    ahead.abort();
    vi.advanceTimersByTime(1000);
    expect(task.signal().aborted).toBe(true);
    expect(running()).toBe(0);
  });

  it('answers an already aborted caller without running anything', async () => {
    const { share } = createSharing('cancelled', 1000);
    const task = heldTask();
    const gone = new AbortController();
    gone.abort();
    expect(await share('casa', gone.signal, task.run)).toBe('cancelled');
    expect(task.run).not.toHaveBeenCalled();
  });
});

describe('lookupWord shares a lookup on its way', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let answer: () => void = () => {};

  beforeEach(() => {
    forgetMisses();
    forgetCompounds();
    forgetRemembered();
    fetchMock.mockReset().mockImplementation(
      (_input, init) =>
        new Promise((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          answer = () => resolve(new Response(JSON.stringify({ nb: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'a cow' }] }] })));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  it('a tap on a word being looked up ahead, whose lookup was then cancelled, joins it instead of asking again', async () => {
    const ahead = new AbortController();
    const background = lookupWord('nb', 'ku', { background: true, signal: ahead.signal });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    // Fetch-ahead cancels its lookups when the reader's own starts.
    ahead.abort();
    const tap = lookupWord('nb', 'ku');
    expect((await background).ok).toBe(false);
    answer();
    const result = await tap;
    expect(result.ok && result.entry.definitions[0]?.text).toBe('a cow');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sharedLookupsRunning()).toBe(0);
  });
});
