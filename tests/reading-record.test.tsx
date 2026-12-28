/** @vitest-environment jsdom */
// The shared reading record as the sorting pile needs it (story SP1): the words passed on screen without a level,
// the phrases made, and a note for each "Mark the rest known"; all kept in the backup's form.
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Reader } from '../src/reader/reader';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';
import { phraseStore } from '../src/phrases/store';
import { clearDiary, currentSitting, noteBulkMark, noteReading, sittings, startDiary } from '../src/app/diary';
import { language } from '../src/app/state';
import {
  sittingMarks,
  MAX_PASSED,
  bulkMarksOf,
  cleanSittings,
  metIn,
  withBulk,
  withoutBulk,
  withPassed,
  withPhrase,
  worthKeeping,
  type Sitting,
} from '../src/diary/sittings';

const BOOK = { title: 'Ratón Pérez', author: 'Luis Coloma' } as Book;

function span(word: string, extra: Record<string, string> = {}): HTMLElement {
  const el = document.createElement('span');
  el.dataset.word = word;
  Object.assign(el.dataset, extra);
  return el;
}

function fakeReader(onScreen: () => { span: HTMLElement; at: number }[]) {
  return {
    book: signal<Book | null>(BOOK),
    sectionIndex: signal(3),
    busy: signal(false),
    partLabel: signal<string | null>('chapter II'),
    marking: signal(false),
    firstWordOnScreen: () => null,
    wordsOnScreen: onScreen,
  } as unknown as Reader;
}

function sitting(over: Partial<Sitting> = {}): Sitting {
  const start = new Date(2026, 11, 3, 8, 10).getTime();
  return { id: `s${start}`, language: 'es', book: 'raton', title: 'Ratón Pérez', start, end: start + 60_000, startSection: 2, endSection: 2, words: [], ...over };
}

const current = () => sittings.value.find((s) => s.id === currentSitting.value)!;
let stop: () => void = () => {};

beforeEach(async () => {
  localStorage.clear();
  clearDiary();
  language.value = 'es';
  await vocabulary.load('es');
});
afterEach(() => stop());

describe('the words passed in a sitting', () => {
  it('notes each place in the text once, and only words with no level that are vocabulary', () => {
    const screen = [
      { span: span('ratón'), at: 0 },
      { span: span('ratón'), at: 4 },
      { span: span('casa', { level: '2' }), at: 5 },
      { span: span('Pérez', { name: '' }), at: 6 },
    ];
    stop = startDiary(fakeReader(() => screen));
    noteReading();
    noteReading();
    expect(current().passed).toEqual([{ word: 'ratón', n: 2 }]);
  });

  it('waits for a long chapter to be marked before noting its words, and does not hurry the marking', async () => {
    let finishMarking = () => {};
    const marked = new Promise<void>((resolve) => (finishMarking = resolve));
    const reader = { ...fakeReader(() => [{ span: span('ratón'), at: 0 }]), marking: signal(true), whenMarked: () => marked } as unknown as Reader;
    stop = startDiary(reader);
    noteReading();
    expect(current().passed ?? []).toEqual([]);
    (reader.marking as ReturnType<typeof signal<boolean>>).value = false;
    finishMarking();
    await marked;
    await Promise.resolve();
    expect(current().passed).toEqual([{ word: 'ratón', n: 1 }]);
  });

  it('counts a word met again in a later sitting, and adds the lookups', () => {
    const all = [
      withPassed(sitting(), ['ratón', 'ratón', 'brinco']),
      { ...withPassed(sitting({ id: 'b', start: 2e12 }), ['ratón']), words: [{ word: 'ratón', looked: true as const }] },
      withPassed(sitting({ id: 'c', book: 'other' }), ['ratón']),
    ];
    expect(metIn(all, 'es', 'raton').get('ratón')).toEqual({ met: 3, looked: 1 });
    expect(metIn(all, 'es').get('ratón')).toEqual({ met: 4, looked: 1 });
    expect(metIn(all, 'en').size).toBe(0);
  });

  it('stops noting new words past the limit but still counts the ones it has', () => {
    const many = Array.from({ length: MAX_PASSED + 5 }, (_, i) => `w${i}`);
    const s = withPassed(withPassed(sitting(), many), ['w0']);
    expect(s.passed).toHaveLength(MAX_PASSED);
    expect(s.passed![0]).toEqual({ word: 'w0', n: 2 });
  });

  it('keeps a short sitting that passed words', () => {
    expect(worthKeeping(sitting({ end: sitting().start }))).toBe(false);
    expect(worthKeeping(withPassed(sitting({ end: sitting().start }), ['ratón']))).toBe(true);
  });
});

