// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compoundSplits, isPrefix, isSuffix, mayBeParts, readsOnlyPartsInTheTable, tableSplit } from '../src/dictionary/compounds';
import { useGrammarLists } from '../src/text/grammar-lists';
import { fallbackForms } from '../src/dictionary/fallback-forms';

/** The splits as "first+head" for every head offered. */
const read = (language: string, word: string) => compoundSplits(language, word).flatMap(({ first, heads }) => heads.map((head) => `${first}+${head}`));

describe('compound splits that are inflection, not compounds', () => {
  // Doubling before an ending (rem|mene) and the ending alone (remm|ene) must not be offered.
  for (const word of ['remmene', 'kattene', 'bussene', 'hattene', 'toppene', 'guttene', 'kammene']) {
    it(`${word} has no split`, () => {
      expect(read('nb', word)).toEqual([]);
    });
  }

  for (const word of ['katten', 'bussen', 'kammen']) {
    it(`${word} has no split`, () => {
      expect(read('nb', word)).toEqual([]);
    });
  }

  it('reads the ending of a noun made from a verb as no second part (Danish vedtagelse was vedta + el "electricity")', () => {
    for (const word of ['ledelse', 'vedtagelsen', 'rystelser', 'udmærkelserne']) expect(read('da', word).filter((split) => /\+els?e?/u.test(split))).toEqual([]);
    expect(read('nb', 'bevegelsene').filter((split) => /\+els?e?/u.test(split))).toEqual([]);
    expect(read('sv', 'rörelserna').filter((split) => /\+els?e?/u.test(split))).toEqual([]);
    // A real compound of the same words stays.
    expect(read('da', 'bankforbindelse')).toContain('bank+forbindelse');
  });

  it('also holds in Danish, German and Dutch', () => {
    expect(read('da', 'kattene')).toEqual([]);
    expect(read('de', 'Betten')).toEqual([]);
    expect(read('nl', 'katten')).toEqual([]);
    expect(read('nl', 'bussen')).toEqual([]);
  });

  it('reads Dutch compounds, with and without a linking letter', () => {
    expect(read('nl', 'privévlak')).toContain('privé+vlak');
    expect(read('nl', 'dubbelslag')).toContain('dubbel+slag');
    expect(read('nl', 'stadspark')).toContain('stad+park');
    expect(read('nl', 'boekenkast')).toContain('boek+kast');
  });
});

describe('Swedish first parts that drop their last vowel', () => {
  // gräddtårtan had no definition on a page of Harry Potter in Swedish (18 Dec 2026): grädd is grädde.
  it('offers the first part with its vowel back, after the splits as printed', () => {
    const splits = read('sv', 'gräddtårtan');
    expect(splits).toContain('grädde+tårta');
    expect(splits.indexOf('grädde+tårta')).toBeGreaterThan(splits.indexOf('grädd+tårta'));
    expect(read('sv', 'kyrkklocka')).toContain('kyrka+klocka');
  });

  it('is Swedish only', () => {
    expect(read('nb', 'gräddtårtan')).not.toContain('grädde+tårta');
  });
});

describe('real compounds joined at a doubled consonant still split', () => {
  const cases: [string, string, string, string][] = [
    ['de', 'Fahrrad', 'Fahr', 'Rad'],
    ['de', 'Wasserrohr', 'Wasser', 'Rohr'],
    ['de', 'Kellerraum', 'Keller', 'Raum'],
    ['de', 'Betttuch', 'Bett', 'Tuch'],
    ['nb', 'sommerregn', 'sommer', 'regn'],
    ['nb', 'vinterregn', 'vinter', 'regn'],
    ['nb', 'sykkelløp', 'sykkel', 'løp'],
    ['da', 'vinterregn', 'vinter', 'regn'],
    ['sv', 'sommarregn', 'sommar', 'regn'],
  ];
  for (const [language, word, first, head] of cases) {
    it(`${word} -> ${first} + ${head}`, () => {
      expect(read(language, word)).toContain(`${first}+${head}`);
    });
  }
});

describe('real compounds still split', () => {
  const cases: [string, string, string, string][] = [
    ['nb', 'krigsakademi', 'krig', 'akademi'],
    ['nb', 'ormesjel', 'orm', 'sjel'],
    ['nb', 'førsteåring', 'første', 'åring'],
    ['nb', 'skolebok', 'skole', 'bok'],
    ['nb', 'sykehus', 'syke', 'hus'],
    ['nb', 'jernbane', 'jern', 'bane'],
    ['nb', 'fjelltopp', 'fjell', 'topp'],
    ['nb', 'nattbord', 'natt', 'bord'],
    ['nb', 'krigsskip', 'krig', 'skip'],
    ['de', 'Haustür', 'Haus', 'Tür'],
    ['de', 'Handschuh', 'Hand', 'Schuh'],
    ['de', 'Schifffahrt', 'Schiff', 'Fahrt'],
    ['de', 'Modalkategorie', 'Modal', 'Kategorie'],
  ];
  for (const [language, word, first, head] of cases) {
    it(`${word} -> ${first} + ${head}`, () => {
      expect(read(language, word)).toContain(`${first}+${head}`);
    });
  }

  it('lerretsryggsekk splits after the first part', () => {
    expect(read('nb', 'lerretsryggsekk')).toContain('lerret+ryggsekk');
  });

  it('burs + dag may split either way', () => {
    expect(() => read('nb', 'bursdag')).not.toThrow();
  });
});

