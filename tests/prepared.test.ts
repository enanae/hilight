// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { asideFromTheBook } from '../src/text/analysers/aside';
import { analyserBookText } from '../src/text/analysers/index';
import { asRead, isKeptWhole, KEPT_BOOKS, KeptSplits, type SplitShelf } from '../src/text/analysers/kept-splits';
import { endTurn, holdBackPacks, onPackProgress, takeTurn, turnHolder } from '../src/big-workers';
import { PreparedAnalyser, readyForBook, SleepingWorker, type StartedWorker } from '../src/text/analysers/prepared';
import { tokensBetween } from '../src/text/analysers/tokens-between';
import type { Token } from '../src/text/tokenizer';

type PiecesOf = ConstructorParameters<typeof PreparedAnalyser<string>>[0];
const splitLetters: PiecesOf = { analyse: async (texts: string[]) => texts.map((text) => text.match(/\p{L}+/gu) ?? []) };

/** A stand-in analyser whose pieces are the text's runs of letters, each a word saved in lower case. */
function letterWords(
  refined: (texts: readonly string[]) => void = () => {},
  backend: PiecesOf = splitLetters,
  lemmaOf: (piece: string) => string = (piece) => piece.toLowerCase(),
  remakeable = false,
): PreparedAnalyser<string> {
  const tokens = (text: string, pieces: readonly string[]): Token[] => {
    const out: Token[] = [];
    let position = 0;
    for (const piece of pieces) {
      const at = text.indexOf(piece, position);
      if (at > position) out.push({ text: text.slice(position, at), isWord: false });
      out.push({ text: piece, isWord: true, lemma: lemmaOf(piece) });
      position = at + piece.length;
    }
    if (position < text.length) out.push({ text: text.slice(position), isWord: false });
    return out;
  };
  const segments = function* (text: string) {
    for (const match of text.matchAll(/\p{L}+/gu)) yield { index: match.index, segment: match[0] };
  };
  return new PreparedAnalyser(backend, refined, { name: 'test', version: 'test-1', tokens, segments, remakeable });
}

