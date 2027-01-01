// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { parseFormTable } from '../src/forms/table';
import { lookUpForms } from '../src/forms/registry';
import { loadUsualForms, withUsualFirst } from '../src/forms/usual';
import { turkishVerb } from '../src/forms/turkish-verbs';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

describe('Turkish verbs with more endings than the table lists (14 Dec 2026)', () => {
  const verbs = new Set(['etmek', 'olmak', 'gerekmek', 'ilerlemek', 'açmak', 'beklemek']);
  const isVerb = (infinitive: string) => verbs.has(infinitive);

  it('reads the infinitive from the stem, with -mak or -mek by its last vowel', () => {
    expect(turkishVerb('edilmiştir', isVerb)).toBe('etmek');
    expect(turkishVerb('olmuştur', isVerb)).toBe('olmak');
    expect(turkishVerb('gerektiğini', isVerb)).toBe('gerekmek');
    expect(turkishVerb('açtığını', isVerb)).toBe('açmak');
  });

  it('reads -iyor where it took the stem\'s last vowel, and the -m of -miyor', () => {
    expect(turkishVerb('ilerliyoruz', isVerb)).toBe('ilerlemek');
    expect(turkishVerb('beklemiyor', isVerb)).toBe('beklemek');
  });

  it('reads no verb where the vowels of the endings do not go with the stem (25 Dec 2026)', () => {
    expect(turkishVerb('partideki', (infinitive) => infinitive === 'parmak')).toBeNull();
    expect(turkishVerb("versailles'daki", (infinitive) => infinitive === 'vermek')).toBeNull();
    // -yor keeps its o after every vowel.
    expect(turkishVerb('yürüyor', (infinitive) => infinitive === 'yürümek')).toBe('yürümek');
  });

  it('knows a word whose every ending is a verb\'s from one that only starts like a verb', () => {
    expect(turkishVerb('dallarla', (infinitive) => infinitive === 'dalmak', { toTheEnd: true })).toBeNull();
    expect(turkishVerb('gelenlerin', (infinitive) => infinitive === 'gelmek', { toTheEnd: true })).toBe('gelmek');
    expect(turkishVerb('gidebiliyordum', (infinitive) => infinitive === 'gitmek', { toTheEnd: true })).toBe('gitmek');
    expect(turkishVerb('gelinceye', (infinitive) => infinitive === 'gelmek', { toTheEnd: true })).toBe('gelmek');
  });

  it('leaves postpositions, "not" and words that only start like a short verb alone', () => {
    expect(turkishVerb('kadar', () => true)).toBeNull();
    expect(turkishVerb('değildi', () => true)).toBeNull();
    expect(turkishVerb('emsalsiz', (infinitive) => infinitive === 'emmek')).toBeNull();
    // A noun with a case ending is no verb: -da is no verb's ending (yolda is yol, not yolmak).
    expect(turkishVerb('yolda', (infinitive) => infinitive === 'yolmak')).toBeNull();
  });

  it('reads göre- as görmek, though göre is "according to", and -dılar as the past (26 Dec 2026)', () => {
    expect(turkishVerb('görerek', (infinitive) => infinitive === 'görmek')).toBe('görmek');
    expect(turkishVerb('göre', () => true)).toBeNull();
    expect(turkishVerb('yokladılar', (infinitive) => ['yoklamak', 'yoklatmak'].includes(infinitive))).toBe('yoklamak');
    expect(turkishVerb('akıyordu', (infinitive) => infinitive === 'akmak', { toTheEnd: true })).toBe('akmak');
    // A tidy word is no form of inmek "to go down".
    expect(turkishVerb('intizamlı', (infinitive) => infinitive === 'inmek')).toBeNull();
  });

  // New text of 27 Dec 2026: "in Germany" was "to take", hatırlatır "reminds" was "remembers".
  it('reads no verb into a name, or into a word made from a noun', async () => {
    const table = withUsualFirst(parseFormTable(new TextDecoder().decode(gunzipSync(readFileSync('public/forms/forms.tr.txt.gz')))), await loadUsualForms('tr'));
    const formOf = (word: string) => lookUpForms(table, 'tr', word)?.candidates[0];
    for (const word of ["almanya'da", 'vertigo', 'kararlılık', 'donanımlı', 'tutarsız']) expect(formOf(word)).toBeUndefined();
    expect(['hatırlatır', 'başlatır', 'bitirelim', 'değiştirilemez', 'durmaksızın'].map(formOf)).toEqual(['hatırlatmak', 'başlatmak', 'bitirmek', 'değiştirmek', 'durmak']);
    expect(formOf('yaşlarındayken')).toBe('yaş');
  });

  it('is what the real table answers for a spelling it does not list', () => {
    const table = parseFormTable(new TextDecoder().decode(gunzipSync(readFileSync('public/forms/forms.tr.txt.gz'))));
    expect(table.candidates('edildi')).toBeNull();
    expect(lookUpForms(table, 'tr', 'edildi')?.candidates).toEqual(['etmek']);
    expect(lookUpForms(table, 'tr', 'yolda')?.candidates).toEqual(['yol']);
    // getirmek is a verb of its own, though Wiktionary also lists it as gelmek's causative; ek "sow" is a short stem.
    expect(lookUpForms(table, 'tr', 'getirip')?.candidates).toEqual(['getirmek']);
    expect(lookUpForms(table, 'tr', 'ekmeden')?.candidates).toEqual(['ekmek']);
    // A noun's endings are read before a verb's with something unknown after them (Kenet, PUD: 409 words right, 9 wrong).
    expect(lookUpForms(table, 'tr', 'partideki')?.candidates).toEqual(['parti']);
    expect(lookUpForms(table, 'tr', 'dallarla')?.candidates).toEqual(['dal']);
  });
});
