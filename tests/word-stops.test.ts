import { describe, expect, it } from 'vitest';
import { stopsAt } from '../src/reader/word-stops';
import { CHUNK_CLASS } from '../src/phrases/chunks';
import { KNOWN, UNKNOWN } from '../src/types';

function word(text: string, level: number): HTMLElement {
  const span = Object.assign(document.createElement('span'), { className: 'hl-word', textContent: text });
  span.dataset.word = text;
  span.dataset.level = String(level);
  return span;
}

/** A saved phrase drawn around its words, at the phrase's own level. */
function chunk(level: number, ...words: HTMLElement[]): HTMLElement {
  const element = Object.assign(document.createElement('span'), { className: CHUNK_CLASS });
  element.dataset.level = String(level);
  element.append(...words);
  document.body.append(element);
  return element;
}

describe('where Word by word stops', () => {
  it('passes over a known word, unless known words are included', () => {
    const known = word('casa', KNOWN);
    document.body.append(known);
    expect(stopsAt(known, false)).toBe(false);
    expect(stopsAt(known, true)).toBe(true);
    expect(stopsAt(word('perro', UNKNOWN), false)).toBe(true);
  });

  it("stops on a saved phrase that is not known, though its words are known (the owner's \"sin embargo\")", () => {
    const sin = word('sin', KNOWN);
    const embargo = word('embargo', KNOWN);
    chunk(1, sin, embargo);
    expect(stopsAt(sin, false)).toBe(true);
    expect(stopsAt(embargo, false)).toBe(true);
  });

  it('goes by the words themselves in a known saved phrase', () => {
    const de = word('de', UNKNOWN);
    const a = word('a', KNOWN);
    chunk(KNOWN, a, de);
    expect(stopsAt(de, false)).toBe(true);
    expect(stopsAt(a, false)).toBe(false);
  });
});
