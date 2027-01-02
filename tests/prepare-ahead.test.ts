import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { opening } from '../src/app/opening';
import { prepareAhead, STEP_WAIT_MS } from '../src/app/prepare-ahead';

const done: string[] = [];
const step = (name: string, ms = 0) => async () => {
  done.push(name);
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

// One clock for all of them, as for a page: the wait is counted from when the last book was on screen.
beforeAll(() => vi.useFakeTimers());
afterAll(() => vi.useRealTimers());
afterEach(async () => {
  opening.value = null;
  await pass(10 * STEP_WAIT_MS);
  done.length = 0;
});

describe('what the app prepares before the reader needs it', () => {
  it('takes the nearest need first, whatever order they were asked for in', async () => {
    prepareAhead('files for offline', step('offline'));
    prepareAhead('places', step('places'));
    prepareAhead('word panel', step('word panel'));
    await pass(5000);
    expect(done).toEqual(['word panel', 'places', 'offline']);
  });

  it('does one step at a time, and lets a nearer need go in between', async () => {
    prepareAhead('places', [step('Contents', 1000), step('Vocabulary'), step('Sort')]);
    await pass(500);
    expect(done).toEqual(['Contents']);
    prepareAhead('word panel', step('word panel'));
    await pass(5000);
    expect(done).toEqual(['Contents', 'word panel', 'Vocabulary', 'Sort']);
  });

  it('starts nothing while a book is being opened, and counts the wait from when it is on screen', async () => {
    opening.value = { title: 'Pan', step: 'mark', first: true };
    prepareAhead('words of the book', step('words'), { afterMs: 1500 });
    await pass(20_000);
    expect(done).toEqual([]);
    opening.value = null;
    await pass(1400);
    expect(done).toEqual([]);
    await pass(1000);
    expect(done).toEqual(['words']);
  });

  it('puts a book chosen in the middle of the list before the rest of it', async () => {
    prepareAhead('places', [step('Contents', 1000), step('Vocabulary')]);
    await pass(500);
    opening.value = { title: 'Pan', step: 'unpack', first: true };
    await pass(20_000);
    expect(done).toEqual(['Contents']);
    opening.value = null;
    await pass(1000);
    expect(done).toEqual(['Contents', 'Vocabulary']);
  });

  it('gives up what is no longer needed, and only that', async () => {
    const first = prepareAhead('words of the book', step('the first book'), { afterMs: 1500 });
    prepareAhead('words of the book', step('the next book'), { afterMs: 1500 });
    first();
    await pass(5000);
    expect(done).toEqual(['the next book']);
    prepareAhead('places', step('places'))();
    await pass(5000);
    expect(done).toEqual(['the next book']);
  });

  it('goes on after a step that fails, and beside one that takes too long', async () => {
    const noted = vi.spyOn(console, 'warn').mockImplementation(() => {});
    prepareAhead('word panel', () => Promise.reject(new Error('no connection')));
    prepareAhead('what the word panel shows', step('a slow download', 10 * STEP_WAIT_MS));
    prepareAhead('places', step('places'));
    await pass(STEP_WAIT_MS - 1000);
    expect(done).toEqual(['a slow download']);
    await pass(3000);
    expect(done).toEqual(['a slow download', 'places']);
    expect(noted).toHaveBeenCalledOnce();
    noted.mockRestore();
  });
});
