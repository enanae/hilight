// The number of words at each level in the part shown, as a mark changes it.
import { describe, expect, it } from 'vitest';
import { createOpenSection, type ReadingScreen } from '../src/reader/open-section';
import { createSectionWordIndex } from '../src/reader/section-word-index';
import { createShownPart } from '../src/reader/shown-part';
import { DEFAULT_LEVELS } from '../src/levels/config';

/** A part with the given words, each a span at level 0. */
function partOf(words: string[], countsAs: (word: string) => string) {
  const content = document.createElement('div');
  content.innerHTML = words.map((word) => `<span class="hl-word" data-word="${word}" data-level="0">${word}</span>`).join(' ');
  const spans = [...content.querySelectorAll<HTMLElement>('.hl-word')];
  const open = createOpenSection();
  open.screenAdded({ view: { content } } as unknown as ReadingScreen);
  const part = createShownPart({
    open,
    levels: () => DEFAULT_LEVELS,
    index: createSectionWordIndex(open),
    firstMarkedWord: () => spans[0]!,
    countsAs,
  });
  for (const span of spans) open.spansByWord.set(span.dataset.word!, [span]);
  part.divide();
  return { part, spans };
}

describe('the counts of the part shown', () => {
  it('move by one when a word in two forms is marked', () => {
    const { part, spans } = partOf(['mostraban', 'mostraba'], () => 'mostrar');
    expect(part.counts.value).toMatchObject({ 0: 1, 1: 0 });
    for (const span of spans) span.dataset.level = '1';
    part.countChanged(['mostraban', 'mostraba']);
    expect(part.counts.value).toMatchObject({ 0: 0, 1: 1 });
  });
});
