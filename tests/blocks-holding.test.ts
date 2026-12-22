import { describe, expect, it } from 'vitest';
import { blocksHolding, MAX_WORDS } from '../src/reader/blocks-holding';

function chapter(paragraphs: string[]): { content: HTMLElement; index: Map<string, HTMLElement[]>; blocks: HTMLElement[] } {
  const content = document.createElement('div');
  const index = new Map<string, HTMLElement[]>();
  const blocks = paragraphs.map((text) => {
    const p = document.createElement('p');
    for (const word of text.split(' ')) {
      const span = document.createElement('span');
      span.className = 'hl-word';
      span.textContent = word;
      p.append(span, ' ');
      index.set(word, [...(index.get(word) ?? []), span]);
    }
    content.append(p);
    return p;
  });
  document.body.append(content);
  return { content, index, blocks };
}

describe('blocks holding words', () => {
  it('gives each block holding a word once, from the block on screen on, then those before it', () => {
    const { content, index, blocks } = chapter(['no mostraba', 'el gato', 'mostraba señales', 'casa', 'no hay']);
    const onScreen = index.get('casa')![0]!;
    expect(blocksHolding(['mostraba', 'no'], index, content, onScreen)).toEqual([blocks[4], blocks[0], blocks[2]]);
    expect(blocksHolding(['mostraba', 'no'], index, content, null)).toEqual([blocks[0], blocks[2], blocks[4]]);
  });

  it('gives none for many words: every block is matched again', () => {
    const { content, index } = chapter(['a b']);
    expect(blocksHolding(Array.from({ length: MAX_WORDS + 1 }, (_, i) => `w${i}`), index, content, null)).toBeNull();
  });
});
