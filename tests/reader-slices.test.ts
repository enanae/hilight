/**
 * Work in slices (story 23.3): the scheduler, and a long section's words
 * marked a slice at a time, the screenful first, with navigation cancelling
 * stale work and callers that need every word waiting for it or finishing it.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { wordSpans } from '../src/reader/highlighter';
import { createReader, type Reader } from '../src/reader/reader';
import { runSliced } from '../src/reader/slices';
import { setAnalyser, type Analyser } from '../src/text/tokenizer';
import type { Book, Level, Section, VocabChange, WordLevel } from '../src/types';
import type { Vocabulary } from '../src/vocab/vocabulary';

beforeAll(() => {
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

/** A yield the test lets go of: each call waits until release() is called. */
function manualYield() {
  const waiting: (() => void)[] = [];
  return {
    yieldTo: () => new Promise<void>((resolve) => waiting.push(resolve)),
    get pending() {
      return waiting.length;
    },
    /** Let every waiting slice go on, and the work that follows run. */
    async release(times = 1) {
      for (let i = 0; i < times; i++) {
        waiting.splice(0).forEach((resolve) => resolve());
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}

describe('runSliced', () => {
  it('runs steps until the budget is spent, then yields, and reports progress', async () => {
    const gate = manualYield();
    let clock = 0;
    const ran: number[] = [];
    const progress: number[] = [];
    // Each step takes 5 ms; the budget is 12 ms, so a slice runs three steps.
    const job = runSliced(7, (i) => {
      ran.push(i);
      clock += 5;
    }, { budgetMs: 12, yieldTo: gate.yieldTo, now: () => clock, onProgress: (done) => progress.push(done) });
    expect(ran).toEqual([]);
    expect(job.running).toBe(true);
    await gate.release();
    expect(ran).toEqual([0, 1, 2]);
    await gate.release();
    expect(ran).toEqual([0, 1, 2, 3, 4, 5]);
    await gate.release();
    expect(ran).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(progress).toEqual([3, 6, 7]);
    await expect(job.done).resolves.toBe(true);
    expect(job.running).toBe(false);
  });

  it('runs at least one step per slice, however long a step takes', async () => {
    const gate = manualYield();
    let clock = 0;
    const ran: number[] = [];
    runSliced(3, (i) => {
      ran.push(i);
      clock += 100;
    }, { budgetMs: 12, yieldTo: gate.yieldTo, now: () => clock });
    await gate.release();
    expect(ran).toEqual([0]);
  });

  it('runs the rest at once on finish', async () => {
    const gate = manualYield();
    const ran: number[] = [];
    const job = runSliced(5, (i) => ran.push(i), { budgetMs: 0, yieldTo: gate.yieldTo, now: () => 0 });
    await gate.release();
    expect(ran).toEqual([0]);
    job.finish();
    expect(ran).toEqual([0, 1, 2, 3, 4]);
    await expect(job.done).resolves.toBe(true);
    await gate.release();
    expect(ran).toEqual([0, 1, 2, 3, 4]);
  });

  it('runs nothing more once cancelled, and says so', async () => {
    const gate = manualYield();
    const ran: number[] = [];
    const job = runSliced(5, (i) => ran.push(i), { budgetMs: 0, yieldTo: gate.yieldTo, now: () => 0 });
    await gate.release();
    job.cancel();
    await gate.release(3);
    expect(ran).toEqual([0]);
    await expect(job.done).resolves.toBe(false);
    // Finishing a cancelled job does nothing.
    job.finish();
    expect(ran).toEqual([0]);
  });

  it('is done at once with no steps', async () => {
    await expect(runSliced(0, () => {}).done).resolves.toBe(true);
  });
});

// ─── The reader ──────────────────────────────────────────────────────

/** 60 paragraphs of 20 long words, over the length that is marked in slices; paragraph i is laid out at top i * 100. */
const PARAGRAPHS = 60;
const WORDS = 20;
const paragraph = (i: number) => `<p data-i="${i}">${Array.from({ length: WORDS }, (_, k) => `w${i}x${k}${'a'.repeat(16)}`).join(' ')}</p>`;
const LONG: Section['html'] = Array.from({ length: PARAGRAPHS }, (_, i) => paragraph(i)).join('');
const SHORT = '<p>Hello world today</p>';

function fakeBook(sections: string[]) {
  const held = new Map<number, Promise<void>>();
  const book = {
    title: 'T',
    author: 'A',
    language: 'en',
    toc: [],
    sectionCount: sections.length,
    section: vi.fn(async (index: number): Promise<Section> => {
      await held.get(index);
      return { index, html: sections[index]!, css: '' };
    }),
    textBlocks: vi.fn(async (index: number) => [sections[index]!.replace(/<[^>]+>/g, ' ')]),
    resolve: () => null,
    close: vi.fn(),
  } satisfies Book;
  const hold = (index: number) => {
    let release!: () => void;
    held.set(index, new Promise<void>((resolve) => (release = resolve)));
    return release;
  };
  return { book, hold };
}

function fakeVocabulary() {
  const levels = new Map<string, Level>();
  const listeners = new Set<(change: VocabChange) => void>();
  return {
    load: async () => {},
    level: (_language: string, word: string) => levels.get(word) ?? 0,
    levelWord: (_language: string, word: string) => word,
    saved: () => [],
    eachSaved: () => [],
    changedAt: () => undefined,
    set: vi.fn(async (language: string, entries: WordLevel[]) => {
      const previous = entries.map(({ word }) => ({ word, level: levels.get(word) ?? 0 }) as WordLevel);
      for (const { word, level } of entries) levels.set(word, level);
      for (const listener of listeners) listener({ language, entries });
      return previous;
    }),
    importRows: async () => 0,
    exportRows: () => [],
    couldNotRead: () => false,
    inMemory: () => false,
    apart: () => [],
    matchForms: async () => {},
    subscribe: (listener: (change: VocabChange) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } satisfies Vocabulary;
}

/** A box: the screen is 0..800 tall. */
const box = (top: number, height: number, width = 375) =>
  ({ top, bottom: top + height, left: 0, right: width, width, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

let reader: Reader;
let gate: ReturnType<typeof manualYield>;
let vocabulary: ReturnType<typeof fakeVocabulary>;
let scroller: HTMLElement;
let host: HTMLElement;
let detach: () => void;

const content = () => host.shadowRoot!.querySelector<HTMLElement>('.book-content')!;
/** The numbers of the paragraphs whose words are marked. */
const markedParagraphs = () =>
  [...content().querySelectorAll<HTMLElement>('p[data-i]')].filter((p) => p.querySelector('.hl-word')).map((p) => Number(p.dataset.i));

beforeEach(() => {
  gate = manualYield();
  vocabulary = fakeVocabulary();
  reader = createReader({ vocabulary, onDefine: () => {}, slices: { yieldTo: gate.yieldTo, budgetMs: 0, now: () => 0 }, frame: async () => {} });
  scroller = document.createElement('div');
  host = document.createElement('div');
  scroller.append(host);
  document.body.append(scroller);
  // A laid-out page: the scroller is a screen of 800 px, paragraph i is at i * 100.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === scroller) return box(0, 800);
    const i = (this as HTMLElement).dataset?.i;
    if (i !== undefined) return box(Number(i) * 100, 90);
    const p = this.closest?.('p[data-i]') as HTMLElement | null;
    return p ? box(Number(p.dataset.i) * 100, 20) : box(0, 0, 0);
  });
  detach = reader.mount({ scroller, host });
});

afterEach(() => {
  detach();
  scroller.remove();
  vi.restoreAllMocks();
});

describe('a long section', { timeout: 20_000 }, () => {
  it('is shown with the screenful and a screen either side marked, and the rest marked a slice at a time', async () => {
    const { book } = fakeBook([LONG]);
    await reader.open(book, 'en');
    // On screen 0..800, a screen either side: paragraphs 0 to 15 (16 starts at 1600).
    expect(markedParagraphs()).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(reader.marking.value).toBe(true);
    expect(reader.busy.value).toBe(false);
    // Until every word is marked there are no counts.
    expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: 0 });
    // One paragraph per slice (the budget is 0).
    await gate.release();
    expect(markedParagraphs()).toHaveLength(17);
    expect(reader.markProgress.value).toBeCloseTo(17 / 60);
    await gate.release(50);
    expect(markedParagraphs()).toHaveLength(PARAGRAPHS);
    expect(reader.marking.value).toBe(false);
    expect(reader.counts.value).toEqual({ 0: PARAGRAPHS * WORDS, 1: 0, 2: 0 });
  });

  it('marks the blocks after the screen before those above it', async () => {
    const { book } = fakeBook([LONG]);
    // Opened in the middle: the screen shows paragraphs 30 to 37.
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this === scroller) return box(0, 800);
      const p = (this as HTMLElement).dataset?.i !== undefined ? (this as HTMLElement) : (this.closest?.('p[data-i]') as HTMLElement | null);
      return p ? box((Number(p.dataset.i) - 30) * 100, 90) : box(0, 0, 0);
    });
    await reader.open(book, 'en', { sectionIndex: 0, scrollFraction: 0.5 });
    expect(markedParagraphs()).toEqual(Array.from({ length: 24 }, (_, i) => i + 22));
    await gate.release(14);
    expect(markedParagraphs().at(-1)).toBe(59);
    expect(markedParagraphs()[0]).toBe(22);
    await gate.release(30);
    expect(markedParagraphs()[0]).toBe(0);
  });

  it('drops its marking when another section is shown, and marks the new one', async () => {
    const { book } = fakeBook([LONG, SHORT]);
    await reader.open(book, 'en');
    expect(reader.marking.value).toBe(true);
    await reader.nextSection();
    expect(reader.sectionIndex.value).toBe(1);
    expect(reader.marking.value).toBe(false);
    expect(wordSpans(content()).map((s) => s.textContent)).toEqual(['Hello', 'world', 'today']);
    // The old job's slices run nothing into the new section.
    await gate.release(5);
    expect(wordSpans(content())).toHaveLength(3);
    expect(reader.counts.value).toEqual({ 0: 3, 1: 0, 2: 0 });
  });

  it('drops its marking when the book is closed', async () => {
    const { book } = fakeBook([LONG]);
    await reader.open(book, 'en');
    reader.close();
    expect(reader.marking.value).toBe(false);
    await gate.release(5);
    await expect(reader.whenMarked()).resolves.toBeUndefined();
  });
});

