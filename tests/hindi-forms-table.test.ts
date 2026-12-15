// @vitest-environment node
// Hindi's forms table (tools/build-forms.py, sprint 2, 15 Dec 2026): inflected words find their dictionary word.
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseFormTable } from '../src/forms/table';

const table = parseFormTable(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL('../public/forms/forms.hi.txt.gz', import.meta.url)) as ArrayLike<number>))));

describe('the Hindi forms table', () => {
  it('gives plural and oblique nouns their dictionary word', () => {
    expect(table.candidates('मुद्दों')).toEqual(['मुद्दा']);
    expect(table.candidates('अपहरणों')).toEqual(['अपहरण']);
    expect(table.candidates('माताएं')).toEqual(['माता']);
  });

  it('gives verb forms their infinitive', () => {
    expect(table.candidates('घुसे')).toEqual(['घुसना']);
    expect(table.candidates('कहा')?.[0]).toBe('कहना');
  });

  it('reads the nasal dot books print (ं) as the moon-dot Wiktionary writes (ँ)', () => {
    expect(table.candidates('पहुंचेंगे')).toEqual(['पहुँचना']);
    expect(table.candidates('तैयारियां')).toEqual(['तैयारी']);
  });
});
