// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { PreparedAnalyser, SleepingWorker, tokensBetween, type StartedWorker } from '../src/text/analysers/prepared';
import type { Token } from '../src/text/tokenizer';

type PiecesOf = ConstructorParameters<typeof PreparedAnalyser<string>>[0];
const splitLetters: PiecesOf = { analyse: async (texts: string[]) => texts.map((text) => text.match(/\p{L}+/gu) ?? []) };

/** A stand-in analyser whose pieces are the text's runs of letters, each a word saved in lower case. */
function letterWords(refined: (texts: readonly string[]) => void = () => {}, backend: PiecesOf = splitLetters): PreparedAnalyser<string> {
  const tokens = (text: string, pieces: readonly string[]): Token[] => {
    const out: Token[] = [];
    let position = 0;
    for (const piece of pieces) {
      const at = text.indexOf(piece, position);
      if (at > position) out.push({ text: text.slice(position, at), isWord: false });
      out.push({ text: piece, isWord: true, lemma: piece.toLowerCase() });
      position = at + piece.length;
    }
    if (position < text.length) out.push({ text: text.slice(position), isWord: false });
    return out;
  };
  const segments = function* (text: string) {
    for (const match of text.matchAll(/\p{L}+/gu)) yield { index: match.index, segment: match[0] };
  };
  return new PreparedAnalyser(backend, refined, { name: 'test', tokens, segments });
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
