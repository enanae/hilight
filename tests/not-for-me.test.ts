import { afterEach, describe, expect, it, vi } from 'vitest';
import { isVocabulary, setSkippedWords, tokenize } from '../src/text/tokenizer';
import { cleanNotForMe, isNotForMe, mergeNotForMe, notForMe, setNotForMe } from '../src/vocab/not-for-me';

afterEach(() => {
  setSkippedWords('es', new Set());
  localStorage.clear();
});

describe('Not for me (SP11)', () => {
  it('takes a word out of the vocabulary wherever text is split', () => {
    setSkippedWords('es', new Set(['ratón']));
    const words = tokenize('El ratón y el diente', 'es').filter((t) => t.isWord);
    expect(words.find((t) => t.text === 'ratón')?.isSkipped).toBe(true);
    expect(words.filter(isVocabulary).map((t) => t.text)).not.toContain('ratón');
    expect(words.filter(isVocabulary).map((t) => t.text)).toContain('diente');
  });

  it('is kept per language, given back, and merged from a backup', () => {
    setNotForMe('es', ['ratón', 'cola'], true);
    expect(isNotForMe('es', 'ratón')).toBe(true);
    expect(isNotForMe('fr', 'ratón')).toBe(false);
    setNotForMe('es', ['ratón'], false);
    expect([...notForMe('es')]).toEqual(['cola']);
    mergeNotForMe({ es: ['pie'], fr: ['chat'] });
    expect([...notForMe('es')].sort()).toEqual(['cola', 'pie']);
    expect(cleanNotForMe({ es: ['a', 3, ''], de: [] })).toEqual({ es: ['a'] });
  });

  it('is read once for a whole list of words, and again when what is stored changes in any way', () => {
    setNotForMe('es', ['ratón'], true);
    isNotForMe('es', 'ratón');
    const parse = vi.spyOn(JSON, 'parse');
    for (const word of ['ratón', 'cola', 'pie']) isNotForMe('es', word);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    // As another tab or "Delete everything" changes it.
    localStorage.setItem('hilight-not-for-me', JSON.stringify({ es: ['cola'] }));
    expect(isNotForMe('es', 'cola')).toBe(true);
    localStorage.clear();
    expect(isNotForMe('es', 'cola')).toBe(false);
  });
});
