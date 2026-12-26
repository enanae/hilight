import { describe, expect, it, vi } from 'vitest';
import { FAR } from '../src/reader/far-text';
import { stopsAt, wordOnAdjacentLine } from '../src/reader/word-stops';
import { CHUNK_CLASS, wrapPatternChunk } from '../src/phrases/chunks';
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
  it('stops at every word with the rule "every" (M), and at the Unknown and highlighted words by default (Ane, 18 Dec)', () => {
    const learning = word('ventana', 1);
    const unknown = word('perro', UNKNOWN);
    const known = word('casa', KNOWN);
    const name = word('Marta', UNKNOWN);
    name.dataset.name = '';
    document.body.append(learning, unknown, known, name);
    expect([learning, unknown, known, name].map((span) => stopsAt(span, 'not-known'))).toEqual([true, true, false, false]);
    expect([learning, unknown, known, name].map((span) => stopsAt(span, 'every'))).toEqual([true, true, true, true]);
  });

  it('passes over a known word, unless known words are included', () => {
    const known = word('casa', KNOWN);
    document.body.append(known);
    expect(stopsAt(known, 'not-known')).toBe(false);
    expect(stopsAt(known, 'every')).toBe(true);
    expect(stopsAt(word('perro', UNKNOWN), 'not-known')).toBe(true);
  });

  it("stops once at a saved phrase that is not known, at its first word, though its words are known (Ane, 26 Dec: \"Stop once on the phrase\")", () => {
    const [sin, embargo, unknown] = [word('sin', KNOWN), word('embargo', KNOWN), word('perro', UNKNOWN)];
    chunk(1, sin, embargo, unknown);
    expect([sin, embargo, unknown].map((span) => stopsAt(span, 'not-known'))).toEqual([true, false, false]);
    expect([sin, embargo, unknown].map((span) => stopsAt(span, 'every'))).toEqual([true, true, true]);
  });

  it('passes over a known saved phrase whole, though a word of it is unknown', () => {
    const [a, de] = [word('a', KNOWN), word('de', UNKNOWN)];
    chunk(KNOWN, a, de);
    expect([a, de].map((span) => stopsAt(span, 'not-known'))).toEqual([false, false]);
  });

  it("stops at the words in a pattern's gap, and once at the pattern's own words around them", () => {
    const [first, gap, last] = [word('一邊', UNKNOWN), word('閒逛', UNKNOWN), word('一邊', UNKNOWN)];
    const paragraph = document.createElement('p');
    paragraph.append(first, gap, last);
    document.body.append(paragraph);
    wrapPatternChunk([[first, first], [last, last]], { id: 'both', words: [], forms: [], level: 1, order: 0 });
    expect([first, gap, last].map((span) => stopsAt(span, 'not-known'))).toEqual([true, true, false]);
  });
});

describe('stepping to the line below or above', () => {
  /** Words at [text, left, top, height]; with no place, a word that the browser has not laid out. */
  function lines(...words: [text: string, box?: [left: number, top: number, height?: number]][]): HTMLElement[] {
    return words.map(([text, box]) => {
      const span = word(text, UNKNOWN);
      const rects = box ? [new DOMRect(box[0], box[1], 30, box[2] ?? 10)] : [];
      vi.spyOn(span, 'getClientRects').mockReturnValue(rects as unknown as DOMRectList);
      return span;
    });
  }
  /** The word that a step from word `at` lands on, inside the words from `from` up to `to`. */
  const step = (spans: HTMLElement[], at: number, dir: 1 | -1, { from = 0, to = spans.length } = {}) =>
    wordOnAdjacentLine(spans, { at, from, to }, dir, false, 'not-known', spans[at]!)?.textContent ?? null;

  const farParagraph = (...spans: HTMLElement[]) => {
    const paragraph = document.createElement('p');
    paragraph.setAttribute(FAR, '');
    paragraph.append(...spans);
  };

  it('takes raised or smaller letters as on the same line', () => {
    const spans = lines(['nota', [0, 0, 8]], ['uno', [40, 0, 20]], ['dos', [0, 30, 20]]);
    expect(step(spans, 0, 1)).toBe('dos');
    expect(step(spans, 2, -1)).toBe('nota');
  });

  it('stops at the nearest line that has a word to stop at, though a later one has a word right below', () => {
    const spans = lines(['uno', [100, 0]], ['dos', [0, 20]], ['tres', [100, 40]]);
    expect(step(spans, 0, 1)).toBe('dos');
    expect(step(spans, 2, -1)).toBe('dos');
  });

  it('goes on into a paragraph that is not laid out yet only when no line nearer has a word to stop at', () => {
    const near = lines(['uno', [0, 0]], ['dos', [0, 20]], ['lejos']);
    farParagraph(near[2]!);
    expect(step(near, 0, 1)).toBe('dos');
    expect(step(near, 1, 1)).toBe('lejos');
  });

  it('stays inside the chapter that holds the word', () => {
    const spans = lines(['uno', [0, 0]], ['dos', [0, 20]], ['tres', [0, 40]]);
    expect(step(spans, 1, 1, { to: 2 })).toBeNull();
    expect(step(spans, 1, -1, { from: 1 })).toBeNull();
  });

  it('goes nowhere from a word that has no place on the page', () => {
    expect(step(lines(['uno'], ['dos', [0, 20]]), 0, 1)).toBeNull();
  });
});
