/**
 * A section answer is parsed once, however many readers of it there are in a look-up: the pages of the most common
 * words are the largest (Chinese 一: 1.3 MB of HTML, a quarter of a second to parse on a phone), and one look-up read
 * the same answer up to three times (crash red team, 21 Dec 2026).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seeTarget } from '../src/dictionary/wiktionary-see';
import { sectionRoot, sectionsFromPageHtml, withoutUnreadParts } from '../src/dictionary/wiktionary-page';

const answer = () => ({ parse: { text: { '*': '<div class="mw-parser-output"><h3>Noun</h3><ol><li>water</li></ol></div>' } } });

afterEach(() => vi.restoreAllMocks());

describe('a section answer', () => {
  it('is parsed once for all who read it', () => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    const data = answer();
    sectionsFromPageHtml(data);
    seeTarget(data);
    expect(sectionRoot(data)).toBe(sectionRoot(data));
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it('is parsed again when it is another answer', () => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    sectionRoot(answer());
    sectionRoot(answer());
    expect(parse).toHaveBeenCalledTimes(2);
  });
});

describe('withoutUnreadParts', () => {
  const h = (level: number, title: string) => `<div class="mw-heading mw-heading${level}"><h${level} id="${title}">${title}</h${level}><span>edit</span></div>`;

  it('leaves out each list of other words up to the next heading of its level or higher, and keeps the rest', () => {
    const html = `${h(3, 'Etymology')}<p>From old.</p>${h(4, 'Noun')}<ol><li>water</li></ol>${h(5, 'Synonyms')}<ul><li>aqua</li></ul>${h(6, 'Dialects')}<p>x</p>${h(5, 'Usage notes')}<p>Rare.</p>${h(4, 'Compounds')}<ul><li>水果</li></ul>${h(4, 'Verb')}<ol><li>to water</li></ol>`;
    const kept = withoutUnreadParts(html);
    expect(kept).toContain('water</li>');
    expect(kept).toContain('Rare.');
    expect(kept).toContain('to water');
    expect(kept).not.toContain('aqua');
    expect(kept).not.toContain('Dialects');
    expect(kept).not.toContain('水果');
  });

  it('leaves a page without such lists as it is', () => {
    const html = `${h(4, 'Noun')}<ol><li>water</li></ol>`;
    expect(withoutUnreadParts(html)).toBe(html);
  });
});
