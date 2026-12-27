// The word in focus can wear another word's level while its panel is open (src/app/context-word.ts), and is painted after
// the words are counted: a mark on such a word left the number of Learning words as it was (27 Dec 2026).
import { describe, expect, it } from 'vitest';
import { createShownPart } from '../src/reader/shown-part';
import { DEFAULT_LEVELS } from '../src/levels/config';

/** A part with the given words, each a span at level 0, and the levels the vocabulary has for them. */
function partOf(words: string[], levelOf: (word: string) => number, countsAs: (word: string) => string) {
  const content = document.createElement('div');
  content.innerHTML = words.map((word) => `<span class="hl-word" data-word="${word}" data-level="0">${word}</span>`).join(' ');
  const spans = [...content.querySelectorAll<HTMLElement>('.hl-word')];
  const part = createShownPart({
    content: () => content,
    entries: () => [],
    levels: () => DEFAULT_LEVELS,
    firstVisibleWord: () => spans[0]!,
    partOf: () => 0,
    partSpans: () => spans,
    levelOf,
    countsAs,
    spansOf: (word) => spans.filter((span) => span.dataset.word === word),
  });
  part.divide();
  return { part, spans };
}

describe('the counts of the part shown', () => {
  it('count a marked word in focus by its own level, before it is painted', () => {
    const levels = new Map<string, number>();
    const { part, spans } = partOf(['mostraban', 'mostraba'], (word) => levels.get(word) ?? 0, () => 'mostrar');
    expect(part.counts.value).toMatchObject({ 0: 1, 1: 0 });
    // The panel is on the first; the mark reaches both, and only the second is painted yet.
    spans[0]!.dataset.follows = 'mostrar';
    for (const word of ['mostraban', 'mostraba']) levels.set(word, 1);
    spans[1]!.dataset.level = '1';
    part.countChanged(['mostraban', 'mostraba']);
    expect(part.counts.value).toMatchObject({ 0: 0, 1: 1 });
  });
});
