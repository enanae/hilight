/** A place in a section as the characters of text before it (story S3): the same whether or not the words are marked. */
import { describe, expect, it } from 'vitest';
import { textOffsetOf, textPointAt, textOffsets } from '../src/reader/text-place';
import { rememberedPosition, rememberPosition } from '../src/app/state';

function section(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

describe('a place in the text', () => {
  it('counts the characters before a node, across elements', () => {
    const root = section('<h2>Uno</h2><p>dos <i>tres</i> <span id="w">cuatro</span></p>');
    expect(textOffsetOf(root, root.querySelector('#w')!)).toBe('Unodos tres '.length);
  });

  it('finds the same character after the words are wrapped in spans', () => {
    const plain = section('<p>Había una vez un ratón.</p>');
    const marked = section('<p><span>Había</span> <span>una</span> <span>vez</span> <span>un</span> <span>ratón</span>.</p>');
    const offset = 'Había una vez '.length;
    const a = textPointAt(plain, offset)!;
    const b = textPointAt(marked, offset)!;
    expect(a.node.data.slice(a.index, a.index + 2)).toBe('un');
    expect(b.node.data.slice(b.index)).toBe('un');
    expect(textOffsetOf(marked, b.node.parentElement!)).toBe(offset);
  });

  it('is nowhere past the end of the text, or for a place that is not a whole number of characters', () => {
    const root = section('<p>corto</p>');
    expect(textPointAt(root, 5)).toBeNull();
    expect(textPointAt(root, -1)).toBeNull();
    expect(textPointAt(root, 1.5)).toBeNull();
  });
});

describe('the remembered place of a book', () => {
  it('keeps the first word on screen with the section and the fraction', () => {
    rememberPosition('Libro\nAutora', { sectionIndex: 3, scrollFraction: 0.4, textOffset: 1234 });
    expect(rememberedPosition('Libro\nAutora')).toEqual({ sectionIndex: 3, scrollFraction: 0.4, textOffset: 1234 });
  });

  it('is read without one, as places saved before were', () => {
    rememberPosition('Otro\nAutor', { sectionIndex: 1, scrollFraction: 0.2 });
    expect(rememberedPosition('Otro\nAutor')).toEqual({ sectionIndex: 1, scrollFraction: 0.2 });
  });
});

describe('textOffsets', () => {
  it('gives each span the same offset textOffsetOf does, and the text length', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>Él <span>vivía</span> en <b><span>la</span></b></p><p><span>casa</span> grande <span></span></p>';
    const spans = [...root.querySelectorAll('span')];
    const index = textOffsets(root, spans);
    for (const span of spans) expect(index.of(span)).toBe(textOffsetOf(root, span));
    expect(index.total).toBe(root.textContent!.length);
    expect(index.of(root)).toBeUndefined();
  });
});