describe('phrases made in a sitting', () => {
  it('notes a phrase first saved in the sitting, and drops it when it is forgotten', async () => {
    stop = startDiary(fakeReader(() => []));
    noteReading();
    await phraseStore.load('es');
    const row = { language: 'es', id: 'de repente', text: 'de repente', words: ['de', 'repente'], translation: null, sentence: null, book: null, level: 0 as const, saved: new Date().toISOString() };
    await phraseStore.put(row);
    expect(current().phrases).toEqual(['de repente']);
    await phraseStore.remove('es', 'de repente');
    expect(current().phrases).toEqual([]);
  });

  it('keeps the phrases in the order they were saved when one is changed later', () => {
    const s = withPhrase(withPhrase(sitting(), 'a'), 'b');
    expect(withPhrase(s, 'a').phrases).toEqual(['a', 'b']);
    expect(withPhrase(s, 'a', false).phrases).toEqual(['b']);
  });
});

describe('notes of Mark the rest known', () => {
  it('notes the words, level and chapter, and takes the note back on Undo', () => {
    stop = startDiary(fakeReader(() => []));
    noteReading();
    noteBulkMark('es', ['brinco', 'rozaba'], 2);
    expect(current().bulk).toEqual([{ at: expect.any(Number), chapter: 'chapter II', level: 2, words: ['brinco', 'rozaba'] }]);
    noteBulkMark('es', ['rozaba', 'brinco'], 2, true);
    expect(current().bulk).toEqual([]);
  });

  it('keeps the words out of those marked one by one when the note comes before the next frame', async () => {
    stop = startDiary(fakeReader(() => []));
    noteReading();
    await vocabulary.load('es');
    // Called as soon as the marks are out, before their frame, as on a busy device.
    const unsubscribe = vocabulary.subscribe(() => noteBulkMark('es', ['brinco', 'rozaba'], 2));
    await vocabulary.set('es', [{ word: 'brinco', level: 2 }, { word: 'rozaba', level: 2 }]);
    unsubscribe();
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(sittingMarks(current())).toEqual({ oneByOne: [], allAtOnce: ['brinco', 'rozaba'] });
    await vocabulary.set('es', [{ word: 'brinco', level: 0 }, { word: 'rozaba', level: 0 }]);
  });

  it('lists the notes newest first with their sittings', () => {
    const a = withBulk(sitting(), { at: 1, level: 2, words: ['x'] });
    const b = withBulk(withBulk(sitting({ id: 'b', start: 2e12 }), { at: 2, level: 2, words: ['y'] }), { at: 3, level: 2, words: ['z'] });
    expect(bulkMarksOf([a, b], 'es').map(({ mark }) => mark.words[0])).toEqual(['z', 'y', 'x']);
    expect(withoutBulk(b, ['q'])).toBe(b);
  });
});

describe('the stored and restored record', () => {
  it('keeps the new parts when well formed and drops what is not', () => {
    const good = sitting({
      passed: [{ word: 'ratón', n: 3 }, { word: '', n: 1 }, { word: 'x', n: 0 }] as Sitting['passed'],
      phrases: ['de repente', 7 as unknown as string],
      bulk: [{ at: 5, level: 2, words: ['brinco'], chapter: 'II' }, { at: 'no', level: 2, words: ['a'] }, { at: 6, level: 2, words: [] }] as Sitting['bulk'],
    });
    const [kept] = cleanSittings([good]);
    expect(kept!.passed).toEqual([{ word: 'ratón', n: 3 }]);
    expect(kept!.phrases).toEqual(['de repente']);
    expect(kept!.bulk).toEqual([{ at: 5, level: 2, words: ['brinco'], chapter: 'II' }]);
    expect(cleanSittings([sitting()])[0]).not.toHaveProperty('passed');
  });
});
