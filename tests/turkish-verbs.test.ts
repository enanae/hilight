// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { parseFormTable } from '../src/forms/table';
import { lookUpForms } from '../src/forms/registry';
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

  it('leaves postpositions, "not" and words that only start like a short verb alone', () => {
    expect(turkishVerb('kadar', () => true)).toBeNull();
    expect(turkishVerb('değildi', () => true)).toBeNull();
    expect(turkishVerb('emsalsiz', (infinitive) => infinitive === 'emmek')).toBeNull();
    // A noun with a case ending is no verb: -da is no verb's ending (yolda is yol, not yolmak).
    expect(turkishVerb('yolda', (infinitive) => infinitive === 'yolmak')).toBeNull();
  });

  it('is what the real table answers for a spelling it does not list', () => {
    const table = parseFormTable(new TextDecoder().decode(gunzipSync(readFileSync('public/forms/forms.tr.txt.gz'))));
    expect(table.candidates('edildi')).toBeNull();
    expect(lookUpForms(table, 'tr', 'edildi')?.candidates).toEqual(['etmek']);
    expect(lookUpForms(table, 'tr', 'yolda')?.candidates).toEqual(['yol']);
    // getirmek is a verb of its own, though Wiktionary also lists it as gelmek's causative; ek "sow" is a short stem.
    expect(lookUpForms(table, 'tr', 'getirip')?.candidates).toEqual(['getirmek']);
    expect(lookUpForms(table, 'tr', 'ekmeden')?.candidates).toEqual(['ekmek']);
  });
});
