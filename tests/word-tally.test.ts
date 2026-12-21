/**
 * The words of a part are counted whole once, and after a mark only the words it changed are counted again
 * (src/reader/word-tally.ts). Counting again must always give what a whole count gives.
 */
import { describe, expect, it } from 'vitest';
import { createWordTally, type TallyInput } from '../src/reader/word-tally';
import type { Level } from '../src/types';

interface Page {
  spans: HTMLElement[];
  byWord: Map<string, HTMLElement[]>;
}

function page(words: string[], levels: Record<string, Level> = {}): Page {
  const root = document.createElement('div');
  const byWord = new Map<string, HTMLElement[]>();
  const spans = words.map((word) => {
    const span = document.createElement('span');
    span.dataset.word = word;
    span.dataset.level = String(levels[word] ?? 0);
    root.append(span);
    byWord.set(word, [...(byWord.get(word) ?? []), span]);
    return span;
  });
  return { spans, byWord };
}

const SOURCE = ['section'];

function input(spans: HTMLElement[], keys: Record<string, string> = {}, left: Set<string> = new Set()): TallyInput {
  return {
    source: SOURCE,
    spans,
    keyOf: (word) => keys[word] ?? word,
    counts: (span) => !left.has(span.dataset.word ?? ''),
    shownOf: (span) => Number(span.dataset.level) as Level,
    empty: () => ({ 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }),
  };
}

function mark(on: Page, word: string, level: Level): void {
  for (const span of on.byWord.get(word) ?? []) span.dataset.level = String(level);
}

describe('counting a part', () => {
  it('counts each dictionary word once, at the level of its first span', () => {
    const on = page(['la', 'casa', 'la', 'casas', 'perro'], { casa: 3, casas: 1 });
    const counts = createWordTally().all(input(on.spans, { casas: 'casa' }));
    expect(counts).toEqual({ 0: 2, 1: 0, 2: 0, 3: 1, 4: 0, 5: 0 });
  });

  it('moves one count when one word is marked', () => {
    const on = page(['la', 'casa', 'la', 'perro']);
    const tally = createWordTally();
    tally.all(input(on.spans));
    mark(on, 'la', 4);
    expect(tally.again(SOURCE, ['la'], (word) => on.byWord.get(word))).toEqual({ 0: 2, 1: 0, 2: 0, 3: 0, 4: 1, 5: 0 });
  });

  it('counts everything again when another part or section was counted', () => {
    const on = page(['la']);
    const tally = createWordTally();
    tally.all(input(on.spans));
    expect(tally.again(['another section'], ['la'], (word) => on.byWord.get(word))).toBeNull();
  });

  it('counts everything again when a word now counts as another dictionary word', () => {
    const on = page(['casas', 'casa']);
    const keys: Record<string, string> = {};
    const tally = createWordTally();
    tally.all(input(on.spans, keys));
    keys.casas = 'casa';
    expect(tally.again(SOURCE, ['casas'], (word) => on.byWord.get(word))).toBeNull();
  });

  it('passes over a word with no span in the part', () => {
    const on = page(['la', 'casa']);
    const other = page(['perro']);
    const tally = createWordTally();
    const before = tally.all(input(on.spans));
    mark(other, 'perro', 2);
    expect(tally.again(SOURCE, ['perro'], (word) => on.byWord.get(word) ?? other.byWord.get(word))).toEqual(before);
  });

  it('gives what a whole count gives after any run of marks', () => {
    // A seeded walk: words, forms joined under dictionary words, words left out, and marks of every kind.
    let seed = 7;
    const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const vocabulary = Array.from({ length: 40 }, (_, i) => `w${i}`);
    const keys = Object.fromEntries(vocabulary.filter(() => random() < 0.3).map((word) => [word, vocabulary[Math.floor(random() * 10)]!]));
    const left = new Set(vocabulary.filter(() => random() < 0.1));
    const words = Array.from({ length: 400 }, () => vocabulary[Math.floor(random() * vocabulary.length)]!);
    const on = page(words);
    const part = on.spans.slice(50, 350);
    const tally = createWordTally();
    tally.all(input(part, keys, left));
    for (let step = 0; step < 300; step++) {
      const changed = Array.from({ length: 1 + Math.floor(random() * 3) }, () => vocabulary[Math.floor(random() * vocabulary.length)]!);
      for (const word of changed) mark(on, word, Math.floor(random() * 6) as Level);
      const again = tally.again(SOURCE, changed, (word) => on.byWord.get(word));
      expect(again).toEqual(createWordTally().all(input(part, keys, left)));
    }
  });
});
