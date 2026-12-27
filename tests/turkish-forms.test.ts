// Turkish words the table of forms lacks, found by what is written onto them (25 Dec 2026).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { turkishStems } from '../src/dictionary/turkish-endings';
import { glossEntry } from '../src/dictionary/word-glosses';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';

const TABLE = '#hilight-forms 1 lemma-edits\nkadro 5|0 5lar|0\ndoğramak 8|0 5r|0\nhaşlamak 8|0 5r|0\ngörmek 6|0 3ür|0\nfestival 8|0 8ler|0\nmart 4|0 4in|0\nhit 3|0 3ler|0\nzekâ 4|0 4sı|0\n';

describe('Turkish words the table of forms lacks', () => {
  beforeAll(() => setFormTable('tr', parseFormTable(TABLE)));
  afterAll(() => setFormTable('tr', null));

  it.each([
    ['kadrolu', 'kadro'],
    ['doğrayın', 'doğramak'],
    ['görebiliriz', 'görmek'],
    ['zeka', 'zekâ'],
  ])('%s is %s', (word, form) => expect(fallbackForms('tr', word)[0]).toBe(form));

  it('finds a name before an apostrophe as a name is written', () => {
    expect(fallbackForms('tr', "türkiye'nin")).toEqual(['Türkiye']);
    expect(fallbackForms('tr', "ab'nin")).toEqual(['AB', 'ab']);
    expect(fallbackForms('tr', "festivali'nde")[0]).toBe('festival');
  });

  it('makes a name no form of another word (Martin is no March, Hitler no hit)', () => {
    expect(fallbackForms('tr', "martin'in")).toEqual([]);
    expect(fallbackForms('tr', "hitler'in")).toEqual([]);
  });

  it('gives the stem of "is doing" the vowel it loses', () => {
    expect(turkishStems('haşlıyor')[0]).toBe('haşlamak');
  });

  it('leaves at least four letters of a word', () => {
    expect(turkishStems('nevada')).not.toContain('nev');
  });

  it("finds HiLight's own definition of a word by what the word is built on", async () => {
    expect((await glossEntry('tr', 'laikliğe'))?.word).toBe('laiklik');
  });
});