describe('a linking s gives way to a head that starts with s (tableSplit)', () => {
  // A small table: each part's dictionary form.
  const table: Record<string, string> = {
    banan: 'banan', elger: 'elg', elgeren: 'elg', selger: 'selger', selgeren: 'selger', hår: 'hår', trå: 'trå', strå: 'strå',
    krig: 'krig', akademi: 'akademi', akademiet: 'akademi', forsamling: 'forsamling', hus: 'hus', sus: 'sus',
  };
  const formOf = (part: string) => table[part] ?? null;

  it('bananselgeren is banan + selger, not banan + s + elger ("moose")', () => {
    expect(tableSplit('nb', 'bananselgeren', formOf)).toEqual({ first: 'banan', head: 'selger' });
  });

  it('hårstrå is hår + strå', () => {
    expect(tableSplit('nb', 'hårstrå', formOf)).toEqual({ first: 'hår', head: 'strå' });
  });

  it('a linking s whose head has no s-word stays: krigsakademiet', () => {
    expect(tableSplit('nb', 'krigsakademiet', formOf)).toEqual({ first: 'krig', head: 'akademi' });
  });

  it('the head as printed comes before a guessed base form: fruktselger is frukt + selger, not selge "sell"', () => {
    const withSell = (part: string) => ({ frukt: 'frukt', selge: 'selge', selger: 'selger', morgen: 'morgen', lyse: 'lyse', lyset: 'lys' })[part] ?? null;
    expect(tableSplit('nb', 'fruktselger', withSell)).toEqual({ first: 'frukt', head: 'selger' });
    expect(tableSplit('nb', 'morgenlyset', withSell)).toEqual({ first: 'morgen', head: 'lys' });
  });

  it('a first part that always takes a linking s keeps it: forsamlingshus', () => {
    expect(tableSplit('nb', 'forsamlingshus', formOf)).toEqual({ first: 'forsamling', head: 'hus' });
  });

  it('handel keeps its s too: Danish handelskrig is a trade war, not trade + skrig ("scream")', () => {
    const withScream = (part: string) => ({ handel: 'handel', krig: 'krig', skrig: 'skrig' })[part] ?? null;
    expect(tableSplit('da', 'handelskrig', withScream)).toEqual({ first: 'handel', head: 'krig' });
  });
});

describe('Dutch base forms come before a compound split', () => {
  it('reads reizende as reizen, geplande as gepland, grote as groot and witte as wit', async () => {
    const { fallbackForms } = await import('../src/dictionary/fallback-forms');
    expect(fallbackForms('nl', 'reizende')[0]).toBe('reizen');
    expect(fallbackForms('nl', 'opspelende')[0]).toBe('opspelen');
    expect(fallbackForms('nl', 'geplande')).toContain('gepland');
    expect(fallbackForms('nl', 'grote')).toContain('groot');
    expect(fallbackForms('nl', 'witte')[0]).toBe('wit');
  });
});

describe('Finnish compounds are read only through the table of forms', () => {
  // A small table of forms: printed form -> dictionary form.
  const forms: Record<string, string> = {
    syksy: 'syksy', päivä: 'päivä', kaupungin: 'kaupunki', talo: 'talo', koti: 'koti', maa: 'maa',
    lentokone: 'lentokone', lento: 'lento', kone: 'kone', koneessa: 'kone',
    vallan: 'valta', neet: 'ee', tuli: 'tulla', puna: 'puna', ottaja: 'ottaja', tani: 'ani',
    tulva: 'tulva', ansa: 'ansa',
  };
  const formOf = (part: string) => forms[part.toLocaleLowerCase()] ?? null;

  it('splits a compound into its dictionary forms, also after a genitive in -n', () => {
    expect(tableSplit('fi', 'syksypäivä', formOf)).toEqual({ first: 'syksy', head: 'päivä' });
    expect(tableSplit('fi', 'kaupungintalo', formOf)).toEqual({ first: 'kaupunki', head: 'talo' });
    expect(tableSplit('fi', 'kotimaa', formOf)).toEqual({ first: 'koti', head: 'maa' });
    expect(tableSplit('fi', 'lentokoneessa', formOf)).toEqual({ first: 'lento', head: 'kone' });
  });

  it('does not read an inflected verb or a bare ending as a part', () => {
    expect(tableSplit('fi', 'vallanneet', formOf)).toBeNull();
    expect(tableSplit('fi', 'tulipuna', formOf)).toBeNull();
    expect(tableSplit('fi', 'ottajatani', formOf)).toBeNull();
    // Endings that are spelled like a word: tulvaansa is "into its flood", never "flood" and "trap".
    expect(tableSplit('fi', 'tulvaansa', formOf)).toBeNull();
  });

  it('is the only way Finnish compounds are read', () => {
    expect(readsOnlyPartsInTheTable('fi')).toBe(true);
    expect(readsOnlyPartsInTheTable('nb')).toBe(false);
  });
});

