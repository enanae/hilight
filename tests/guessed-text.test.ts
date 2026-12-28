/** @vitest-environment jsdom */
// Pages are counted on the paragraphs that have a place on the page. Paragraphs off it counted as lying at the
// window's top: a chapter of 40 screens was measured as 211 (simulated readers, 27 Dec 2026).
import { beforeEach, describe, expect, it } from 'vitest';
import { guessedText, paragraphText } from '../src/reader/guessed-text';

/** Paragraphs of ten letters, each 100 px high, from `top` down; one off the page has no box, as with display: none. */
function page(top: number, blocks: string[], long = false): HTMLElement {
  const content = document.createElement('div');
  if (long) content.dataset.hlLong = '';
  let at = top;
  for (const attribute of blocks) {
    const paragraph = document.createElement('p');
    paragraph.innerHTML = '<span>tenletters</span>';
    if (attribute) paragraph.setAttribute(attribute, '');
    const offPage = attribute !== '' && attribute !== 'data-hl-laid';
    const box = offPage ? new DOMRect(0, 0, 0, 0) : new DOMRect(0, at, 300, 100);
    if (!offPage) at += 100;
    paragraph.getBoundingClientRect = () => box;
    content.append(paragraph);
  }
  return content;
}

beforeEach(() => {
  globalThis.DOMRect ??= class {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get top() { return this.y; }
    get bottom() { return this.y + this.height; }
  } as unknown as typeof DOMRect;
});

describe('the paragraphs pages are counted on', () => {
  it.each(['data-hl-empty', 'data-hl-far', 'data-hl-later'])('leave out one that is off the page (%s)', (off) => {
    const { drawn, charsOffPage } = paragraphText(page(3000, ['', off, '', '']));
    expect(drawn).toEqual({ height: 300, chars: 30 });
    expect(charsOffPage).toBe(10);
  });

  it('measure a paragraph scrolled past up to the next one on the page, over any off it', () => {
    expect(paragraphText(page(-5000, ['', 'data-hl-empty', ''])).drawn.height).toBe(200);
  });

  it('leave them out of the text of guessed height too', () => {
    expect(guessedText(page(3000, ['data-hl-laid', '', 'data-hl-far', ''], true))).toEqual({ height: 200, chars: 20 });
  });
});
