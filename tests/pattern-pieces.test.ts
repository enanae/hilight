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

describe('a pattern saved by the start of its word (German ge-, 17 Dec)', () => {
  it('is saved as a grammar pattern, so the page and Practice find it (haben + participle)', async () => {
    const { isSavedPattern, chunkPatterns } = await import('../src/phrases/chunks');
    const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    await loadPatterns('de');
    const perfect = patternNamed('de', 'haben + participle')!;
    const saved = row('de', perfect.shown, patternWords(perfect));
    expect(saved.words).toEqual(['habe', 'ge-']);
    expect(isSavedPattern(saved)).toBe(true);
    expect(chunkPatterns([saved], (word) => word, 'de')?.grammar?.saved.has('haben + participle')).toBe(true);
    const pieces = patternPiecesIn('Sie hat das Buch gekauft.', 'de', saved, (word) => ({ gekauft: 'kaufen' })[word] ?? word);
    expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(['hat']);
  });
});
