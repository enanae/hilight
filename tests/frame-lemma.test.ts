// @vitest-environment node
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { readFileSync } from 'node:fs';
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadParadigms } from '../src/forms/paradigms';
import { setFormTable } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import { lemmaByFrame } from '../src/app/frame-lemma';

describe('which verb a spelling is, by what follows it (Ane, 11 Dec: "de la en plan" read as "to let")', () => {
  beforeAll(async () => {
    const table = (file: string) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file}`)).toString('utf8'));
    setFormTable('nb', joinTables([table('forms.nb.wiktionary.txt.gz'), table('forms.nb.ordbank.txt.gz')]));
    const paradigms = readFileSync('public/forms/paradigms.nb.txt.gz');
    await loadParadigms('nb', async () => new Response(gunzipSync(paradigms).toString('utf8')));
  }, 30000);
  afterAll(() => setFormTable('nb', null));

  it('is legge with no infinitive after it, la (let) with one', () => {
    expect(lemmaByFrame('nb', 'la', ' en plan.')).toBe('legge');
    expect(lemmaByFrame('nb', 'la', ' seg ned på sengen.')).toBe('legge');
    expect(lemmaByFrame('nb', 'la', ' meg gå!')).toBe('la');
    expect(lemmaByFrame('nb', 'La', ' oss spise nå.')).toBe('la');
  });

  it('says nothing for a spelling that is not two such verbs', () => {
    expect(lemmaByFrame('nb', 'gikk', ' hjem.')).toBeNull();
  });
});
