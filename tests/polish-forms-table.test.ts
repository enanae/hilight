// @vitest-environment node
// Polish forms whose table cells had been thrown away (tools/build-forms.py, 29 Dec 2026).
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseFormTable } from '../src/forms/table';

const table = parseFormTable(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL('../public/forms/forms.pl.txt.gz', import.meta.url)) as ArrayLike<number>))));

describe('the Polish forms table', () => {
  it.each([
    ['popularna', 'popularny'],
    ['rozsądni', 'rozsądny'],
    ['pisaniem', 'pisać'],
    ['łatwiejsze', 'łatwy'],
    ['internetu', 'internet'],
  ])('gives %s its dictionary word %s', (form, word) => {
    expect(table.candidates(form)).toEqual([word]);
  });

  it('leaves the forms known before as they were', () => {
    expect(table.candidates('godzący')).toEqual(['godzić']);
    expect(table.candidates('bania')?.[0]).toBe('bania');
  });
});
