// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { inOlderSpelling } from '../src/forms/older-spellings';
import { noteBookSpelling, sampleWords } from '../src/forms/book-spelling';
import { lookUpForms } from '../src/forms/registry';
import type { FormTable } from '../src/forms/table';
import type { Book } from '../src/types';

const HAMSUN = 'Han gik efter hende ned ad Gaden. Hvad vilde hun? Hun kjøbte Brød og saa paa ham et Øieblik.';
const NESBØ = 'Rakel sto i døren og så på ham. Hun hadde ikke sovet, og hun visste at han visste det.';

function bookOf(...sections: string[]): Book {
  return { sectionCount: sections.length, textBlocks: (i: number) => Promise.resolve([sections[i]]) } as unknown as Book;
}

const ROWS = new Map<string, string[]>([['gaten', ['gate']], ['gate', []], ['rakkel', []], ['meg', ['jeg']]]);
const table: FormTable = { candidates: (key) => ROWS.get(key) ?? null, family: () => 0, formsOf: () => [], size: { pairs: 0, lemmas: 0 } };

describe('telling a Danish book in older spelling (17 Dec)', () => {
  it('knows older Danish by its aa words, and does not take today\'s Danish for older Norwegian', () => {
    const bang = 'Hun saa paa ham og gik saa ud. Naar de skulde gaa, maatte hun ogsaa staa op. Det var et Aar siden.';
    const modern = 'Hun så på ham og gik så ud. Når de skulle gå, måtte hun også stå op. Det var et år siden efter mig.';
    expect(inOlderSpelling(bang.toLowerCase().match(/\p{L}+/gu)!, 'da')).toBe(true);
    expect(inOlderSpelling(modern.toLowerCase().match(/\p{L}+/gu)!, 'da')).toBe(false);
  });
});

describe('telling a book in older spelling', () => {
  it('knows Hamsun\'s spelling by its hallmark words, and a modern novel by their absence', () => {
    expect(inOlderSpelling(HAMSUN.toLowerCase().match(/\p{L}+/gu)!)).toBe(true);
    expect(inOlderSpelling(NESBØ.toLowerCase().match(/\p{L}+/gu)!)).toBe(false);
    expect(inOlderSpelling([])).toBe(false);
  });

  it('reads a book\'s first words in lower case, across sections, up to a limit', async () => {
    expect(await sampleWords(bookOf('Han gik', 'efter Hende'), 3)).toEqual(['han', 'gik', 'efter']);
  });

  it('tries the reforms\' changes only in a book in older spelling (Rakel stays a name in a modern book)', async () => {
    await noteBookSpelling(bookOf(NESBØ), 'nb');
    expect(lookUpForms(table, 'nb', 'rakel')).toBeNull();
    expect(lookUpForms(table, 'nb', 'mig')?.self).toBe('meg'); // listed older words are read in any book
    await noteBookSpelling(bookOf(HAMSUN), 'nb');
    expect(lookUpForms(table, 'nb', 'gaden')?.self).toBe('gaten');
    await noteBookSpelling(bookOf(NESBØ), 'nb');
    expect(lookUpForms(table, 'nb', 'gaden')).toBeNull();
  });
});
