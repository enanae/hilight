// @vitest-environment node
// Indonesian (24 Dec 2026): words with small words written onto them, read as forms of a dictionary word.
import { describe, expect, it } from 'vitest';
import { activeSpellings, indonesianWord, isVerbFrom } from '../src/forms/indonesian-words';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { indonesianPieces } from '../src/text/indonesian-pieces';
import { tokenize } from '../src/text/tokenizer';

const WORDS = new Set(['buku', 'ibu', 'anak', 'ambil', 'tulis', 'memiliki', 'menentukan', 'siapa', 'dia', 'teman', 'berlari', 'sayur', 'hari', 'pukul', 'memukul', 'bawah']);
const read = (word: string) => indonesianWord(word, (form) => WORDS.has(form));

describe('an Indonesian spelling the table does not know', () => {
  it('is read without "his", "my", "your" and the particles', () => {
    expect(read('bukunya')).toBe('buku');
    expect(read('ibuku')).toBe('ibu');
    expect(read('temanmu')).toBe('teman');
    expect(read('siapakah')).toBe('siapa');
    expect(read('dialah')).toBe('dia');
    expect(read('bukunyalah')).toBe('buku');
  });

  it('is read as the verb behind di-, ku- and kau-', () => {
    expect(read('diambil')).toBe('ambil');
    expect(read('diambilnya')).toBe('ambil');
    expect(read('kuambil')).toBe('ambil');
    expect(read('kautulis')).toBe('tulis');
    expect(read('dimiliki')).toBe('memiliki');
    expect(read('miliki')).toBe('memiliki');
    expect(read('ditentukan')).toBe('menentukan');
  });

  it('is read once where it is written twice', () => {
    expect(read('anak-anak')).toBe('anak');
    expect(read('teman-temanku')).toBe('teman');
    expect(read('berlari-lari')).toBe('berlari');
    expect(read('sayur-sayuran')).toBe('sayur');
    expect(read('memukul-mukul')).toBe('memukul');
  });

  it('is no verb with ku- or di- in front where both halves have it (kunang-kunang "firefly", not menang "to win")', () => {
    const known = new Set(['menang', 'mengambil', 'kunang-kunang']);
    expect(indonesianWord('kunang-kunang', (form) => known.has(form))).toBeNull();
    expect(indonesianWord('kunang-kunangnya', (form) => known.has(form))).toBe('kunang-kunang');
    expect(indonesianWord('ambil-ambil', (form) => known.has(form))).toBe('mengambil');
  });

  it('is left alone where nothing known remains', () => {
    expect(read('rumahnya')).toBeNull();
    expect(read('jakarta')).toBeNull();
    expect(read('non-anak')).toBeNull();
  });
});

describe('the words an Indonesian spelling is looked up by', () => {
  const lookedUp = (word: string) => {
    setFormTable('id', parseFormTable('#hilight-forms 1 lemma-edits\nkepala\nkompetisi\npala\n'));
    const forms = fallbackForms('id', word);
    setFormTable('id', null);
    return forms;
  };

  it('are the one word the table reads it as, never what is left when more is taken off', () => {
    expect(lookedUp('kepalanya')).toEqual(['kepala']);
  });

  it('are the root where the table does not know the word', () => {
    expect(lookedUp('berkompetisi')).toEqual(['kompetisi']);
  });
});

describe('the verb with me- in front', () => {
  it('is spelled by the first letter of the verb', () => {
    const first = (verb: string) => activeSpellings(verb)[0];
    expect(['kirim', 'pakai', 'sapu', 'tulis', 'baca', 'dengar', 'lihat', 'ambil'].map(first)).toEqual(['mengirim', 'memakai', 'menyapu', 'menulis', 'membaca', 'mendengar', 'melihat', 'mengambil']);
  });
});

describe('the parts shown around an Indonesian word', () => {
  const row = (printed: string, lemma: string, kind = 'Noun') => indonesianPieces(printed, lemma, kind)?.map(({ text, meaning }) => [text, meaning]) ?? null;

  it('names what is written onto a noun', () => {
    expect(row('bukunya', 'buku')).toEqual([['buku', null], ['-nya', 'his, her, its, the']]);
    expect(row('Anak-anakku', 'anak')).toEqual([['anak', null], ['-anak', 'more than one'], ['-ku', 'my']]);
  });

  it('names who does it, and to whom, around a verb', () => {
    expect(row('diambilnya', 'ambil', 'Verb')).toEqual([['di-', 'is done, was done'], ['ambil', null], ['-nya', 'by him, by her']]);
    expect(row('kuambil', 'ambil', 'Verb')).toEqual([['ku-', 'I'], ['ambil', null]]);
    expect(row('mengambilnya', 'ambil', 'Verb')).toEqual([['mengambil', null], ['-nya', 'him, her, it']]);
    expect(row('naiknya', 'naik', 'Verb')).toEqual([['naik', null], ['-nya', 'his, her, its, the']]);
    expect(row('dimiliki', 'memiliki', 'Verb')).toEqual([['di-', 'is done, was done'], ['miliki', null]]);
  });

  it('shows none where nothing is written onto the word', () => {
    expect(row('buku', 'buku')).toBeNull();
    expect(row('membaca', 'baca', 'Verb')).toBeNull();
    expect(row('terbaik', 'baik', 'Adjective')).toBeNull();
  });
});

describe('an Indonesian word written with a hyphen', () => {
  it('is one word on the page', () => {
    const words = tokenize('Tiba-tiba anak-anak itu tertawa.', 'id').filter((token) => token.isWord).map((token) => token.text);
    expect(words).toEqual(['Tiba-tiba', 'anak-anak', 'itu', 'tertawa']);
  });
});

describe('the verb made from an Indonesian word', () => {
  it('has me- or di- in front, with any ending', () => {
    for (const [verb, root] of [['menumpuk', 'tumpuk'], ['dimulainya', 'mulai'], ['mengolah', 'olah'], ['menusuknya', 'tusuk']] as const) expect(isVerbFrom(verb, root)).toBe(true);
  });

  it('is neither the word itself nor a word that only begins alike', () => {
    for (const [word, root] of [['mereka', 'mereka'], ['menterinya', 'menteri'], ['pembicara', 'bicara'], ['dirinya', 'diri']] as const) expect(isVerbFrom(word, root)).toBe(false);
  });
});
