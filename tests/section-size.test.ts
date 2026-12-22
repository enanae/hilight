import { describe, expect, it } from 'vitest';
import { sectionSize } from '../src/reader/section-size';

describe('sectionSize', () => {
  it('weighs text in a language with spaces by its HTML length', () => {
    const html = '<p>Había una vez un niño que vivía cerca del mar.</p>';
    expect(sectionSize(html)).toBe(html.length);
  });

  it('weighs a Chinese chapter as the Spanish one of as many words', () => {
    // About 3,000 words each: 6,000 characters of Chinese against 21,000 of Spanish HTML.
    const chinese = `<p>${'他们一起走到了河边。'.repeat(600)}</p>`;
    const spanish = `<p>${'Ellos fueron juntos al río. '.repeat(750)}</p>`;
    expect(sectionSize(chinese)).toBeGreaterThan(20_000);
    expect(sectionSize(spanish)).toBeGreaterThan(20_000);
    expect(sectionSize('<p>他们一起走到了河边。</p>')).toBeLessThan(100);
  });

  it('weighs Japanese kana and Thai as scripts without spaces', () => {
    expect(sectionSize('ひらがな')).toBeGreaterThan(4 * 3);
    expect(sectionSize('ภาษาไทย')).toBeGreaterThan(7);
  });
});
