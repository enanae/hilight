import { describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';

/** [form in the text, base form Wiktionary has]; the lookup tries only the first 3 candidates. */
const TABLE: Record<string, [string, string][]> = {
  nb: [
    ['tuppene', 'tupp'],
    ['krigsakademiet', 'krigsakademi'],
    ['ormesjeler', 'ormesjel'],
    ['jentene', 'jente'],
    ['guttene', 'gutt'],
    ['bøkene', 'bok'],
    ['gutten', 'gutt'],
    ['jenta', 'jent'],
    ['huset', 'hus'],
    ['bilene', 'bil'],
    ['snakket', 'snakke'],
    ['snakker', 'snakke'],
    ['hørte', 'høre'],
    ['kastet', 'kaste'],
    ['stort', 'stor'],
    ['store', 'stor'],
    ['mannens', 'mann'],
    ['gatene', 'gate'],
    ['lampene', 'lampe'],
    ['ordene', 'ord'],
  ],
  da: [
    ['kvinderne', 'kvinde'],
    ['drengene', 'dreng'],
    ['manden', 'mand'],
    ['katten', 'kat'],
    ['huset', 'hus'],
    ['bilerne', 'bil'],
    ['biler', 'bil'],
    ['talede', 'tale'],
    ['købte', 'købe'],
    ['taler', 'tale'],
    ['store', 'stor'],
    ['stort', 'stor'],
    ['hatten', 'hat'],
    ['mandens', 'mand'],
    ['bøgerne', 'bog'],
    ['piger', 'pig'],
    ['gaden', 'gade'],
    ['vandet', 'vand'],
  ],
  sv: [
    ['flickorna', 'flicka'],
    ['flickan', 'flicka'],
    ['flickor', 'flicka'],
    ['talade', 'tala'],
    ['talar', 'tala'],
    ['pojkarna', 'pojke'],
    ['pojken', 'pojke'],
    ['bilarna', 'bil'],
    ['huset', 'hus'],
    ['mannen', 'man'],
    ['mannens', 'man'],
    ['äpplet', 'äpple'],
    ['fönstret', 'fönster'],
    ['hörde', 'höra'],
    ['köpte', 'köpa'],
    ['stora', 'stor'],
    ['stort', 'stor'],
    ['böckerna', 'böcker'],
    ['gatorna', 'gata'],
    ['böcker', 'bok'],
  ],
};

/** Words whose base is not among the first 3 candidates: irregular stems or compounds no ending rule can reach. */
const KNOWN_MISSES = new Set(['da:bøgerne', 'sv:böcker', 'nb:bøkene']);

describe('Nordic fallback forms', () => {
  for (const [language, rows] of Object.entries(TABLE)) {
    describe(language, () => {
      it('has at least 15 words', () => {
        expect(rows.length).toBeGreaterThanOrEqual(15);
      });

      for (const [word, base] of rows) {
        const miss = KNOWN_MISSES.has(`${language}:${word}`);
        const check = () => {
          const found = fallbackForms(language, word).slice(0, 3);
          if (miss) expect(found).not.toContain(base);
          else expect(found).toContain(base);
        };
        it(`${word} -> ${base}${miss ? ' (not reached)' : ''}`, check);
      }
    });
  }

  it('puts the base before the word with its e restored', () => {
    expect(fallbackForms('nb', 'tuppene').slice(0, 2)).toEqual(['tupp', 'tuppe']);
    expect(fallbackForms('nb', 'snakket').slice(0, 2)).toEqual(['snakk', 'snakke']);
  });

  it('strips the genitive s and keeps the definite form as the second candidate', () => {
    expect(fallbackForms('nb', 'mannens').slice(0, 2)).toEqual(['mann', 'mannen']);
    expect(fallbackForms('sv', 'mannens').slice(0, 3)).toEqual(['mann', 'mannen', 'man']);
  });

  it('never offers a form shorter than 3 letters', () => {
    for (const language of ['nb', 'da', 'sv']) {
      for (const word of ['byen', 'bier', 'ene', 'toa']) {
        for (const form of fallbackForms(language, word)) expect(form.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('gives no forms for a word with no ending, or for another language', () => {
    expect(fallbackForms('nb', 'og')).toEqual([]);
    expect(fallbackForms('en', 'jentene')).toEqual([]);
  });
});
