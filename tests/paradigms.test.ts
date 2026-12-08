import { describe, expect, it, vi } from 'vitest';
import { parseParadigms } from '../src/forms/paradigms';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

const SAMPLE = ['#hilight-paradigms 1 es', '@verb ind.pres.1s ind.pres.2s inf', '@noun sg pl f.sg', 'tener\tverb\t3go 1ienes =', 'casa\tnoun\t= 4s -', 'casa\tverb\t3o - ='].join('\n');

describe('parseParadigms (story VT15)', () => {
  it("decodes each cell from the word's letters kept and the rest", () => {
    const [tener] = parseParadigms(SAMPLE).of('tener');
    expect(tener?.kind).toBe('verb');
    expect([...tener!.cells]).toEqual([['ind.pres.1s', 'tengo'], ['ind.pres.2s', 'tienes'], ['inf', 'tener']]);
  });

  it('gives every kind of a word, and leaves empty cells out', () => {
    const tables = parseParadigms(SAMPLE).of('casa');
    expect(tables.map((t) => t.kind)).toEqual(['noun', 'verb']);
    expect(tables[0]!.cells.has('f.sg')).toBe(false);
    expect(parseParadigms(SAMPLE).of('perro')).toEqual([]);
  });

  it('reads the Spanish file as built, with tener conjugated as in a grammar book', () => {
    const text = new TextDecoder().decode(gunzipSync(readFileSync('public/forms/paradigms.es.txt.gz')));
    const table = parseParadigms(text);
    const tener = table.of('tener').find((t) => t.kind === 'verb')!;
    expect(tener.cells.get('ind.pres.1s')).toBe('tengo');
    expect(tener.cells.get('ind.pret.3p')).toBe('tuvieron');
    expect(tener.cells.get('sub.pres.3p')).toBe('tengan');
    expect(tener.cells.get('sub.impf.1p')).toBe('tuviéramos');
    expect(tener.cells.get('imp.2s')).toBe('ten');
    expect(tener.cells.get('ger')).toBe('teniendo');
    expect(table.of('bueno').find((t) => t.kind === 'adj')?.cells.get('f.pl')).toBe('buenas');
    expect(table.of('grande').find((t) => t.kind === 'adj')?.cells.get('f.sg')).toBe('grande');
  });

  it('reads the Korean file as built: verbs by speech level, adjectives as verbs, nouns with their particles', () => {
    const text = new TextDecoder().decode(gunzipSync(readFileSync('public/forms/paradigms.ko.txt.gz')));
    const table = parseParadigms(text);
    const go = table.of('가다').find((t) => t.kind === 'verb')!;
    expect(go.cells.get('st.now.plain')).toBe('간다');
    expect(go.cells.get('st.now.casual')).toBe('가');
    expect(go.cells.get('st.past.polite')).toBe('갔어요');
    expect(go.cells.get('q.now.formal')).toBe('갑니까');
    expect(go.cells.get('mod.past')).toBe('간');
    // The honorific -시- forms of the page's second table are left out.
    expect([...go.cells.values()].filter((form) => form.includes('시'))).toEqual(['갑시오', '가십시다']);
    expect(table.of('크다').find((t) => t.kind === 'verb')?.cells.get('st.past.plain')).toBe('컸다');
    const cloud = table.of('구름').find((t) => t.kind === 'noun')!;
    expect([...cloud.cells.values()]).toEqual(['구름은', '구름이', '구름을', '구름의', '구름에', '구름에서', '구름으로', '구름과', '구름도', '구름만', '구름에게']);
    // After a vowel, and 로 after ㄹ.
    expect(table.of('바다').find((t) => t.kind === 'noun')?.cells.get('topic')).toBe('바다는');
    expect(table.of('물').find((t) => t.kind === 'noun')?.cells.get('toward')).toBe('물로');
  });
});
