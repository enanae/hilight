// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';

/**
 * [form in the text, base form Wiktionary has, ...forms tried before the base].
 * The lookup tries the first 3 candidates and takes the first that has an
 * entry, so the forms before the base must be ones Wiktionary lacks; the rows
 * marked "a word" are where it has one, and the lookup finds that instead.
 */
type Row = [word: string, base: string, ...before: string[]];

const TABLE: Record<string, Row[]> = {
  nb: [
    ['tuppene', 'tupp'],
    ['krigsakademiet', 'krigsakademi', 'krigsakademie'],
    ['ormesjeler', 'ormesjel', 'ormesjele'],
    ['jentene', 'jente', 'jent'],
    ['guttene', 'gutt'],
    ['bøkene', 'bok'],
    ['gutten', 'gutt'],
    ['jenta', 'jente'],
    ['dama', 'dame'],
    ['boka', 'bok', 'boke'],
    ['huset', 'hus', 'huse'], // huse "to house" is a word
    ['bilene', 'bil'],
    ['hester', 'hest', 'heste'],
    ['stort', 'stor'],
    ['store', 'stor'],
    ['mannens', 'mann'],
    ['gatene', 'gate', 'gat'],
    ['lampene', 'lampe', 'lamp'],
    ['ordene', 'ord'],
    ['snakket', 'snakke'],
    ['snakker', 'snakke'],
    ['kastet', 'kaste'],
    ['kasta', 'kaste'],
    ['hørte', 'høre'],
    ['svarer', 'svare'],
    ['ropte', 'rope'],
    ['nikket', 'nikke'],
    ['smilte', 'smile'],
    ['åpnet', 'åpne'],
    ['ventet', 'vente'],
    ['levde', 'leve'],
    ['spiste', 'spise'],
    // A doubled m is single in the base, and comes before the double form; other doubles stay.
    ['remmene', 'rem'],
    ['rommet', 'rom', 'romme'], // romme "to hold" is a word
    ['drømmen', 'drøm'],
    ['lammet', 'lam', 'lamme'], // lamme "to lame" is a word
    ['kammen', 'kam'],
    ['dumme', 'dum'],
    ['tomme', 'tom'],
    ['glemmer', 'glemme'],
    ['kommer', 'komme'],
    ['vennene', 'venn'],
    ['kattene', 'katt'],
    ['bussen', 'buss'],
  ],
  da: [
    ['kvinderne', 'kvinde', 'kvind'],
    ['drengene', 'dreng'],
    ['manden', 'mand'],
    ['katten', 'kat'],
    ['huset', 'hus'],
    ['vandet', 'vand'],
    ['bilerne', 'bil'],
    ['biler', 'bil', 'bile'], // bile "to drive" is a word
    ['piger', 'pige'],
    ['gaden', 'gade', 'gad'], // gad, past tense of gide, is a word
    ['store', 'stor'],
    ['stort', 'stor'],
    ['hatten', 'hat'],
    ['mandens', 'mand'],
    ['bøgerne', 'bog'],
    ['talede', 'tale'],
    ['købte', 'købe'],
    ['taler', 'tale'],
    ['siger', 'sige'],
    ['kaster', 'kaste'],
    ['smilede', 'smile'],
    ['løber', 'løbe'],
    ['råbte', 'råbe'],
    ['danser', 'danse'],
  ],
  sv: [
    ['flickorna', 'flicka'],
    ['flickan', 'flicka'],
    ['upptagna', 'upptagen', 'upptag'],
    ['flickor', 'flicka'],
    ['pojkarna', 'pojke', 'pojk'],
    ['pojken', 'pojke', 'pojk'],
    ['bilarna', 'bil'],
    ['huset', 'hus'],
    ['mannen', 'man', 'mann'],
    ['mannens', 'man', 'mann', 'mannen'],
    ['äpplet', 'äpple', 'äppl'],
    ['fönstret', 'fönster', 'fönstr', 'fönstre'],
    ['stora', 'stor'],
    ['stort', 'stor'],
    ['böckerna', 'böcker', 'böck', 'böcke'],
    ['gatorna', 'gata'],
    ['böcker', 'bok'],
    ['talade', 'tala'],
    ['talar', 'tala'],
    ['målar', 'måla'],
    ['svarar', 'svara'],
    ['skrattar', 'skratta'],
    ['tittade', 'titta'],
    ['hörde', 'höra'],
    ['köpte', 'köpa'],
    ['säger', 'säga'],
    ['köper', 'köpa'],
    ['lever', 'leva'],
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

      for (const [word, base, ...before] of rows) {
        const miss = KNOWN_MISSES.has(`${language}:${word}`);
        const check = () => {
          const found = fallbackForms(language, word).slice(0, 3);
          if (miss) expect(found).not.toContain(base);
          else expect(found.slice(0, found.indexOf(base) + 1)).toEqual([...before, base]);
        };
        it(`${word} -> ${base}${miss ? ' (not reached)' : before.length > 0 ? ` after ${before.join(', ')}` : ''}`, check);
      }
    });
  }

  it('puts the bare stem first for noun endings and the stem with e first for verb endings', () => {
    expect(fallbackForms('nb', 'tuppene').slice(0, 2)).toEqual(['tupp', 'tuppe']);
    expect(fallbackForms('nb', 'snakket').slice(0, 2)).toEqual(['snakke', 'snakk']);
    expect(fallbackForms('sv', 'talar').slice(0, 2)).toEqual(['tala', 'tal']);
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

describe('Turkish forms', () => {
  it('takes a plural or "my" off a word, then a plural before it', () => {
    expect(fallbackForms('tr', 'babam')).toEqual(['baba']);
    expect(fallbackForms('tr', 'meşguller')).toEqual(['meşgul']);
    expect(fallbackForms('tr', 'kitaplarım')).toEqual(['kitaplar', 'kitap']);
    expect(fallbackForms('tr', 'su')).toEqual([]);
  });
});
