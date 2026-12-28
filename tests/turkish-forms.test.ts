// Turkish words the table of forms lacks, found by what is written onto them (25 Dec 2026).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { turkishStems } from '../src/dictionary/turkish-endings';
import { glossEntry } from '../src/dictionary/word-glosses';
import { setFormTable, tableForm } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { tableReadAsAt, usualListAt } from '../src/forms/usual-lists';

const TABLE = '#hilight-forms 1 lemma-edits\nkadro 5|0 5lar|0\ndoğramak 8|0 5r|0\nhaşlamak 8|0 5r|0\ngörmek 6|0 3ür|0\nfestival 8|0 8ler|0\nmart 4|0 4in|0\nhit 3|0 3ler|0\nzekâ 4|0 4sı|0\nservis 6|0 6i|0\nservi 5|0\n';

const WITH_TABLE =
  '#hilight-forms 1 lemma-edits\naslan 5|0 5lar|0\nasmak 5|0\najan 4|0 4da|0\najanda 6|0\nfay 3|0 3da|0\nfayda 5|0\ntop 3|0 3lar|0\ntoplamak 8|0 4ar|0\npara 4|0 4sı|0\nparası 6|0\n';

describe('Turkish "with" (-la, -le, -yla, -yle)', () => {
  beforeAll(() => setFormTable('tr', parseFormTable(WITH_TABLE)));
  afterAll(() => setFormTable('tr', null));

  // Found by the nightly run of 27 Dec 2026: these followed "to hang", "spy" and "fault line".
  it.each([
    ['aslanla', 'aslan'],
    ['ajandayla', 'ajanda'],
    ['faydayla', 'fayda'],
    ['toplarla', 'top'],
    ['parasıyla', 'para'],
  ])('%s is a form of %s', (word, form) => expect(tableForm('tr', word)).toBe(form));
});

describe('Turkish words the table of forms lacks', () => {
  beforeAll(() => setFormTable('tr', parseFormTable(TABLE)));
  afterAll(() => setFormTable('tr', null));

  it.each([
    ['kadrolu', 'kadro'],
    ['zeka', 'zekâ'],
  ])('%s is %s', (word, form) => expect(fallbackForms('tr', word)[0]).toBe(form));

  it('reads a command as a form of its verb', () => expect(tableForm('tr', 'doğrayın')).toBe('doğramak'));

  it('reads göre- as a form of görmek, so that nothing shorter is looked for', () => {
    expect(tableForm('tr', 'görebiliriz')).toBe('görmek');
    expect(fallbackForms('tr', 'görebiliriz')).toEqual([]);
  });

  it('is no form of a word that is only the beginning of the listed one: servisi is servis, no servi "cypress"', () => {
    expect(fallbackForms('tr', 'servisi')).not.toContain('servi');
  });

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

  // Compared with version 2.5.0 itself on 27 Dec 2026: some 570 words would have lost the level given there.
  it('reads verbs of two letters and göre- as version 2.5.0 did, for the levels given there', () => {
    const table = parseFormTable(`${WITH_TABLE}görmek 6|0\n`);
    setFormTable('tr', tableReadAsAt('tr', 1, table));
    expect(tableForm('tr', 'aslanla')).toBe('aslan');
    expect(tableForm('tr', 'görebilir')).toBeNull();
    setFormTable('tr', parseFormTable(TABLE));
  });

  it('leaves artırmak out of the list as version 2.5.0 had it, where artırdı followed artmak "to increase"', () => {
    const today = new Map([['artırmak', 'artırmak']]);
    expect(usualListAt('tr', 1, today).has('artırmak')).toBe(false);
    expect(usualListAt('tr', 2, today).has('artırmak')).toBe(true);
  });

  it('leaves aksatmak out of the list as version 2.5.0 had it, and knows what ördüler followed there', () => {
    const today = new Map([['aksatmak', 'aksatmak']]);
    expect(usualListAt('tr', 1, today).has('aksatmak')).toBe(false);
    expect(usualListAt('tr', 1, today).get('ördüler')).toBe('örtmek');
    expect(usualListAt('tr', 2, today).get('ördüler')).toBeUndefined();
  });

  it('answers for an earlier version as that version did, so that a level given there is found again', () => {
    const table = parseFormTable('#hilight-forms 1 lemma-edits\naltın 5|0\nalt 3|0 3ında|0\n');
    const wordOf = (listNumber: number): string | null => {
      setFormTable('tr', tableReadAsAt('tr', listNumber, table));
      return tableForm('tr', 'altındaydı');
    };
    expect(wordOf(1)).toBe('altın');
    expect(wordOf(2)).toBe('alt');
  });
});
