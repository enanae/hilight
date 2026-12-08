// A long section opened at its top shows its first screens before the rest is laid out; the rest comes back in slices.
import { describe, expect, it } from 'vitest';
import { createSectionView } from '../src/reader/section-view';

const paragraph = (n: number) => `<p>${`Paragraph ${n} `.repeat(10).trim()}</p>`;
const paragraphs = (count: number) => Array.from({ length: count }, (_, i) => paragraph(i)).join('');

function view() {
  const host = document.createElement('div');
  document.body.append(host);
  return createSectionView(host);
}

const held = (content: HTMLElement) => [...content.querySelectorAll('[data-hl-later]')];

describe('holding back the rest of a long section', () => {
  it('holds the blocks after the first characters, and none without a limit', () => {
    const v = view();
    v.show({ html: paragraphs(40), css: '' } as never, 500);
    const blocks = [...v.content.querySelectorAll('p')];
    expect(held(v.content)[0]).toBe(blocks.find((_, i) => blocks.slice(0, i).reduce((n, q) => n + q.textContent!.length, 0) >= 500));
    expect(held(v.content).at(-1)).toBe(blocks.at(-1));
    v.show({ html: paragraphs(40), css: '' } as never);
    expect(held(v.content)).toEqual([]);
  });

  it('holds the paragraphs inside a chapter wrapper, not the wrapper', () => {
    const v = view();
    v.show({ html: `<div class="chapter"><h2>One</h2><div class="text">${paragraphs(40)}</div></div>`, css: '' } as never, 500);
    expect(held(v.content).length).toBeGreaterThan(30);
    expect(held(v.content).every((element) => element.localName === 'p')).toBe(true);
    expect(v.holds(v.content.querySelector('p:last-child')!.firstChild!)).toBe(true);
    expect(v.holds(v.content.querySelector('p')!.firstChild!)).toBe(false);
  });

  it('puts the held blocks back in order until none is left, and a new section drops the old ones', () => {
    const v = view();
    v.show({ html: paragraphs(40), css: '' } as never, 500);
    const before = held(v.content).length;
    expect(v.putBack(500)).toBe(true);
    const after = held(v.content);
    expect(after.length).toBeLessThan(before);
    expect(after[0]).toBe(v.content.querySelector('p:not([data-hl-later]) ~ p[data-hl-later]'));
    while (v.putBack(500));
    expect(held(v.content)).toEqual([]);
    expect(v.holds(v.content.querySelector('p:last-child')!.firstChild!)).toBe(false);
    v.show({ html: paragraphs(40), css: '' } as never, 500);
    v.show({ html: paragraphs(3), css: '' } as never);
    expect(v.putBack(500)).toBe(false);
  });

  it('reads the book’s alignment of a block when it is put back', () => {
    const v = view();
    v.show({ html: `${paragraphs(10)}<p style="text-align: center">Centred</p>`, css: '' } as never, 200);
    const centred = [...v.content.querySelectorAll('p')].at(-1)!;
    expect(centred.dataset.hlKeepAlign).toBeUndefined();
    while (v.putBack(200));
    expect(centred.dataset.hlKeepAlign).toBe('');
  });
});
