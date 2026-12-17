import { describe, expect, it, vi } from 'vitest';
import { parsePatterns, patternWords } from '../src/phrases/grammar-patterns';
import { foldedRow, patternOfPhrase, patternsFingerprint, phraseAsPatternWords } from '../src/app/fold-patterns';
import { savedAsList } from '../src/app/noun-readings';
import type { SavedPhrase } from '../src/phrases/store';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const spanish = parsePatterns(readFileSync('src/phrases/patterns/patterns-es.txt', 'utf8'));
const chinese = parsePatterns(readFileSync('src/phrases/patterns/patterns-zh.txt', 'utf8'));
const FORMS: Record<string, string> = { vuelto: 'volver', tratando: 'tratar', voy: 'ir', he: 'haber', acabo: 'acabar' };
const formOf = (word: string) => FORMS[word] ?? word;

function phrase(text: string, words: string[], more: Partial<SavedPhrase> = {}): SavedPhrase {
  return { language: 'es', id: words.join(' '), text, words, translation: null, sentence: null, book: null, level: 2, saved: '2026-12-01T10:00:00.000Z', ...more };
}

describe('saved phrases that are a grammar pattern', () => {
  it('are found when the pattern takes all their words', () => {
    expect(patternOfPhrase(phrase('he vuelto a perder', ['he', 'vuelto', 'a', 'perder']), spanish, formOf)?.shown).toBe('volver a + infinitive');
    expect(patternOfPhrase(phrase('tratando de mantener', ['tratando', 'de', 'mantener']), spanish, formOf)?.shown).toBe('tratar de + infinitive');
    expect(patternOfPhrase(phrase('voy a comer', ['voy', 'a', 'comer']), spanish, formOf)?.shown).toBe('ir a + infinitive');
  });

  it('stay phrases of their own when they hold more than the pattern', () => {
    expect(patternOfPhrase(phrase('tratando de mantener la calma', ['tratando', 'de', 'mantener', 'la', 'calma']), spanish, formOf)).toBeNull();
    expect(patternOfPhrase(phrase('de nuevo', ['de', 'nuevo']), spanish, formOf)).toBeNull();
  });

  it('read Chinese words with nothing between them, as the page does', () => {
    const words = ['趁', '河馬', '從', '水裡', '出來', '吃', '草', '的', '時候'];
    expect(phraseAsPatternWords({ text: '趁河馬從水裡出來吃草的時候', words }, formOf).map((w) => w.before).join('')).toBe('');
    expect(patternOfPhrase(phrase('趁河馬從水裡出來吃草的時候', words, { language: 'zh' }), chinese, formOf)?.shown).toBe('趁……的時候');
  });

  it('are never a saved pattern itself', () => {
    const pattern = spanish.find((p) => p.shown === 'volver a + infinitive')!;
    expect(patternOfPhrase(phrase(pattern.shown, patternWords(pattern)), spanish, formOf)).toBeNull();
  });
});

describe('the pattern a phrase is folded into', () => {
  const pattern = spanish.find((p) => p.shown === 'volver a + infinitive')!;

  it('is made from the oldest phrase when the pattern was not saved: its sentence, book and date, the level further along', () => {
    const older = phrase('vuelvo a leer', ['vuelvo', 'a', 'leer'], { level: 1, sentence: 'Vuelvo a leer el libro.', book: 'Cuentos', saved: '2026-11-01T10:00:00.000Z', note: 'from class' });
    const newer = phrase('he vuelto a perder', ['he', 'vuelto', 'a', 'perder'], { level: 4, note: 'lost again' });
    const row = foldedRow(pattern, [newer, older], null);
    expect(row).toMatchObject({ id: patternWords(pattern).join(' '), text: 'volver a + infinitive', level: 4, sentence: 'Vuelvo a leer el libro.', book: 'Cuentos', saved: '2026-11-01T10:00:00.000Z', definition: { text: pattern.definition, from: 'dictionary' } });
    expect(row.note).toContain('from class');
    expect(row.note).toContain('lost again');
  });

  it('keeps the level the reader gave the pattern itself', () => {
    const there = phrase('volver a + infinitive', patternWords(pattern), { level: 1, sentence: 'Volvió a llover.' });
    const row = foldedRow(pattern, [phrase('he vuelto a perder', ['he', 'vuelto', 'a', 'perder'], { level: 4 })], there);
    expect(row.level).toBe(1);
    expect(row.sentence).toBe('Volvió a llover.');
  });
});

describe('the message', () => {
  it('names each phrase with its pattern, and counts past three', () => {
    expect(savedAsList([['voy a comer', 'ir a + infinitive']], '', ['phrase', 'phrases'])).toBe('“voy a comer” is now saved as ir a + infinitive');
    const four = [1, 2, 3, 4].map((n): [string, string] => [`p${n}`, 'x']);
    expect(savedAsList(four, '', ['phrase', 'phrases'])).toMatch(/and 1 more phrase was changed the same way$/);
  });
});

describe('the fingerprint', () => {
  it('changes when a pattern is added', () => {
    expect(patternsFingerprint(spanish)).not.toBe(patternsFingerprint(spanish.slice(1)));
    expect(patternsFingerprint(spanish)).toBe(patternsFingerprint(parsePatterns(readFileSync('src/phrases/patterns/patterns-es.txt', 'utf8'))));
  });
});
