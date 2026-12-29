// @vitest-environment node
// The forms added to the Ukrainian table by hand (tools/own-forms-uk.txt, tools/add-own-forms.py): the list and the table agree.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { expect, it } from 'vitest';
import { parseFormTable } from '../src/forms/table';

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const table = parseFormTable(strFromU8(gunzipSync(new Uint8Array(read('../public/forms/forms.uk.txt.gz')))));
const listed = read('../tools/own-forms-uk.txt').toString('utf8').split('\n').filter((line) => line && !line.startsWith('#')).map((line) => line.split(' '));

it('gives every form in the list its word', () => {
  const missing = listed.flatMap(([word = '', ...forms]) => forms.filter((form) => form !== word && !table.candidates(form)?.includes(word)));
  expect(missing).toEqual([]);
});

it('knows the forms of a word Wiktionary lacks', () => {
  expect(table.candidates('поголився')).toEqual(['поголитися']);
  expect(table.candidates('майка')).not.toContain('майк');
});