describe('PreparedAnalyser', () => {
  it('uses the words of a block split with its white space collapsed for the page text it came from', async () => {
    const analyser = letterWords();
    // The book's block, as blockTexts gives it, and the page's text of the same paragraph.
    await analyser.prepare(['Ein Satz. Noch einer']);
    const page = '\n  Ein Satz.\n　Noch  einer \n';
    const tokens = analyser.tokenize(page);
    expect(tokens.map((t) => t.text).join('')).toBe(page);
    expect(tokens.filter((t) => t.isWord).map((t) => [t.text, t.lemma])).toEqual([
      ['Ein', 'ein'],
      ['Satz', 'satz'],
      ['Noch', 'noch'],
      ['einer', 'einer'],
    ]);
  });

  it('answers a new text once, after a book is split when nothing was kept to read before it (23 Dec 2026)', async () => {
    // Asked for without end, a text would hold this test for good: the thirtieth time ends it.
    let askedFor = 0;
    const analyser = letterWords(() => {}, splitLetters);
    const tokenize = analyser.tokenize.bind(analyser);
    analyser.tokenize = (text) => {
      if (++askedFor > 30) throw new Error('asked for again and again');
      return tokenize(text);
    };
    await analyser.readKeptInSlices();
    await analyser.prepare(Array.from({ length: 100 }, (_, i) => `Satz ${i} im Buch`));
    analyser.tokenize('Ein neues Wort');
    await analyser.readKeptInSlices();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(askedFor).toBeLessThanOrEqual(2);
    expect(analyser.tokenize('Ein neues Wort').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['ein', 'neues', 'wort']);
  });

  it('makes the words again from the same pieces once a setting they follow changes, without asking the worker (Chinese script)', async () => {
    let upper = false;
    const analyse = vi.fn(splitLetters.analyse);
    const analyser = letterWords(() => {}, { analyse }, (piece) => (upper ? piece.toUpperCase() : piece.toLowerCase()), true);
    await analyser.prepare(['Ein Satz']);
    expect(analyser.tokenize('Ein Satz').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['ein', 'satz']);
    upper = true;
    analyser.remake();
    expect(analyser.tokenize('Ein Satz').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['EIN', 'SATZ']);
    expect(analyse).toHaveBeenCalledTimes(1);
  });

  it('keeps characters outside the basic plane in place', async () => {
    const analyser = letterWords();
    await analyser.prepare(['𠮷野 家']);
    const page = '𠮷野\n家';
    expect(analyser.tokenize(page).map((t) => [t.text, t.isWord])).toEqual([
      ['𠮷野', true],
      ['\n', false],
      ['家', true],
    ]);
  });

  it('tells the page only the texts the worker split otherwise than the page was given', async () => {
    vi.useFakeTimers();
    try {
      const told: string[][] = [];
      const analyser = letterWords((texts) => told.push([...texts]));
      await analyser.prepare(['Ein Satz']);
      // Every word already known, with its dictionary form: the page was given what the worker answers.
      analyser.tokenize('Satz Ein');
      await vi.runAllTimersAsync();
      expect(told).toEqual([]);
      // A new word: the page was given it without its dictionary form.
      analyser.tokenize('Neu Satz');
      await vi.runAllTimersAsync();
      expect(told).toEqual([['Neu Satz']]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says which words are its last word on a text, and which a guess until the worker answers', async () => {
    const analyser = letterWords();
    await analyser.prepare(['Ein Satz.']);
    expect(['Ein Satz.', ' Ein\nSatz. ', '1917', 'Noch einer.'].map((text) => analyser.isSettled(text))).toEqual([true, true, true, false]);
  });

  it('answers a sentence of a split paragraph, a word and a dictionary form without the worker once it has ended', async () => {
    let asked: string[] = [];
    const worker = { running: true, analyse: async (texts: string[]) => ((asked = [...asked, ...texts]), splitLetters.analyse(texts)) };
    const analyser = letterWords(() => {}, worker);
    await analyser.prepare(['Ein Satz. Noch  einer hier.']);
    await analyser.prepareDictionaryForms();
    expect(asked).toContain('satz');
    worker.running = false;
    asked = [];
    // A sentence of the paragraph (the page's own white space), a printed word, a dictionary form.
    expect(analyser.tokenize('Noch einer hier.').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['noch', 'einer', 'hier']);
    expect(analyser.tokenize('Satz').map((t) => t.lemma)).toEqual(['satz']);
    expect(analyser.tokenize('satz').map((t) => t.lemma)).toEqual(['satz']);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(asked).toEqual([]);
    // A word never seen starts it again.
    analyser.tokenize('Neu hier');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(asked).toEqual(['Neu hier']);
  });

  it('reads kept pieces a little at a time for a text that needs every word seen, then tells the page (red team, 22 Dec 2026)', async () => {
    const refined: string[][] = [];
    const worker = { running: false, analyse: vi.fn(splitLetters.analyse) };
    const analyser = letterWords((texts) => refined.push([...texts]), worker);
    const texts = Array.from({ length: 3000 }, (_, i) => `Absatz ${i} mit Wort${String.fromCharCode(97 + (i % 26))}`);
    analyser.restore([asRead({ texts, pieces: await splitLetters.analyse(texts) })]);
    // A text found in no kept paragraph: the page gets an answer at once, before all 3,000 are made into words.
    const first = analyser.tokenize('Wortz mit Wortq');
    expect(first.map((t) => t.text).join('')).toBe('Wortz mit Wortq');
    expect(first.find((t) => t.text === 'Wortz')?.lemma).toBeUndefined();
    await vi.waitFor(() => expect(refined).toEqual([['Wortz mit Wortq']]));
    expect(analyser.tokenize('Wortz mit Wortq').find((t) => t.text === 'Wortz')?.lemma).toBe('wortz');
    // Every word was seen in the kept paragraphs: the ended worker was not started.
    expect(worker.analyse).not.toHaveBeenCalled();
  });

  it("keeps the shown book's blocks however many other texts are split (100,000 saved words, Ane 20 Dec 2026)", async () => {
    const analyse = vi.fn(splitLetters.analyse);
    const refined = vi.fn();
    const analyser = letterWords(refined, { analyse });
    analyser.holdBook(['Der Hund schläft.']);
    await analyser.prepare(['Der Hund schläft.']);
    const words = Array.from({ length: 61_000 }, (_, i) => `wort${String.fromCharCode(97 + (i % 26))}${i.toString(36)}`.replace(/\d/g, 'x') + i);
    await analyser.prepare(words);
    analyse.mockClear();
    expect(analyser.tokenize('Der Hund schläft.').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['der', 'hund', 'schläft']);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(analyse).not.toHaveBeenCalled();
    expect(refined).not.toHaveBeenCalled();
  });

  it('takes the tokens of a part of a text only where it does not cut a word', () => {
    const tokens = [
      { text: 'Ein', isWord: true },
      { text: '. ', isWord: false },
      { text: 'Satz', isWord: true },
    ];
    expect(tokensBetween(tokens, 5, 9)).toEqual([{ text: 'Satz', isWord: true }]);
    expect(tokensBetween(tokens, 0, 4)).toEqual([{ text: 'Ein', isWord: true }, { text: '.', isWord: false }]);
    expect(tokensBetween(tokens, 1, 9)).toBeUndefined();
  });
});

describe('SleepingWorker', () => {
  function fakeWorker(): StartedWorker<string> & { ended: boolean } {
    const started = {
      ended: false,
      worker: { terminate: () => void (started.ended = true) } as unknown as Worker,
      backend: { analyse: async (texts: string[]) => texts.map((text) => [text]) },
    };
    return started;
  }

  it('ends the worker once unasked for a while, gives its memory back, and starts it again for the next text', async () => {
    vi.useFakeTimers();
    try {
      const first = fakeWorker();
      const second = fakeWorker();
      const start = vi.fn(async () => second);
      const worker = new SleepingWorker(start, first, 1000);
      expect(await worker.analyse(['a'])).toEqual([['a']]);
      await vi.advanceTimersByTimeAsync(999);
      expect(first.ended).toBe(false);
      expect(worker.running).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      expect(first.ended).toBe(true);
      expect(worker.running).toBe(false);
      expect(await worker.analyse(['b'])).toEqual([['b']]);
      expect(start).toHaveBeenCalledTimes(1);
      worker.stop();
      await vi.advanceTimersByTimeAsync(0);
      expect(second.ended).toBe(true);
      await expect(worker.analyse(['c'])).rejects.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not end the worker while a text is being split', async () => {
    vi.useFakeTimers();
    try {
      const first = fakeWorker();
      let finish: (pieces: string[][]) => void = () => {};
      first.backend = { analyse: () => new Promise((resolve) => (finish = resolve)) };
      const worker = new SleepingWorker(async () => fakeWorker(), first, 1000);
      const answer = worker.analyse(['long']);
      await vi.advanceTimersByTimeAsync(5000);
      expect(first.ended).toBe(false);
      finish([['long']]);
      await answer;
      await vi.advanceTimersByTimeAsync(1000);
      expect(first.ended).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

/** A shelf in memory, standing in for the browser's file cache. */
function memoryShelf(): SplitShelf & { stored: Map<string, string> } {
  const stored = new Map<string, string>();
  return {
    stored,
    read: async (key) => stored.get(key) ?? null,
    write: async (key, value) => void stored.set(key, value),
    keys: async () => [...stored.keys()],
    remove: async (key) => void stored.delete(key),
  };
}

/** How many parts of books are kept; the shelf also has a list of the books last opened, and their names. */
const partsOn = (shelf: { stored: Map<string, string> }): number => [...shelf.stored.keys()].filter((key) => /\/\d+$/.test(key)).length;

describe('a book opened again (Ane, 15 Dec 2026: the language pack loaded at every launch)', () => {
  const BOOK = ['Ein Satz. Noch einer hier.', 'Der zweite Absatz.'];
  const SHARES = { downloaded: 0.8, started: 0.9 };

  /** One launch of the app with the book shown: how often the worker started, and what it was asked to split. */
  async function launch(shelf: SplitShelf, book: readonly string[] = BOOK, whenAsked: (texts: readonly string[]) => void = () => {}, blocks = async () => [...book]) {
    analyserBookText.blocks = blocks;
    const asked: string[] = [];
    let starts = 0;
    const worker = new SleepingWorker<string>(async () => {
      starts++;
      return { worker: { terminate() {} } as unknown as Worker, backend: { analyse: async (texts) => (asked.push(...texts), whenAsked(texts), splitLetters.analyse(texts)) } };
    });
    // A dictionary form whose own dictionary form is another word again, as some of Kiwi's are (내주다 → 내주).
    const analyser = letterWords(() => {}, worker, (piece) => [...piece].reverse().join(''));
    const progress: number[] = [];
    const loaded = await readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', shelf), SHARES, (fraction) => progress.push(fraction));
    await analyser.prepareDictionaryForms();
    return { analyser, loaded, asked, starts: () => starts, progress };
  }

  it('opens without starting the language pack, from the splits kept the first time', async () => {
    const shelf = memoryShelf();
    const first = await launch(shelf);
    expect(first.starts()).toBe(1);
    expect(first.asked).toContain('Der zweite Absatz.');
    first.loaded.release();

    const again = await launch(shelf);
    expect(again.starts()).toBe(0);
    expect(again.asked).toEqual([]);
    expect(again.progress).toEqual([1]);
    // The page's words are the same as the first time: a paragraph, a sentence of one, a dictionary form.
    expect(again.analyser.tokenize('Der zweite Absatz.')).toEqual(first.analyser.tokenize('Der zweite Absatz.'));
    expect(again.analyser.tokenize('Noch einer hier.').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['hcoN', 'renie', 'reih']);
    expect(again.analyser.tokenize('ztaS').map((t) => t.lemma)).toEqual(['Satz']);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(again.starts()).toBe(0);
    again.loaded.release();
  });

  it('kept whole under its name, opens without its text being read (23 Dec 2026)', async () => {
    const shelf = memoryShelf();
    let shown: string | null = null;
    analyserBookText.naming = () => () => shown;
    try {
      // On the shelf only once it is open, as a book just added is.
      const first = await launch(shelf, BOOK, () => (shown = 'shelf-1'));
      await vi.waitFor(async () => expect(await isKeptWhole('de', 'shelf-1', shelf)).toBe(true));
      expect(first.loaded.holdsWhole!('shelf-1')).toBe(true);
      first.loaded.release();

      const blocks = vi.fn(async () => [...BOOK]);
      const again = await launch(shelf, BOOK, undefined, blocks);
      expect(blocks).not.toHaveBeenCalled();
      expect(again.starts()).toBe(0);
      expect(again.loaded.holdsWhole!('shelf-1')).toBe(true);
      for (const text of BOOK) expect(again.analyser.tokenize(text)).toEqual(first.analyser.tokenize(text));
      again.loaded.release();

      // Another file, or a version that splits text otherwise, has another name: found by its text, and named then.
      shown = 'shelf-1, longer';
      const changed = await launch(shelf, BOOK, undefined, blocks);
      expect(blocks).toHaveBeenCalled();
      expect(changed.starts()).toBe(0);
      await vi.waitFor(async () => expect(await isKeptWhole('de', 'shelf-1, longer', shelf)).toBe(true));
      expect(await isKeptWhole('de', 'shelf-1', shelf)).toBe(false);
      changed.loaded.release();
    } finally {
      analyserBookText.naming = () => () => null;
    }
  });

  it('kept whole under its name, is taken up by a pack in use for another book, without its text (23 Dec 2026)', async () => {
    const shelf = memoryShelf();
    const other = ['Ein anderes Buch.', 'Es ist kurz.'];
    analyserBookText.naming = () => () => 'other';
    try {
      const first = await launch(shelf, other);
      await vi.waitFor(async () => expect(await isKeptWhole('de', 'other', shelf)).toBe(true));
      first.loaded.release();

      analyserBookText.naming = () => () => 'shelf-1';
      const { loaded, analyser, asked } = await launch(shelf);
      const askedForFirst = asked.length;
      expect(await loaded.openNamed!('no such book')).toBe(false);
      expect(loaded.holdsWhole!('shelf-1')).toBe(true);
      expect(await loaded.openNamed!('other')).toBe(true);
      expect(loaded.holdsWhole!('other')).toBe(true);
      expect(analyser.tokenize(other[0]!)).toEqual(first.analyser.tokenize(other[0]!));
      expect(asked).toHaveLength(askedForFirst);
      // Gone back to, neither is read from the device again.
      await loaded.openNamed!('shelf-1');
      const read = vi.spyOn(shelf, 'read');
      expect(await loaded.openNamed!('other')).toBe(true);
      expect(await loaded.openNamed!('shelf-1')).toBe(true);
      expect(read).not.toHaveBeenCalled();
      loaded.release();
    } finally {
      analyserBookText.naming = () => () => null;
    }
  });

  it('keeps a split with the book it was made for when another is shown before it ends', async () => {
    let answer = () => {};
    const analyser = letterWords(() => {}, {
      analyse: async (texts) => {
        await new Promise<void>((resolve) => (answer = resolve));
        return splitLetters.analyse(texts);
      },
    });
    const kept: Record<string, string[]> = { first: [], second: [] };
    const bookOf = (name: string) => ({ parts: [], add: async (part: { texts: string[] }) => (kept[name]!.push(...part.texts), true), keptWholeAs: async () => {} });
    analyser.keepIn(bookOf('first'));
    const split = analyser.prepare(BOOK);
    await new Promise((resolve) => setTimeout(resolve, 0));
    analyser.keepIn(bookOf('second'));
    answer();
    await split;
    expect(kept).toEqual({ first: BOOK, second: [] });
  });

  it('is found by its text when parts of it are gone from the device', async () => {
    const shelf = memoryShelf();
    analyserBookText.naming = () => () => 'shelf-1';
    try {
      (await launch(shelf)).loaded.release();
      for (const key of await shelf.keys()) if (/\/\d+$/.test(key)) await shelf.remove(key);
      expect(await new KeptSplits<string>('de', 'test-1', shelf).openNamed('shelf-1')).toBeNull();
      const again = await launch(shelf);
      expect(again.asked).toEqual(expect.arrayContaining(BOOK));
      again.loaded.release();
    } finally {
      analyserBookText.naming = () => () => null;
    }
  });

  it('is not called whole when there was no room for a part of it', async () => {
    const shelf = memoryShelf();
    const write = shelf.write.bind(shelf);
    shelf.write = async (key, value) => (key.endsWith('/0') ? Promise.reject(new Error('no room')) : write(key, value));
    const book = await new KeptSplits<string>('de', 'test-1', shelf).open(BOOK);
    await book.add({ texts: BOOK, pieces: await splitLetters.analyse(BOOK) });
    await book.add({ texts: [], pieces: [], forms: 'all' });
    await book.keptWholeAs('shelf-1');
    expect(await isKeptWhole('de', 'shelf-1', shelf)).toBe(false);
  });

  it('makes no words of it before the page asks, when its dictionary forms were kept too (22 Dec 2026)', async () => {
    const shelf = memoryShelf();
    (await launch(shelf)).loaded.release();
    const lemmaOf = vi.fn((piece: string) => piece.toLowerCase());
    const worker = new SleepingWorker<string>(() => Promise.reject(new Error('not needed')));
    const analyser = letterWords(() => {}, worker, lemmaOf);
    const loaded = await readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', shelf), SHARES, () => {});
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(lemmaOf).not.toHaveBeenCalled();
    expect(analyser.tokenize('Der zweite Absatz.')).toHaveLength(6);
    expect(lemmaOf).toHaveBeenCalledTimes(3);
    loaded.release();
  });

  it('still looks for its dictionary forms when only saved words were kept with it', async () => {
    const shelf = memoryShelf();
    const kept = await new KeptSplits<string>('de', 'test-1', shelf).open(BOOK);
    await kept.add({ texts: BOOK, pieces: await splitLetters.analyse(BOOK) });
    await kept.add({ texts: ['apfel'], pieces: [['apfel']], forms: true });
    const asked: string[] = [];
    const worker = new SleepingWorker<string>(async () => ({
      worker: { terminate() {} } as unknown as Worker,
      backend: { analyse: async (texts) => (asked.push(...texts), splitLetters.analyse(texts)) },
    }));
    const analyser = letterWords(() => {}, worker);
    const loaded = await readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', shelf), SHARES, () => {});
    await vi.waitFor(() => expect(asked).toContain('satz'));
    loaded.release();
  });

  it('splits saved words without taking the place of the book shown, whose splits are kept as before', async () => {
    const shelf = memoryShelf();
    const { loaded, analyser } = await launch(shelf);
    const booksKept = () => shelf.keys().then((keys) => new Set(keys.map((key) => key.split('/').slice(0, 3).join('/'))));
    const before = await booksKept();
    await loaded.prepareWords?.(['Apfel']);
    expect(analyser.tokenize('Apfel').map((t) => t.lemma)).toEqual(['lefpA']);
    expect(await booksKept()).toEqual(before);
    loaded.release();
    // The next launch needs the language pack for none of them.
    expect((await launch(shelf)).starts()).toBe(0);
  });

  it('sends no paragraph to the worker twice when the page asks for it while its book is being split (23 Dec 2026)', async () => {
    const refined: string[][] = [];
    const asked: string[] = [];
    let answer = () => {};
    const analyser = letterWords((texts) => refined.push([...texts]), {
      analyse: async (texts) => {
        asked.push(...texts);
        await new Promise<void>((resolve) => (answer = resolve));
        return splitLetters.analyse(texts);
      },
    });
    const split = analyser.prepare(BOOK);
    // The page's own spacing of a paragraph, and the paragraph as the book's read asks for it.
    analyser.tokenize(` ${BOOK[0]}\n`);
    analyser.tokenize(BOOK[0]!);
    await new Promise((resolve) => setTimeout(resolve, 0));
    answer();
    await split;
    expect(asked).toEqual(BOOK);
    // Both were guessed without dictionary forms: the page is told of both, once.
    await vi.waitFor(() => expect(refined).toEqual([[` ${BOOK[0]}\n`, BOOK[0]]]));
  });

  it('is not set to work on a book that is not open (the start page compares books, 23 Dec 2026)', async () => {
    const analyse = vi.fn(splitLetters.analyse);
    const analyser = letterWords(() => {}, { analyse });
    await analyser.prepare(['Ein Satz']);
    const words = asideFromTheBook(() => analyser.tokenize('Ein Buch')).filter((token) => token.isWord);
    expect(words.map((token) => [token.text, token.lemma])).toEqual([['Ein', 'ein'], ['Buch', undefined]]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(analyse).toHaveBeenCalledTimes(1);
  });

  it('makes the words of a long book a little at a time, not all in one go (23 Dec 2026)', async () => {
    const tokens = vi.fn((text: string): Token[] => [{ text, isWord: true }]);
    const analyser = new PreparedAnalyser<string>(splitLetters, () => {}, { name: 'test', version: 'test-1', tokens, segments: () => [] });
    const book = Array.from({ length: 5_000 }, (_, i) => `Absatz ${i}`);
    await analyser.prepare(book);
    expect(tokens.mock.calls.length).toBeLessThan(book.length);
    expect(analyser.isSettled(book.at(-1)!)).toBe(true);
    await analyser.readKeptInSlices();
    expect(tokens).toHaveBeenCalledTimes(book.length);
  });

  it('stops splitting a book that is closed, and splits only the rest when it is opened again (23 Dec 2026)', async () => {
    const shelf = memoryShelf();
    const long = Array.from({ length: 200 }, (_, i) => `Kapitel ${i} geht weiter.`);
    const closed = new AbortController();
    const first = await launch(shelf, BOOK, (texts) => texts.includes(long[50]!) && closed.abort());
    await first.loaded.prepare!(long, closed.signal);
    const done = first.asked.filter((text) => long.includes(text));
    expect(done.length).toBeGreaterThan(50);
    expect(done.length).toBeLessThan(long.length);
    first.loaded.release();

    const again = await launch(shelf, long);
    expect(again.asked.filter((text) => long.includes(text))).toEqual(long.slice(done.length));
    again.loaded.release();
  });

  it('splits the rest of a book opened again while the split of its first opening is still stopping (25 Dec 2026)', async () => {
    const long = Array.from({ length: 200 }, (_, i) => `Kapitel ${i} geht weiter.`);
    const closed = new AbortController();
    const asked: string[] = [];
    let answer = () => {};
    const analyser = letterWords(() => {}, {
      analyse: async (texts) => {
        asked.push(...texts);
        if (!closed.signal.aborted) await new Promise<void>((resolve) => (answer = resolve));
        return splitLetters.analyse(texts);
      },
    });
    const first = analyser.prepare(long, undefined, false, closed.signal);
    closed.abort();
    const again = analyser.prepare(long);
    answer();
    await Promise.all([first, again]);
    expect(analyser.unsplit(long)).toEqual([]);
    expect(asked).toEqual(long);
  });

  it('carries on from the parts kept when the first split of a long book was cut short, with the same words (red team, 22 Dec 2026)', async () => {
    // 2,500 paragraphs; a word is a name of the book once two paragraphs use it, wherever they are in the book.
    const book = Array.from({ length: 2_500 }, (_, i) => (i === 10 || i === 2_400 ? `Para ${i} Anansi spoke.` : `Para ${i} said little.`));
    analyserBookText.blocks = async () => [...book];
    const shelf = memoryShelf();
    const open = async (failAfter = Infinity) => {
      const asked: string[] = [];
      const backend: PiecesOf = {
        analyse: async (texts) => {
          if (asked.length >= failAfter) throw new Error('the page ran out of memory');
          asked.push(...texts);
          return splitLetters.analyse(texts);
        },
      };
      const worker = new SleepingWorker<string>(async () => ({ worker: { terminate() {} } as unknown as Worker, backend }));
      const seen = new Map<string, number>();
      let names = new Set<string>();
      const learner = {
        observe: (_texts: readonly string[], pieces: readonly (readonly string[])[]) =>
          pieces.forEach((list) => new Set(list).forEach((piece) => seen.set(piece, (seen.get(piece) ?? 0) + 1))),
        settle: () => {
          const found = [...seen].filter(([piece, count]) => count === 2 && piece === 'Anansi').map(([piece]) => piece);
          found.forEach((name) => names.add(name));
          seen.clear();
          return found;
        },
        kept: () => [...names].sort(),
        restore: (kept: unknown) => (names = new Set(kept as string[])),
      };
      const tokens = (_text: string, pieces: readonly string[]): Token[] => pieces.map((piece) => ({ text: piece, isWord: true, lemma: names.has(piece) ? `name:${piece}` : piece.toLowerCase() }));
      const analyser = new PreparedAnalyser<string>(worker, () => {}, { name: 'test', version: 'test-1', tokens, segments: () => [], book: learner });
      const loaded = readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', shelf), { downloaded: 0.8, started: 0.9 }, () => {});
      return { loaded: await loaded.catch((error: Error) => error), asked, analyser };
    };

    const cut = await open(1_200);
    expect(cut.loaded).toBeInstanceOf(Error);
    // The first thousand paragraphs were kept before the page closed: they are written a little at a time.
    await vi.waitFor(() => expect(partsOn(shelf)).toBe(1));
    const again = await open();
    expect(again.loaded).not.toBeInstanceOf(Error);
    // Only the paragraphs not kept are split; the rest of what the worker is asked is the book's dictionary forms.
    expect(again.asked.filter((text) => book.includes(text))).toEqual(book.slice(1_000));
    // Anansi is a name of the book as when it is split in one go: its two paragraphs were split in different visits.
    expect(again.analyser.tokenize('Para 10 Anansi spoke.').find((t) => t.text === 'Anansi')?.lemma).toBe('name:Anansi');
  });

  it('ends a pack that stopped answering as soon as its load is given up, so that the next one need not wait for it', async () => {
    analyserBookText.blocks = async () => ['Para Hasen liefen.'];
    const terminate = vi.fn();
    const analyse = vi.fn(() => new Promise<string[][]>(() => {}));
    const worker = new SleepingWorker<string>(async () => ({ worker: { terminate } as unknown as Worker, backend: { analyse } }));
    const analyser = new PreparedAnalyser<string>(worker, () => {}, { name: 'test', version: 'test-1', tokens: () => [], segments: () => [] });
    const givenUp = new AbortController();
    void readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', memoryShelf()), { downloaded: 0.8, started: 0.9 }, () => {}, givenUp.signal).catch(() => {});
    await vi.waitFor(() => expect(analyse).toHaveBeenCalled());
    expect(turnHolder()).toBe(worker);

    givenUp.abort();
    expect(turnHolder()).toBeNull();
    await vi.waitFor(() => expect(terminate).toHaveBeenCalled());
  });

  it('gives the words kept for a book without starting the pack while packs are held back, and carries on once they are not (red team, 22 Dec 2026)', async () => {
    const book = Array.from({ length: 2_500 }, (_, i) => `Para ${i} Hasen liefen.`);
    analyserBookText.blocks = async () => [...book];
    const shelf = memoryShelf();
    // An earlier test's book goes on being kept in the background (its dictionary forms): on a busy machine a part of it
    // was counted here (CI, 23 Dec 2026). Counted from when none has come for a while.
    let lastProgress = Date.now();
    onPackProgress(() => (lastProgress = Date.now()));
    await vi.waitFor(() => expect(Date.now() - lastProgress).toBeGreaterThan(200), { timeout: 10_000, interval: 25 });
    let progress = 0;
    onPackProgress(() => progress++);
    let held = false;
    holdBackPacks(() => held);
    const open = async (failAfter = Infinity) => {
      const asked: string[] = [];
      let starts = 0;
      const backend: PiecesOf = {
        analyse: async (texts) => {
          if (asked.length >= failAfter) throw new Error('the page ran out of memory');
          asked.push(...texts);
          return splitLetters.analyse(texts);
        },
      };
      const worker = new SleepingWorker<string>(async () => (starts++, { worker: { terminate() {} } as unknown as Worker, backend }));
      worker.what = { kind: 'pack', language: 'de' };
      const tokens = (_text: string, pieces: readonly string[]): Token[] => pieces.map((piece) => ({ text: piece, isWord: true, lemma: `form:${piece}` }));
      const analyser = new PreparedAnalyser<string>(worker, () => {}, { name: 'test', version: 'test-1', tokens, segments: () => [] });
      const loaded = await readyForBook(analyser, worker, new KeptSplits<string>('de', 'test-1', shelf), { downloaded: 0.8, started: 0.9 }, () => {}).catch((error: Error) => error);
      return { loaded, asked, analyser, starts: () => starts };
    };
    try {
      const cut = await open(1_200);
      expect(cut.loaded).toBeInstanceOf(Error);
      // Only the part written to the device, a little at a time, counts as getting further.
      await vi.waitFor(() => expect(partsOn(shelf)).toBe(1));
      await vi.waitFor(() => expect(progress).toBe(1));

      held = true;
      const light = await open();
      expect(light.loaded).not.toBeInstanceOf(Error);
      expect(light.starts()).toBe(0);
      // A kept paragraph has the pack's words; one not kept is split the simpler way, and nothing is asked of the worker.
      expect(light.analyser.tokenize(book[5]!).find((t) => t.text === 'Hasen')?.lemma).toBe('form:Hasen');
      expect(light.analyser.tokenize(book[2_000]!).some((t) => t.lemma === 'form:Hasen')).toBe(false);
      if (!(light.loaded instanceof Error)) await light.loaded.prepare?.(book);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(light.starts()).toBe(0);
      expect(light.asked).toEqual([]);

      // Turned back on: the same analyser carries on from what was kept.
      held = false;
      if (!(light.loaded instanceof Error)) await light.loaded.prepare?.(book);
      expect(light.asked.filter((text) => book.includes(text))).toEqual(book.slice(1_000));
      expect(light.analyser.tokenize(book[2_000]!).find((t) => t.text === 'Hasen')?.lemma).toBe('form:Hasen');
    } finally {
      holdBackPacks(() => false);
      onPackProgress(() => {});
    }
  });

  it('starts the language pack only for what was never split', async () => {
    const shelf = memoryShelf();
    (await launch(shelf)).loaded.release();
    // The same text is the same book; a book with another paragraph is another book, split afresh.
    const changed = await launch(shelf, [...BOOK, 'Ganz neu.']);
    expect(changed.starts()).toBe(1);
    changed.loaded.release();
    const third = await launch(shelf, [...BOOK, 'Ganz neu.']);
    expect(third.starts()).toBe(0);
    third.loaded.release();
  });

  it('keeps the last few books opened, and none split by another version of the language pack', async () => {
    const shelf = memoryShelf();
    for (let i = 0; i <= KEPT_BOOKS; i++) (await launch(shelf, [`Buch ${'a'.repeat(i + 1)}`])).loaded.release();
    const books = (version: string) => new Set([...shelf.stored.keys()].filter((key) => key.replace("~2", "").startsWith(`de/${version}/`)).map((key) => key.split('/')[2]));
    expect(books('test-1').size).toBe(KEPT_BOOKS);
    await shelf.write('de/test-0/old/0', JSON.stringify({ texts: [], pieces: [] }));
    (await launch(shelf)).loaded.release();
    expect(books('test-0').size).toBe(0);
  });

  it("keeps the other language pack's splits of the last few books beside its own, and hands over those of the book shown", async () => {
    const shelf = memoryShelf();
    const small = () => new KeptSplits<string>('ja', 'small', shelf, { version: 'large', use: () => {} });
    await (await small().open(BOOK)).add({ texts: BOOK, pieces: [['ein'], ['der']] });
    const given: string[][][] = [];
    const large = new KeptSplits<string, string>('ja', 'large', shelf, { version: 'small', use: (parts) => void given.push(parts.flatMap((part) => part.texts.map((_, i) => part.piecesOf(i)))) });
    await large.open(BOOK);
    await large.open(['Ein anderes Buch.']);
    expect(given).toEqual([[['ein'], ['der']], []]);
    expect((await small().open(BOOK)).parts).toHaveLength(1);
    // Each pack holds no more books than before.
    for (let i = 0; i < KEPT_BOOKS; i++) await large.open([`Buch ${i}`]);
    expect((await small().open(BOOK)).parts).toEqual([]);
  });
});

describe('SleepingWorker without a first worker', () => {
  it('starts asleep and starts the worker when woken or asked', async () => {
    const start = vi.fn(async () => ({ worker: { terminate() {} } as unknown as Worker, backend: { analyse: async (texts: string[]) => texts.map((text) => [text]) } }));
    const worker = new SleepingWorker<string>(start);
    expect(worker.running).toBe(false);
    await worker.wake();
    expect(worker.running).toBe(true);
    expect(await worker.analyse(['a'])).toEqual([['a']]);
    expect(start).toHaveBeenCalledTimes(1);
    worker.stop();
  });
});

describe('SleepingWorker and a built-in voice', () => {
  it('never run at once: the voice waits while the pack answers, the pack ends as soon as its answer is given', async () => {
    let finish: (pieces: string[][]) => void = () => {};
    let terminated = false;
    const worker = new SleepingWorker<string>(async () => ({
      worker: { terminate: () => void (terminated = true) } as unknown as Worker,
      backend: { analyse: () => new Promise<string[][]>((resolve) => (finish = resolve)) },
    }));
    const answer = worker.analyse(['long']);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(turnHolder()).toBe(worker);
    const voice = { sleepNow: () => {} };
    let voiceStarted = false;
    const turn = takeTurn(voice).then(() => (voiceStarted = true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(voiceStarted).toBe(false);
    expect(terminated).toBe(false);
    finish([['long']]);
    await answer;
    await turn;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(terminated).toBe(true);
    expect(worker.running).toBe(false);
    expect(turnHolder()).toBe(voice);
    endTurn(voice);
    worker.stop();
  });
});
