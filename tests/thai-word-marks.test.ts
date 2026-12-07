import { describe, expect, it, vi } from 'vitest';
import { padAlongFor } from '../src/phrases/outline';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/** The selectors of book-words.css's rules for word marks that name Japanese. */
function wordRulesFor(css: string, lang: string): string[] {
  return css
    .split('{')
    .map((part) => part.split('}').at(-1)!.trim())
    .filter((selector) => selector.includes('.hl-word') && selector.includes(`:lang(${lang})`));
}

describe('Thai word marks', () => {
  it('stop short of each end as in Chinese and Japanese, so neighbouring words show a break', () => {
    const css = readFileSync('src/styles/book-words.css', 'utf8');
    const japanese = wordRulesFor(css, 'ja');
    expect(japanese.length).toBeGreaterThan(0);
    expect(japanese.filter((selector) => !selector.includes(':lang(th)'))).toEqual([]);
  });

  it('get the close fill of languages without spaces', () => {
    const block = document.createElement('p');
    const thai = document.createElement('span');
    const spanish = document.createElement('span');
    block.lang = 'th';
    block.append(thai);
    const other = document.createElement('p');
    other.lang = 'es';
    other.append(spanish);
    document.body.append(block, other);
    const japanese = document.createElement('span');
    japanese.lang = 'ja';
    document.body.append(japanese);
    expect(padAlongFor(thai)).toBe(padAlongFor(japanese));
    expect(padAlongFor(spanish)).not.toBe(padAlongFor(japanese));
  });
});