describe('a paragraph split otherwise while its section is being marked (a language pack, 23 Dec 2026)', { timeout: 20_000 }, () => {
  afterEach(() => setAnalyser('en', null));

  it('is split again once the section is marked, and no other is', async () => {
    const asked: string[] = [];
    let joined = false;
    setAnalyser('en', {
      tokenize: (text) => {
        asked.push(text);
        return joined ? [{ text, isWord: true }] : [...text.matchAll(/\S+|\s+/g)].map(([part]) => ({ text: part, isWord: part.trim() !== '' }));
      },
    } as Analyser);
    await reader.open(fakeBook([LONG]).book, 'en');
    const third = content().querySelector('p[data-i="3"]')!.textContent!;
    joined = true;
    reader.setLanguage('en', [third]);
    joined = false;
    await gate.release(30);
    joined = true;
    await gate.release(30);
    expect(reader.marking.value).toBe(false);
    expect(asked.filter((text) => text === third)).toHaveLength(2);
    expect(asked.filter((text, i) => asked.indexOf(text) !== i)).toEqual([third]);
    expect(wordSpans(content().querySelector('p[data-i="3"]')!).map((span) => span.textContent)).toEqual([third]);
  });
});

describe('callers while a long section is being marked', { timeout: 20_000 }, () => {
  beforeEach(async () => {
    await reader.open(fakeBook([LONG]).book, 'en');
    expect(reader.marking.value).toBe(true);
  });

  it('whenMarked waits for the last slice', async () => {
    let marked = false;
    void reader.whenMarked().then(() => (marked = true));
    await gate.release(10);
    expect(marked).toBe(false);
    await gate.release(50);
    expect(marked).toBe(true);
  });

  it('Mark known waits for every word, then marks them all', async () => {
    const result = reader.markSectionKnown();
    await gate.release(60);
    const { previous } = await result;
    expect(previous).toHaveLength(PARAGRAPHS * WORDS);
    expect(vocabulary.set).toHaveBeenCalledTimes(1);
    // 1,200 spans are painted at once (more than 2,000 would be painted a slice per frame), then counted.
    await gate.release(10);
    await reader.whenMarked();
    expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: PARAGRAPHS * WORDS });
    expect(wordSpans(content()).every((s) => s.dataset.level === '2')).toBe(true);
  });

  it('Mark known marks nothing when another section was shown meanwhile', async () => {
    const result = reader.markSectionKnown();
    reader.close();
    await gate.release(5);
    expect((await result).previous).toEqual([]);
    expect(vocabulary.set).not.toHaveBeenCalled();
  });

  it('the next word for the popup keys is found past what is marked: only the paragraph it is in is marked first', () => {
    const last = wordSpans(content()).at(-1)!;
    expect(last.textContent).toBe(`w15x${WORDS - 1}${'a'.repeat(16)}`);
    const before = markedParagraphs().length;
    const next = reader.wordBeside(last, 1);
    expect(next?.span.textContent).toBe(`w16x0${'a'.repeat(16)}`);
    // The rest of a long section is left to the marking, which goes on in its slices (Ane, 21 Dec: no lag at Next word).
    expect(reader.marking.value).toBe(true);
    expect(markedParagraphs()).toHaveLength(before + 1);
    // Back again, and on along the paragraph just marked.
    expect(reader.wordBeside(next!.span, -1)?.span).toBe(last);
    expect(reader.wordBeside(next!.span, 1)?.span.textContent).toBe(`w16x1${'a'.repeat(16)}`);
  });

  it('a paragraph marked ahead of the marking is not marked again when it gets there', async () => {
    const last = wordSpans(content()).at(-1)!;
    const next = reader.wordBeside(last, 1)!.span;
    await gate.release(PARAGRAPHS * 2);
    expect(reader.marking.value).toBe(false);
    expect(next.isConnected).toBe(true);
    expect(markedParagraphs()).toHaveLength(PARAGRAPHS);
    expect(wordSpans(content()).filter((s) => s.textContent === next.textContent)).toHaveLength(1);
  });

  it('the word-by-word mode starts on every word of the section: the marking is finished first', () => {
    expect(reader.firstStop()).not.toBeNull();
    expect(reader.marking.value).toBe(false);
    expect(reader.counts.value).toEqual({ 0: PARAGRAPHS * WORDS, 1: 0, 2: 0 });
  });

  it('a level set on a word not yet marked shows when the word is marked', async () => {
    const word = `w50x1${'a'.repeat(16)}`;
    await vocabulary.set('en', [{ word, level: 1 }]);
    await gate.release(60);
    expect(wordSpans(content()).find((s) => s.textContent === word)?.dataset.level).toBe('1');
  });
});

describe('pressing Next twice', () => {
  it('loads the next section once', async () => {
    const { book, hold } = fakeBook([SHORT, SHORT, SHORT]);
    await reader.open(book, 'en');
    const release = hold(1);
    const first = reader.nextSection();
    const second = reader.nextSection();
    expect(second).toBe(first);
    release();
    await first;
    expect(reader.sectionIndex.value).toBe(1);
    expect(book.section.mock.calls.filter(([i]) => i === 1)).toHaveLength(1);
    // A press after it has loaded moves on again.
    await reader.nextSection();
    expect(reader.sectionIndex.value).toBe(2);
  });

  it('a chapter picked from the contents while Next loads replaces it', async () => {
    const { book, hold } = fakeBook([SHORT, SHORT, '<p id="x">Other words</p>']);
    await reader.open(book, 'en');
    const release = hold(1);
    const next = reader.nextSection();
    await reader.goTo({ sectionIndex: 2, fragment: null });
    release();
    await next;
    expect(reader.sectionIndex.value).toBe(2);
    expect(wordSpans(content()).map((s) => s.textContent)).toEqual(['Other', 'words']);
  });
});
