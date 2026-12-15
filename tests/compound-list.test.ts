// @vitest-environment node
// The compounds Norsk ordbank splits where the app's guess would not (compound-list.ts), read from the real file, and
// the guess with the real Norwegian tables.
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { COMPOUND_LIST_HEADER, knownSplit, parseCompoundList } from '../src/forms/compound-list';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable, tableForm, tableHeadForm } from '../src/forms/registry';
import { tableSplit } from '../src/dictionary/compounds';
import type { FormsManifest } from '../src/forms/download';

const DIR = new URL('../public/forms/', import.meta.url);
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(name, DIR)) as ArrayLike<number>);

describe('a recorded split', () => {
  const list = parseCompoundList(`${COMPOUND_LIST_HEADER}\nlandsvei 4s\nutroskap 1p\nheldigvis 6x\nbad 9\n`);

  it('names the parts as the dictionary writes them, a prefix or suffix with its hyphen', () => {
    expect(knownSplit(list, 'landsvei')).toEqual({ first: 'land', head: 'vei', plainFirst: 'land', plainHead: 'vei' });
    expect(knownSplit(list, 'utroskap')).toMatchObject({ first: 'u-', head: 'troskap', plainFirst: 'u' });
    expect(knownSplit(list, 'heldigvis')).toMatchObject({ first: 'heldig', head: '-vis', plainHead: 'vis' });
  });

  it('is null for a word the list lacks or an entry that does not fit the word', () => {
    expect(knownSplit(list, 'bilvei')).toBeNull();
    expect(knownSplit(list, 'bad')).toBeNull();
    expect(parseCompoundList('landsvei 4s').size).toBe(0);
  });
});

describe('the real Norwegian list', { timeout: 20_000 }, () => {
  const list = parseCompoundList(strFromU8(gunzipSync(read('compounds.nb.txt.gz'))));

  it('splits at the linking s where the guess took an s-head (land + svei)', () => {
    for (const [word, first, head] of [
      ['landsvei', 'land', 'vei'],
      ['landslag', 'land', 'lag'],
      ['idrettslag', 'idrett', 'lag'],
      ['nettverk', 'nett', 'verk'],
      ['utvikle', 'ut', 'vikle'],
    ] as const) {
      expect(knownSplit(list, word), word).toMatchObject({ plainFirst: first, plainHead: head });
    }
  });
});

describe('the guess with the real tables', { timeout: 20_000 }, () => {
  const manifest = JSON.parse(strFromU8(read('index.json'))) as FormsManifest;
  setFormTable('nb', joinTables(manifest.languages.nb!.files.map((file) => parseFormTable(strFromU8(gunzipSync(read(file.path)))))));
  const split = (word: string) => tableSplit('nb', word, (part) => tableForm('nb', part, true), (part) => tableHeadForm('nb', part));

  it('reads no part as an older spelling (utv was ut, making utvikle ut + ikle)', () => {
    // First parts are at least 3 letters in the guess: ut + vikle comes from the recorded list instead.
    expect(split('utvikle')).toBeNull();
    expect(split('utføre')).toBeNull();
    expect(split('nettverk')).not.toEqual({ first: 'nett', head: 'tverka' });
    // A whole word is still read in its modern spelling.
    expect(tableForm('nb', 'efter')).toBe('etter');
  });
});
