import { describe, expect, it } from 'vitest';
import { patternPiecesIn } from '../src/phrases/also-seen';
import { loadPatterns } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const row = (language: string, text: string, words: string[]): SavedPhrase => ({ language, id: words.join(' '), text, words, translation: null, sentence: null, book: null, level: 2, saved: '' });
const FORMS: Record<string, string> = { volvió: 'volver', volviera: 'volver' };
const formOf = (word: string) => FORMS[word] ?? word;

describe('a sentence cut at a pattern\'s own words', () => {
  it('keeps "volvió a" as one piece and the reader\'s verb apart', async () => {
    await loadPatterns('es');
    const pieces = patternPiecesIn('Al día siguiente, Marta volvió a abrir la carta.', 'es', row('es', 'volver a + infinitive', ['volver', 'a', '-ar']), formOf);
    expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(['volvió a']);
    expect(pieces?.map((p) => p.text).join('')).toBe('Al día siguiente, Marta volvió a abrir la carta.');
  });

  it('marks both halves of a Chinese pattern', async () => {
    await loadPatterns('zh');
    const pieces = patternPiecesIn('他趁大家睡覺的時候，偷偷地走了。', 'zh', row('zh', '趁……的時候', ['趁', '…', '時候']), formOf);
    expect(pieces?.filter((p) => p.own).map((p) => p.text).join('|')).toMatch(/^趁\|.*時候$/);
  });

  it('is null when the pattern is not there', async () => {
    await loadPatterns('es');
    expect(patternPiecesIn('Marta abrió la carta.', 'es', row('es', 'volver a + infinitive', ['volver', 'a', '-ar']), formOf)).toBeNull();
  });
});