describe('Finnish particles on the end of a word are taken off to find it', () => {
  it('takes off -kin, -pä, -kään and -ko, one after another', () => {
    expect(fallbackForms('fi', 'meillekin')).toEqual(['meille']);
    expect(fallbackForms('fi', 'Senpä')).toEqual(['sen']);
    expect(fallbackForms('fi', 'kiinnikään')[0]).toBe('kiinni');
    expect(fallbackForms('fi', 'onneakin')).toEqual(['onnea']);
    expect(fallbackForms('fi', 'Rankaisuksiko')).toEqual(['rankaisuksi']);
    expect(fallbackForms('fi', 'tässäkinkö')).toEqual(['tässäkin', 'tässä']);
  });

  it('leaves a word too short to hold a particle', () => {
    expect(fallbackForms('fi', 'kakin')).toEqual([]);
  });
});

describe('Finnish endings for whose a thing is are taken off to find the word', () => {
  it('takes off -nsa, -ni and a long vowel and n after a case ending', () => {
    expect(fallbackForms('fi', 'aittansa')).toEqual(['aitta', 'aittan']);
    // The n of a case ending is dropped before it: puhuneen + nsa, "that they had spoken".
    expect(fallbackForms('fi', 'puhuneensa')).toContain('puhuneen');
    expect(fallbackForms('fi', 'kotini')[0]).toBe('koti');
    expect(fallbackForms('fi', 'kolinallaan')).toEqual(['kolinalla']);
    expect(fallbackForms('fi', 'hetkeäkään')).toEqual(['hetkeä']);
  });
});

describe('parts no compound has (18 Dec 2026)', () => {
  // Grammar words, as the Danish, Swedish and German lists have them.
  useGrammarLists('da', 'conjunctions: og men eller\npronouns: han hun den det\npersonal: han hun\nsubject: han hun\n');
  useGrammarLists('sv', 'conjunctions: och men eller\npronouns: den det vår\npersonal: vår\n');

  it('takes no conjunction as a first part and no grammar word as a head', () => {
    expect(mayBeParts('da', 'mod', 'eller')).toBe(false);
    expect(mayBeParts('da', 'eller', 'hus')).toBe(false);
    expect(mayBeParts('da', 'hun', 'ter')).toBe(true);
    expect(mayBeParts('da', 'bil', 'hun')).toBe(false);
    expect(read('da', 'modeller')).not.toContain('mod+eller');
  });

  it('keeps a pronoun that is a noun too as a first part: Swedish vår|möte is a spring meeting', () => {
    expect(mayBeParts('sv', 'vår', 'möte')).toBe(true);
    expect(read('sv', 'norden')).not.toContain('nor+den');
  });

  it('never reads a head as a dictionary form shorter than three letters', () => {
    // The table reads le as the dictionary form of ler: stråler was strå "straw" + le "to laugh".
    const forms: Record<string, string> = { strå: 'strå', ler: 'le', data: 'data', sett: 'se' };
    const formOf = (part: string) => forms[part] ?? null;
    expect(tableSplit('da', 'stråler', formOf)).toEqual({ first: 'strå', head: 'ler' });
    // The head as printed stands in: data|sett is data + sett "a set", not + se "to see".
    expect(tableSplit('nb', 'datasett', formOf)).toEqual({ first: 'data', head: 'sett' });
  });
});

describe('prefixes asked for before a first part', () => {
  it('leaves out prefixes that are common words of their own (check of each language, 18 Dec 2026)', () => {
    expect(isPrefix('nb', 'unn')).toBe(true);
    expect(isPrefix('da', 'und')).toBe(true);
    // ur is a clock (urmaker), bi a bee (bikupa), Danish gen a gene (gensplejset).
    expect(isPrefix('nb', 'ur')).toBe(false);
    expect(isPrefix('sv', 'bi')).toBe(false);
    expect(isPrefix('da', 'gen')).toBe(false);
  });

  it('knows the endings asked for as endings, and leaves the words that end compounds', () => {
    expect(isSuffix('da', 'hed')).toBe(true);
    expect(isSuffix('de', 'Keit')).toBe(true);
    // skab is a cupboard (klædeskab).
    expect(isSuffix('da', 'skab')).toBe(false);
  });
});
