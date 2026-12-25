/** @vitest-environment jsdom */
// The reading diary as it is kept (story RD1) and undone (RD3): a book open, a lookup and levels set go on the
// sitting under way; Undo sets the words back unless they changed since.
import { signal, type Signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Reader } from '../src/reader/reader';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';
import { currentSitting, lastTime, noteDiaryLookup, noteReading, sittings, startDiary, undoSittingMarks, clearDiary } from '../src/app/diary';
import { language } from '../src/app/state';

function fakeReader(book: Book | null) {
  return {
    book: signal(book),
    sectionIndex: signal(3),
    busy: signal(false),
    partLabel: signal<string | null>('chapter II'),
    partFragment: signal<string | null | undefined>(undefined),
    marking: signal(false),
    firstWordOnScreen: () => null,
    wordsOnScreen: () => [],
  } as unknown as Reader & { book: ReturnType<typeof signal<Book | null>> };
}

/** Levels are noted once the press is drawn (diary.ts): after two frames (or 100 ms each when none comes), outside their drawing. */
const noted = () => new Promise((resolve) => setTimeout(resolve, 250));

const BOOK = { title: 'Ratón Pérez', author: 'Luis Coloma' } as Book;
let stop: () => void = () => {};

/** Whether the chapter's end is on screen: jsdom lays nothing out. */
const atEnd = vi.hoisted(() => ({ value: false }));
vi.mock('../src/dictionary/fetch-ahead-page', async (original) => ({ ...(await original<object>()), chapterEndOnScreen: () => atEnd.value }));

beforeEach(async () => {
  localStorage.clear();
  clearDiary();
  language.value = 'es';
  await vocabulary.load('es');
});
afterEach(() => stop());

describe('keeping the diary', () => {
  it('at a chapter\'s end, gives its last sentence as the place where the reader stopped, not the top of the screen', () => {
    document.body.innerHTML = '<div class="epub-scroller"></div><p>' + ['El', 'rey', 'era', 'muy', 'joven.', 'La', 'reina', 'lloraba', 'cada', 'noche.'].map((w) => `<span class="hl-word" data-word="${w}">${w}</span>`).join(' ') + '</p>';
    const spans = [...document.querySelectorAll<HTMLElement>('.hl-word')];
    stop = startDiary({ ...fakeReader(BOOK), firstWordOnScreen: () => spans[0]!, markedWordsFrom: () => spans, wordsOnScreen: () => spans.map((span, at) => ({ span, at })) } as unknown as Reader);
    expect(noteReading()?.lastLine).toBe('El rey era muy joven.');
    atEnd.value = true;
    expect(noteReading()).toMatchObject({ firstLine: 'El rey era muy joven.', lastLine: 'La reina lloraba cada noche.' });
    atEnd.value = false;
    document.body.innerHTML = '';
  });

  it('starts a sitting with the book and notes lookups and levels on it', async () => {
    const reader = fakeReader(BOOK);
    stop = startDiary(reader);
    const s = noteReading();
    expect(s?.title).toBe('Ratón Pérez');
    expect(s?.startChapter).toBe('chapter II');
    noteDiaryLookup('es', 'rozaba');
    await vocabulary.set('es', [{ word: 'brinco', level: 1 }]);
    await vocabulary.set('es', [{ word: 'brinco', level: 5 }]);
    await noted();
    const kept = sittings.value.find((x) => x.id === currentSitting.value)!;
    expect(kept.words).toEqual([{ word: 'rozaba', looked: true }, { word: 'brinco', from: 0, to: 5 }]);
    // Kept in IndexedDB, not in localStorage, whose room a large diary used up (R22 mats-2).
    const { getSittings } = await import('../src/diary/db');
    await vi.waitFor(async () => expect(await getSittings()).toHaveLength(1));
    expect(localStorage.getItem('hilight-diary')).toBeNull();
  });

  it('counts a word the reader opened apart from one the panel went on to, each word once (10 Dec)', async () => {
    stop = startDiary(fakeReader(BOOK));
    noteReading();
    noteDiaryLookup('es', 'rozaba');
    noteDiaryLookup('es', 'rozaba');
    noteDiaryLookup('es', 'brinco', 'step');
    noteDiaryLookup('es', 'ratón', 'move-on');
    const kept = sittings.value.find((x) => x.id === currentSitting.value)!;
    expect([kept.lookUps, kept.walked]).toEqual([1, 2]);
    // A word reached by Next is listed as looked up in History, as before; one reached after a mark is not (R18).
    expect(kept.words.map((w) => w.word)).toEqual(['rozaba', 'brinco']);
  });

  it('closes Where you were when the reader goes on to another chapter, not while the book is opened', async () => {
    const reader = fakeReader(BOOK) as ReturnType<typeof fakeReader> & { sectionIndex: Signal<number>; busy: Signal<boolean> };
    reader.busy.value = true;
    reader.sectionIndex.value = 0;
    stop = startDiary(reader);
    lastTime.value = noteReading();
    reader.sectionIndex.value = 3;
    reader.busy.value = false;
    expect(lastTime.value).not.toBeNull();
    reader.sectionIndex.value = 4;
    expect(lastTime.value).toBeNull();
  });

  it('notes nothing while no book is open', async () => {
    stop = startDiary(fakeReader(null));
    expect(noteReading()).toBeNull();
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await noted();
    expect(sittings.value).toEqual([]);
  });

  it('undoes a mark on the word its level belongs to now: a form put under its dictionary word since (R20, Gwen)', async () => {
    const reader = fakeReader(BOOK);
    stop = startDiary(reader);
    const s = noteReading()!;
    await vocabulary.set('es', [{ word: 'corrió', level: 5 }]);
    await noted();
    stop();
    stop = () => {};
    // Later the form's level moved to its dictionary word, as when a table of forms arrives.
    await vocabulary.set('es', [{ word: 'correr', level: 5 }, { word: 'corrió', level: 0 }], { exact: true });
    const levelWord = vi.spyOn(vocabulary, 'levelWord').mockImplementation((_l, w) => (w === 'corrió' ? 'correr' : w));
    try {
      expect(await undoSittingMarks(s.id)).toBe(1);
      expect(vocabulary.level('es', 'correr')).toBe(0);
    } finally {
      levelWord.mockRestore();
    }
  });

  it('undoes a sitting’s marks, leaving a word changed since as it is', async () => {
    stop = startDiary(fakeReader(BOOK));
    noteReading();
    await vocabulary.set('es', [{ word: 'sombrero', level: 5 }, { word: 'cartera', level: 2 }]);
    await noted();
    const id = currentSitting.value!;
    // Changed again later, outside the sitting (here with the diary stopped): the undo leaves it.
    stop();
    await vocabulary.set('es', [{ word: 'cartera', level: 3 }]);
    stop = startDiary(fakeReader(BOOK));
    const back = await undoSittingMarks(id);
    expect(back).toBe(1);
    expect(vocabulary.level('es', 'sombrero')).toBe(0);
    expect(vocabulary.level('es', 'cartera')).toBe(3);
    // The undo itself is not noted as a new change.
    await noted();
    expect(sittings.value.find((x) => x.id === id)!.words).toEqual([]);
  });
});
