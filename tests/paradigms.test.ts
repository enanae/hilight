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
});
