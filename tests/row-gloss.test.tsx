import { act, render, screen } from '@testing-library/preact';
import { useRef } from 'preact/hooks';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ROW_DWELL_MS, ROW_TRY_AGAIN_MS, useRowGloss } from '../src/app/components/vocab/meaning';
import { lookupWord } from '../src/dictionary/lookup';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn() }));
vi.mock('../src/dictionary/definition-memory', () => ({ cachedEntry: async () => null, peekDefinition: () => null, keptDefinition: async () => null, sourceOf: () => ({ source: 'test' }) }));

function Row({ word }: { word: string }) {
  const row = useRef<HTMLDivElement>(null);
  return <div ref={row} data-testid="row">{useRowGloss('ja', word, row)}</div>;
}

/** Every element is on screen as soon as it is watched. */
class AlwaysOnScreen {
  constructor(private readonly tell: (items: { isIntersecting: boolean }[]) => void) {}
  observe(): void { this.tell([{ isIntersecting: true }]); }
  disconnect(): void {}
}

const passing = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', AlwaysOnScreen);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('a row on screen asks again when the dictionary was too busy to answer', async () => {
  vi.mocked(lookupWord)
    .mockResolvedValueOnce({ ok: false, reason: 'timeout' })
    .mockResolvedValue({ ok: true, entry: { word: '飲む', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to drink' }] } });
  render(<Row word="飲む" />);
  await passing(ROW_DWELL_MS);
  expect(screen.getByTestId('row').textContent).toBe('');
  await passing(ROW_TRY_AGAIN_MS);
  expect(screen.getByTestId('row').textContent).toBe('to drink');
});

it('a row whose word the dictionary does not have asks once', async () => {
  vi.mocked(lookupWord).mockReset().mockResolvedValue({ ok: false, reason: 'not-found' });
  render(<Row word="飮厶" />);
  await passing(ROW_DWELL_MS + 5 * ROW_TRY_AGAIN_MS);
  expect(lookupWord).toHaveBeenCalledTimes(1);
});

it('a row on screen is looked up before the words of the page behind the list', async () => {
  vi.mocked(lookupWord).mockReset().mockResolvedValue({ ok: false, reason: 'not-found' });
  render(<Row word="繁華" />);
  await passing(ROW_DWELL_MS);
  // A background lookup would let fetch-ahead go on (lookup-events.ts).
  expect(vi.mocked(lookupWord).mock.calls[0]?.[2]?.background).toBeFalsy();
});
