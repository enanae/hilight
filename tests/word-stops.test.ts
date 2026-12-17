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
  it('stops only at the highlighted words, those between Unknown and Known, with the rule "highlighted"', () => {
    const learning = word('ventana', 1);
    const unknown = word('perro', UNKNOWN);
    const known = word('casa', KNOWN);
    document.body.append(learning, unknown, known);
    expect([learning, unknown, known].map((span) => stopsAt(span, 'highlighted'))).toEqual([true, false, false]);
    expect([learning, unknown, known].map((span) => stopsAt(span, 'not-known'))).toEqual([true, true, false]);
    expect([learning, unknown, known].map((span) => stopsAt(span, 'every'))).toEqual([true, true, true]);
    // A saved phrase is highlighted: its words are stops.
    const sin = word('sin', KNOWN);
    chunk(1, sin);
    expect(stopsAt(sin, 'highlighted')).toBe(true);
  });

  it('passes over a known word, unless known words are included', () => {
    const known = word('casa', KNOWN);
    document.body.append(known);
    expect(stopsAt(known, 'not-known')).toBe(false);
    expect(stopsAt(known, 'every')).toBe(true);
    expect(stopsAt(word('perro', UNKNOWN), 'not-known')).toBe(true);
  });

  it("stops on a saved phrase that is not known, though its words are known (the owner's \"sin embargo\")", () => {
    const sin = word('sin', KNOWN);
    const embargo = word('embargo', KNOWN);
    chunk(1, sin, embargo);
    expect(stopsAt(sin, 'not-known')).toBe(true);
    expect(stopsAt(embargo, 'not-known')).toBe(true);
  });

  it('goes by the words themselves in a known saved phrase', () => {
    const de = word('de', UNKNOWN);
    const a = word('a', KNOWN);
    chunk(KNOWN, a, de);
    expect(stopsAt(de, 'not-known')).toBe(true);
    expect(stopsAt(a, 'not-known')).toBe(false);
  });
});
