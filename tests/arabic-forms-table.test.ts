// @vitest-environment node
// Arabic's labelled form tables (tools/build-paradigms.py, 17 Dec 2026): the forms keep their vowel marks, and a form
// printed without them finds its word.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { layParadigm } from '../src/forms/paradigm-layout';
import { paradigmLanguage, parseParadigms } from '../src/forms/paradigms';

const table = parseParadigms(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL('../public/forms/paradigms.ar.txt.gz', import.meta.url)) as ArrayLike<number>))));

describe('the Arabic form tables', () => {
  it('are read for Arabic books', () => {
    expect(paradigmLanguage('ar')).toBe('ar');
  });

  it('give a verb its past and present, vowel marks kept', () => {
    const [verb] = table.of('كتب').filter((p) => p.kind === 'verb');
    expect(verb?.cells.get('past.3ms')).toBe('كَتَبَ');
    expect(verb?.cells.get('past.1s')).toBe('كَتَبْتُ');
    expect(verb?.cells.get('pres.3mp')).toBe('يَكْتُبُونَ');
  });

  it('find the word of a form printed with or without its marks', () => {
    expect(table.lemmasOf('يكتبون')).toContain('كتب');
    expect(table.lemmasOf('يَكْتُبُونَ')).toContain('كتب');
    expect(table.lemmasOf('الكتب')).toContain('كتاب');
    expect(table.lemmasOf('كانت')).toContain('كان');
  });

  it('give a noun one, two and more than two, with and without ال', () => {
    const [noun] = table.of('كتاب').filter((p) => p.kind === 'noun');
    expect(noun?.cells.get('pl.indef')).toBe('كُتُب');
    expect(noun?.cells.get('pl.def')).toBe('الْكُتُب');
    expect(noun?.cells.get('du.nom')).toBe('كِتَابَانِ');
  });

  it('are laid out as a grammar book prints them', () => {
    const [verb] = table.of('كتب').filter((p) => p.kind === 'verb');
    const laid = layParadigm('ar', verb!, () => 0, 'كتبت');
    expect(laid?.groups.map((g) => g.name)).toEqual(['Past and present', 'After أن, لن, لم', 'Commands', 'Other forms']);
    const past = laid!.groups[0]!.cards[0]!;
    expect(past.title).toBe('Past');
    expect(past.cells.find((c) => c.label === 'أنا')?.form).toBe('كَتَبْتُ');
    const [adjective] = table.of('كبير').filter((p) => p.kind === 'adj');
    const grid = layParadigm('ar', adjective!, () => 0)!.groups[0]!.cards[0]!.grid!;
    expect(grid.columns).toEqual(['masculine', 'feminine']);
    expect(grid.rows.map((r) => r.label)).toEqual(['one', 'two', 'more than two']);
  });
});
