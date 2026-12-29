// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { joinTables, parseFormTable } from '../src/forms/table';
import { setFormTable, tableForm } from '../src/forms/registry';

const table = (file: string) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file}`)).toString('utf8'));

describe("Danish forms from COR, after Wiktionary's table (18 Dec 2026)", () => {
  it('reads forms Wiktionary lacks as their word, and leaves the ones it knows as they were', () => {
    setFormTable('da', joinTables([table('forms.da.txt.gz'), table('forms.da.cor.txt.gz')]));
    expect(tableForm('da', 'stråler')).toBe('stråle');
    expect(tableForm('da', 'lækkert')).toBe('lækker');
    expect(tableForm('da', 'programmet')).toBe('program');
    // Forms of the words with our own definitions (glosses-da-own.txt, 20 Dec 2026).
    expect(tableForm('da', 'pressemeddelelsen')).toBe('pressemeddelelse');
    expect(tableForm('da', 'abonnenter')).toBe('abonnent');
    setFormTable('da', table('forms.da.txt.gz'));
    const before = tableForm('da', 'huset');
    setFormTable('da', joinTables([table('forms.da.txt.gz'), table('forms.da.cor.txt.gz')]));
    expect(tableForm('da', 'huset')).toBe(before);
    setFormTable('da', null);
  });

  it('is listed after Wiktionary in the index the app downloads', () => {
    const index = JSON.parse(readFileSync('public/forms/tables.json', 'utf8'));
    expect(index.languages.da.files.map((f: { path: string }) => f.path)).toEqual(['forms.da.txt.gz', 'forms.da.cor.txt.gz']);
  });
});
