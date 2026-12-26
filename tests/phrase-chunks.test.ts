import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chunkBlock, chunkPatterns, chunkWordsAround, findChunks, findMarks, unwrapChunks, type ChunkPatterns } from '../src/phrases/chunks';
import { createFormStore } from '../src/phrases/forms';
import { loadPatterns } from '../src/phrases/grammar-patterns';
import { lineFragments, outlineShapes, roundedPath } from '../src/phrases/outline';
import { createChunkSource } from '../src/phrases/recognise';
import type { PhraseChange, PhraseStore, SavedPhrase } from '../src/phrases/store';
import { highlightWords, wordSpans } from '../src/reader/highlighter';
import { createReader } from '../src/reader/reader';
import type { Book, Section, VocabChange } from '../src/types';
import type { Vocabulary } from '../src/vocab/vocabulary';

beforeAll(() => {
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

function row(words: string[], level: 1 | 2 | 3 = 1, saved = '2026-11-30T10:00:00Z'): SavedPhrase {
  return { language: 'es', id: words.join(' '), text: words.join(' '), words, translation: null, sentence: null, book: null, level, saved };
}

const LEMMAS: Record<string, string> = { mostraba: 'mostrar', mostraban: 'mostrar', mostró: 'mostrar', señal: 'señal', señales: 'señal' };
const lemma = (word: string) => LEMMAS[word] ?? word;

const keys = (text: string) => text.split(' ');

describe('findChunks', () => {
  it('finds a saved phrase in another inflection, by dictionary forms in order', () => {
    const patterns = chunkPatterns([row(['no', 'mostraba', 'señales'])], lemma)!;
    expect(findChunks(keys('las paredes no mostraban señales de vida'), patterns)).toEqual([{ start: 2, end: 4, pattern: expect.objectContaining({ id: 'no mostraba señales' }) }]);
    // Another order, or a word between, is not the phrase.
    expect(findChunks(keys('no señales mostraban'), patterns)).toEqual([]);
    expect(findChunks(keys('no mostraban ya señales'), patterns)).toEqual([]);
  });

  it('without the forms, only the words as saved match', () => {
    const patterns = chunkPatterns([row(['no', 'mostraba', 'señales'])], (w) => w)!;
    expect(findChunks(keys('no mostraban señales'), patterns)).toEqual([]);
    expect(findChunks(keys('no mostraba señales'), patterns)).toHaveLength(1);
  });

  it('where occurrences overlap, the longer phrase wins, then the one that starts earlier', () => {
    const patterns = chunkPatterns([row(['de', 'la', 'casa']), row(['la', 'casa', 'de', 'marta']), row(['marta', 'vivía'])], lemma)!;
    const found = findChunks(keys('en la casa de marta vivía'), patterns);
    expect(found.map((m) => [m.start, m.end, m.pattern.id])).toEqual([[1, 4, 'la casa de marta']]);
    const two = chunkPatterns([row(['a', 'b']), row(['b', 'c'])], lemma)!;
    expect(findChunks(keys('a b c'), two).map((m) => m.pattern.id)).toEqual(['a b']);
    // Not overlapping: both.
    expect(findChunks(keys('a b x b c'), two).map((m) => m.pattern.id)).toEqual(['a b', 'b c']);
  });

  it('of two saved phrases on the same words, the one saved with the printed words, then the older', () => {
    const patterns = chunkPatterns([row(['no', 'mostraba', 'señales'], 1, '2026-01-01'), row(['no', 'mostraban', 'señales'], 2, '2026-02-01')], lemma)!;
    expect(findChunks(keys('no mostraban señales'), patterns)[0]!.pattern.id).toBe('no mostraban señales');
    expect(findChunks(keys('no mostró señales'), patterns)[0]!.pattern.id).toBe('no mostraba señales');
  });

  it('reads a word joined from two ("del" is de + el) as its two words, in every language with such words', () => {
    // Ane, 10 Dec: "Muy por debajo del metro" was not the saved "por debajo de".
    const es = chunkPatterns([row(['por', 'debajo', 'de'])], lemma, 'es')!;
    expect(findChunks(keys('muy por debajo del metro'), es).map((m) => [m.start, m.end])).toEqual([[1, 3]]);
    expect(findChunks(keys('por debajo de londres'), es).map((m) => [m.start, m.end])).toEqual([[0, 2]]);
    // Saved with the joined word: its article belongs to what follows, so "de la" is the same phrase.
    const saved = chunkPatterns([row(['por', 'debajo', 'del'])], lemma, 'es')!;
    expect(findChunks(keys('por debajo de la mesa'), saved).map((m) => [m.start, m.end])).toEqual([[0, 2]]);
    expect(findChunks(keys('por debajo del metro'), saved).map((m) => [m.start, m.end])).toEqual([[0, 2]]);
    // Inside the phrase the joined word stands for both: "al final" is "a el final", not "a la final".
    const al = chunkPatterns([row(['al', 'final', 'de'])], lemma, 'es')!;
    expect(findChunks(keys('y al final del día'), al).map((m) => [m.start, m.end])).toEqual([[1, 3]]);
    expect(findChunks(keys('a la final de'), al)).toEqual([]);
    // A phrase is never found starting in the middle of a joined word.
    const el = chunkPatterns([row(['el', 'metro'])], lemma, 'es')!;
    expect(findChunks(keys('debajo del metro'), el)).toEqual([]);
    const fr = chunkPatterns([row(['au', 'lieu', 'de'])], lemma, 'fr')!;
    expect(findChunks(keys('au lieu du pain'), fr).map((m) => [m.start, m.end])).toEqual([[0, 2]]);
    const de = chunkPatterns([row(['in', 'dem', 'moment'])], lemma, 'de')!;
    expect(findChunks(keys('im moment'), de).map((m) => [m.start, m.end])).toEqual([[0, 1]]);
  });

  it('never runs across the end of a sentence, a dash, a quote or a bracket, unless the phrase was saved across one', () => {
    // Ane, 12 Dec: "Tenemos que irnos. Hay mucho que comprar" drew a saved phrase over "irnos. Hay".
    const patterns = chunkPatterns([row(['irnos', 'hay'])], lemma, 'es')!;
    const words = keys('tenemos que irnos hay mucho');
    expect(findChunks(words, patterns)).toHaveLength(1);
    expect(findChunks(words, patterns, undefined, undefined, [false, false, true, false, false])).toEqual([]);
    // A comma is no stop: "Sí, señor" is a phrase.
    const yes = chunkPatterns([row(['sí', 'señor'])], lemma, 'es')!;
    expect(findChunks(keys('sí señor'), yes, undefined, undefined, [false, false])).toHaveLength(1);
    // Saved across a full stop: found across one.
    const title = chunkPatterns([{ ...row(['sr', 'dursley']), text: 'Sr. Dursley' }], lemma, 'es')!;
    expect(findChunks(keys('el sr dursley'), title, undefined, undefined, [false, true, false])).toHaveLength(1);
  });

  it('finds no partial match across a stop either', () => {
    const patterns = chunkPatterns([row(['mostraba', 'señales', 'claras'])], lemma, 'es')!;
    const words = keys('mostraban señales claras');
    expect(findMarks(words, patterns).partials.length + findMarks(words, patterns).chunks.length).toBeGreaterThan(0);
    const stopped = findMarks(keys('mostraban señales y claras'), patterns, undefined, undefined, true, [true, false, false, false]);
    expect(stopped.partials).toEqual([]);
  });

  it('has no patterns without saved phrases', () => {
    expect(chunkPatterns([], lemma)).toBeNull();
  });
});

describe('chunks on the page', () => {
  function page(html: string): HTMLElement {
    const root = document.createElement('div');
    root.className = 'book-content';
    root.innerHTML = html;
    highlightWords(root, 'es', () => 0);
    return root;
  }
  /** Match block by block, as the reader does. */
  function chunkAll(root: HTMLElement, patterns: ChunkPatterns): void {
    for (const block of root.querySelectorAll('p')) chunkBlock([...block.querySelectorAll<HTMLElement>('.hl-word')], patterns);
  }
  const drawn = (root: HTMLElement) => {
    const byChunk = new Map<string, string[]>();
    for (const el of root.querySelectorAll<HTMLElement>('.hl-chunk')) {
      const list = byChunk.get(el.dataset.chunk!) ?? [];
      list.push(el.textContent ?? '');
      byChunk.set(el.dataset.chunk!, list);
    }
    return [...byChunk.values()].map((pieces) => pieces.join(''));
  };

  it('draws no chunk across a full stop on the page (Ane, 12 Dec: "irnos. Hay")', () => {
    const root = page('<p>—Tenemos que irnos. Hay mucho que comprar. Hay que irnos hay.</p>');
    chunkAll(root, chunkPatterns([row(['irnos', 'hay'])], lemma, 'es')!);
    expect(drawn(root)).toEqual(['irnos hay']);
  });

  describe('a grammar pattern given a level (Ane, 25 Dec 2026: marked, and no longer highlighted)', () => {
    const pattern = (text: string, words: string[], level: 1 | 2 | 3 = 1) => ({ ...row(words, level), text });
    beforeAll(() => loadPatterns('es'));

    it('is drawn where the word is another one by its usual form ("fue": ser, or ir)', () => {
      const root = page('<p>Marta fue volando a su casa.</p>');
      const forms = (word: string) => (word === 'fue' ? ['ser', 'ir'] : []);
      chunkAll(root, chunkPatterns([pattern('ir + gerund', ['ir', '-ando'])], (word) => (word === 'fue' ? 'ser' : word), 'es', forms)!);
      expect(drawn(root)).toEqual(['fue']);
    });

    it('is drawn around a phrase saved in its gap, which keeps its own mark', () => {
      const root = page('<p>No come ni pan con queso ni fruta.</p>');
      chunkAll(root, chunkPatterns([row(['pan', 'con', 'queso'], 3), pattern('ni … ni', ['ni', '…', 'ni'])], lemma, 'es')!);
      expect(drawn(root).sort()).toEqual(['nini', 'pan con queso']);
    });

    it('is drawn on the words another saved phrase leaves it', () => {
      const root = page('<p>Hoy volvió a abrir la carta.</p>');
      const forms = (word: string) => (word === 'volvió' ? ['volver'] : []);
      chunkAll(root, chunkPatterns([row(['a', 'abrir', 'la'], 3), pattern('volver a + infinitive', ['volver', 'a', '-ar'])], lemma, 'es', forms)!);
      expect(drawn(root).sort()).toEqual(['a abrir la', 'volvió']);
    });
  });

  it('wraps the words and the spaces between them in one element with the phrase’s level; the words keep theirs', () => {
    const root = page('<p>Las paredes no mostraban señales de vida.</p>');
    chunkAll(root, chunkPatterns([row(['no', 'mostraba', 'señales'], 3)], lemma)!);
    const chunk = root.querySelector<HTMLElement>('.hl-chunk')!;
    expect(chunk.textContent).toBe('no mostraban señales');
    expect(chunk.dataset.level).toBe('3');
    expect(chunk.dataset.phrase).toBe('no mostraba señales');
    expect([...chunk.querySelectorAll<HTMLElement>('.hl-word')].map((s) => s.dataset.level)).toEqual(['0', '0', '0']);
    expect(root.textContent).toBe('Las paredes no mostraban señales de vida.');
  });

  it('stays within one block of text', () => {
    const root = page('<p>Las paredes no</p><p>mostraban señales de vida.</p>');
    chunkAll(root, chunkPatterns([row(['no', 'mostraba', 'señales'])], lemma)!);
    expect(root.querySelector('.hl-chunk')).toBeNull();
  });

  it('crosses markup as several pieces of one chunk, found together from any word', () => {
    const root = page('<p>Las paredes <em>no mostraban</em> señales de vida.</p>');
    chunkAll(root, chunkPatterns([row(['no', 'mostraba', 'señales'])], lemma)!);
    expect(drawn(root)).toEqual(['no mostraban señales']);
    expect(root.querySelectorAll('.hl-chunk').length).toBeGreaterThan(1);
    const senales = wordSpans(root).find((s) => s.textContent === 'señales')!;
    expect(chunkWordsAround(senales)!.words.map((s) => s.textContent)).toEqual(['no', 'mostraban', 'señales']);
    expect(root.querySelector('em')!.textContent).toBe('no mostraban');
    unwrapChunks(root);
    expect(root.querySelector('.hl-chunk')).toBeNull();
    expect(root.innerHTML).toContain('<em>');
    expect(root.textContent).toBe('Las paredes no mostraban señales de vida.');
  });
});

describe('the chunk source', () => {
  afterEach(() => vi.useRealTimers());

  function fakeStore(rows: SavedPhrase[]) {
    const listeners = new Set<(change: PhraseChange) => void>();
    let list = rows;
    const store = {
      load: async () => {},
      get: (_l: string, id: string) => list.find((r) => r.id === id),
      list: () => list,
      put: async () => null,
      remove: async () => null, restore: async () => {},
      importRows: async () => 0,
      exportRows: () => list,
      couldNotRead: () => false, isWaiting: () => false,
      subscribe: (listener: (change: PhraseChange) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    } satisfies PhraseStore;
    const change = (next: SavedPhrase[]) => {
      list = next;
      for (const l of listeners) l({ language: 'es', ids: [] });
    };
    return { store, change };
  }

  it('is read first, then says so; a phrase saved or removed is announced', async () => {
    const { store, change } = fakeStore([row(['no', 'mostraba', 'señales'])]);
    const source = createChunkSource(store, createFormStore({ read: async () => new Map(), write: async () => {} }));
    const heard: string[] = [];
    source.subscribe((language) => heard.push(language));
    expect(source.patterns('es')).toBeNull();
    await vi.waitFor(() => expect(heard).toEqual(['es']));
    expect(source.patterns('es')?.byFirst.get('no')).toHaveLength(1);
    change([]);
    expect(heard).toEqual(['es', 'es']);
    expect(source.patterns('es')).toBeNull();
  });

  it('a dictionary form that arrives later is announced once, when it could make an occurrence', async () => {
    vi.useFakeTimers();
    const { store } = fakeStore([row(['no', 'mostraba', 'señales'])]);
    const write = vi.fn(async () => {});
    const forms = createFormStore({ read: async () => new Map([['mostraba', 'mostrar']]), write });
    const source = createChunkSource(store, forms, 50);
    const heard: string[] = [];
    source.subscribe((language) => heard.push(language));
    source.patterns('es');
    await vi.runAllTimersAsync();
    expect(heard).toEqual(['es']);
    const patterns = source.patterns('es')!;
    expect(findChunks(keys('no mostraban señales'), patterns)).toEqual([]);
    // A form of no use to any phrase is not announced.
    forms.learn('es', 'casas', 'casa', true);
    // Two that matter, close together: one announcement.
    forms.learn('es', 'mostraban', 'mostrar', true);
    forms.learn('es', 'mostró', 'mostrar');
    await vi.advanceTimersByTimeAsync(60);
    expect(heard).toEqual(['es', 'es']);
    expect(findChunks(keys('no mostraban señales'), source.patterns('es')!)).toHaveLength(1);
    expect(write).toHaveBeenCalledWith('es', new Map([['mostraban', 'mostrar']]));
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('a phrase given only its definition is not announced: it matches as before', async () => {
    const saved = row(['no', 'mostraba', 'señales']);
    const { store, change } = fakeStore([saved]);
    const source = createChunkSource(store, createFormStore({ read: async () => new Map(), write: async () => {} }));
    const heard: string[] = [];
    source.subscribe((language) => heard.push(language));
    source.patterns('es');
    await vi.waitFor(() => expect(heard).toEqual(['es']));
    change([{ ...saved, translation: 'showed no signs' }]);
    expect(heard).toEqual(['es']);
    change([{ ...saved, translation: 'showed no signs', level: 2 }]);
    expect(heard).toEqual(['es', 'es']);
  });

  it('names the words whose forms arrived, so that only the blocks holding them are matched again', async () => {
    vi.useFakeTimers();
    const { store } = fakeStore([row(['no', 'mostraba', 'señales'])]);
    const forms = createFormStore({ read: async () => new Map([['mostraba', 'mostrar']]), write: async () => {} });
    const source = createChunkSource(store, forms, 50);
    const heard: (readonly string[] | undefined)[] = [];
    // A listener reads the patterns when told, as the reader does.
    source.subscribe((language, words) => heard.push(words) && source.patterns(language));
    source.patterns('es');
    await vi.runAllTimersAsync();
    forms.learn('es', 'mostraban', 'mostrar', true);
    forms.learn('es', 'mostró', 'mostrar');
    await vi.advanceTimersByTimeAsync(60);
    expect(heard).toEqual([undefined, ['mostraban', 'mostró']]);
  });
});

describe('the reader draws chunks', () => {
  function fakeVocabulary(): Vocabulary {
    return {
      load: async () => {},
      level: () => 0,
      levelWord: (_language: string, word: string) => word,
      saved: () => [],
      eachSaved: () => [],
      changedAt: () => undefined,
      set: async () => [],
      importRows: async () => 0,
      exportRows: () => [],
      couldNotRead: () => false,
      inMemory: () => false,
      apart: () => [],
      matchForms: async () => {},
      subscribe: (_listener: (change: VocabChange) => void) => () => {},
    };
  }

  it('as the section is shown, and again when a form arrives', async () => {
    const book = {
      title: 'T',
      author: 'A',
      language: 'es',
      toc: [],
      sectionCount: 1,
      section: async (index: number): Promise<Section> => ({ index, html: '<p>El suelo no mostraba señales. Las paredes no mostraban señales.</p>', css: '' }),
      textBlocks: async () => ['El suelo no mostraba señales. Las paredes no mostraban señales.'],
      resolve: () => null,
      close: () => {},
    } satisfies Book;
    const forms = createFormStore({ read: async () => new Map([['mostraba', 'mostrar']]), write: async () => {} });
    const rows = [row(['no', 'mostraba', 'señales'])];
    const store = {
      load: async () => {},
      get: () => undefined,
      list: () => rows,
      put: async () => null,
      remove: async () => null, restore: async () => {},
      importRows: async () => 0,
      exportRows: () => rows,
      couldNotRead: () => false, isWaiting: () => false,
      subscribe: () => () => {},
    } satisfies PhraseStore;
    const reader = createReader({ vocabulary: fakeVocabulary(), onDefine: () => {}, chunks: createChunkSource(store, forms, 0), frame: async () => {} });
    const scroller = document.createElement('div');
    const host = document.createElement('div');
    scroller.append(host);
    document.body.append(scroller);
    const detach = reader.mount({ scroller, host });
    await reader.open(book, 'es');
    const content = host.shadowRoot!.querySelector('.book-content')!;
    const texts = () => [...content.querySelectorAll('.hl-chunk')].map((c) => c.textContent);
    await vi.waitFor(() => expect(texts()).toEqual(['no mostraba señales']));
    forms.learn('es', 'mostraban', 'mostrar');
    await vi.waitFor(() => expect(texts()).toEqual(['no mostraba señales', 'no mostraban señales']));
    detach();
    scroller.remove();
  });
});

describe('the selection outline', () => {
  it('joins lines that overlap along the line into one shape, and leaves apart those that do not', () => {
    const line = (left: number, right: number, top: number) => ({ left, right, top, bottom: top + 20 });
    // The end of one line and the start of the next, overlapping: one shape.
    const joined = outlineShapes(lineFragments([line(100, 300, 0), line(0, 150, 30)], false), 0);
    expect(joined).toHaveLength(1);
    // (A point may repeat where an edge has no length; roundedPath drops it.)
    expect(joined[0]).toEqual([[100, 0], [300, 0], [300, 25], [150, 25], [150, 25], [150, 50], [0, 50], [0, 25], [100, 25]]);
    // Not overlapping: two.
    expect(outlineShapes(lineFragments([line(200, 300, 0), line(0, 50, 30)], false), 0)).toHaveLength(2);
    // Boxes of one line are joined first.
    expect(lineFragments([line(0, 40, 0), line(45, 90, 1)], false)).toEqual([{ a0: 0, a1: 90, b0: 0, b1: 21 }]);
  });

  it('follows each line\'s own text when the boxes of neighbouring lines overlap (five lines, a short third line)', () => {
    // Line pitch 24 px, each box 28 px tall (a font's box taller than the line, as Safari gives with tight spacing).
    const ends = [340, 350, 120, 345, 200];
    const boxes = ends.flatMap((right, i) => {
      const top = i * 24 - 2;
      const left = i === 0 ? 150 : 0;
      // Two words per line, the gap between them left out.
      const middle = (left + right) / 2;
      return [{ left, right: middle - 4, top, bottom: top + 28 }, { left: middle + 4, right, top, bottom: top + 28 }];
    });
    const lines = lineFragments(boxes, false);
    expect(lines.map((l) => [l.a0, l.a1])).toEqual([[150, 340], [0, 350], [0, 120], [0, 345], [0, 200]]);
    const shapes = outlineShapes(lines, 0);
    expect(shapes).toHaveLength(1);
    // The far side of the shape, line by line: no point past a line's last word while beside that line.
    const shape = shapes[0]!;
    for (const [i, line] of lines.entries()) {
      const top = i === 0 ? line.b0 : (lines[i - 1]!.b1 + line.b0) / 2;
      const bottom = i === lines.length - 1 ? line.b1 : (line.b1 + lines[i + 1]!.b0) / 2;
      const beside = shape.filter(([, b]) => b > top + 0.5 && b < bottom - 0.5);
      for (const [a] of beside) expect(a).toBeLessThanOrEqual(line.a1);
      expect(shape.some(([a, b]) => a === line.a1 && b >= top && b <= bottom)).toBe(true);
    }
  });

  it('runs down the columns in vertical text, from right to left', () => {
    const column = (x: number, top: number, bottom: number) => ({ left: x, right: x + 20, top, bottom });
    const lines = lineFragments([column(100, 50, 300), column(70, 0, 80)], true);
    expect(lines.map((l) => -l.b1)).toEqual([100, 70]);
  });

  it('draws rounded corners and drops points on straight edges', () => {
    const d = roundedPath([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]], 2);
    expect(d.match(/Q/g)).toHaveLength(4);
    expect(d.endsWith('Z')).toBe(true);
  });
});
