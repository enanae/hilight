/** @vitest-environment jsdom */
// What an Arabic form adds, from the tables with their vowels (Ane, 18 Dec 2026: سَأَقْرَأُ should say "I", and
// مَشْغُولَتَانِ and مَشْغُولَانِ had no row at all).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { cardHolding, tablesFor } from '../src/app/components/word-panel/FormCard';
import { formMeaning } from '../src/forms/form-meaning';
import { loadParadigms, ownTables, type ParadigmTable } from '../src/forms/paradigms';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

let table: ParadigmTable;

beforeAll(async () => {
  // Unzipped here, as a server sending it with Content-Encoding would have it: jsdom's Blob cannot stream.
  const bytes = gunzipSync(readFileSync('public/forms/paradigms.ar.txt.gz'));
  const response = { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  table = (await loadParadigms('ar', async () => response as unknown as Response))!;
});

function meaning(lemma: string, printed: string): string | null {
  const found = tablesFor(table, lemma, printed, 'ar');
  const card = found && cardHolding(found.tables, printed, 'ar', '');
  return card && formMeaning(card, 'ar');
}

describe('the row of an Arabic form', () => {
  it('names the person a verb form is for, told apart by its vowels', () => {
    expect(meaning('قرأ', 'أَقْرَأُ')).toBe('I (present)');
    expect(meaning('كتب', 'كَتَبْتُ')).toBe('I (past)');
    expect(meaning('كتب', 'كَتَبْتَ')).toBe('you, a man (past)');
    expect(meaning('كتب', 'يَكْتُبُ')).toBe('he (present)');
    // Written the same for both: the row names both.
    expect(meaning('كتب', 'تَكْتُبُ')).toBe('she or you, a man (present)');
    // Written without vowels it is more persons still, those a text has most first.
    expect(meaning('رفض', 'رفضت')).toBe('she, I or you (past)');
    expect(meaning('كتب', 'تكتب')).toBe('she or you, a man (present)');
    expect(meaning('كتب', 'كتبتما')).toBe('you two (past)');
    // No form has these vowels: no row rather than a wrong one.
    expect(meaning('كتب', 'كُتُبٌ')).toBeNull();
  });

  it('takes the table of the verb whose vowels the print has, of two spelled alike', () => {
    // مَكُنَ "to be strong" and مَكَّنَ "to enable" are both مكن without vowels (Arabic starter check, 18 Dec 2026).
    expect(table.of('مكن').map((paradigm) => paradigm.word)).toEqual(['مكن', 'مَكَّنَ', 'مَكِنَ']);
    expect(meaning('مكن', 'تُمَكِّنُ')).toBe('she or you, a man (present)');
    expect(meaning('مكن', 'مَكُنَ')).toBe('he (past)');
    // The Vocabulary page, which has the saved letters only, shows مكن's own table as before.
    expect(ownTables(table.of('مكن')).map((paradigm) => paradigm.word)).toEqual(['مكن']);
  });

  it('names two, more than two and the feminine of an adjective, the subject forms too', () => {
    expect(meaning('مشغول', 'مَشْغُولَتَانِ')).toBe('two, feminine (dual)');
    expect(meaning('مشغول', 'مَشْغُولَانِ')).toBe('two (dual)');
    expect(meaning('مشغول', 'مَشْغُولُونَ')).toBe('more than two (plural)');
    expect(meaning('مشغول', 'مَشْغُولَةٌ')).toBe('feminine');
    expect(meaning('مشغول', 'مَشْغُولٌ')).toBeNull();
    // Participles decline as adjectives, also where the dictionary gives only their head line.
    expect(meaning('ذاهب', 'ذَاهِبَتَانِ')).toBe('two, feminine (dual)');
    expect(meaning('ذاهب', 'ذَاهِبُونَ')).toBe('more than two (plural)');
    expect(meaning('نائم', 'نَائِمَةٌ')).toBe('feminine');
  });
});
