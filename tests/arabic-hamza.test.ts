// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { hamzaSpellings } from '../src/forms/arabic-hamza';
import { lookUpForms, setFormTable, tableForm } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';

afterEach(() => setFormTable('ar', null));

const table = (...lines: string[]) => parseFormTable(['#hilight-forms 1 lemma-edits', ...lines, ''].join('\n'));

describe('Arabic written without its hamza (held-out checks, 14 and 15 Dec 2026)', () => {
  it('tries hamza on the first alif, at the start or after the letters joined before a word', () => {
    expect(hamzaSpellings('الاعوام')).toEqual(['الأعوام', 'الإعوام', 'الآعوام']);
    expect(hamzaSpellings('بالاضافة')).toContain('بالإضافة');
    // The article's own alif is not a hamza.
    expect(hamzaSpellings('الكتاب')).toEqual([]);
  });

  it('reads a word the table lacks as the spelling with hamza the table knows, and leaves known words alone', () => {
    const forms = table('إنتاج 0الإنتاج|0', 'ان');
    setFormTable('ar', forms);
    expect(tableForm('ar', 'انتاج')).toBe('إنتاج');
    expect(tableForm('ar', 'الانتاج')).toBe('إنتاج');
    expect(lookUpForms(forms, 'ar', 'ان')?.self).toBe('ان');
    expect(tableForm('ar', 'كتاب')).toBeNull();
  });

  it('takes the spelling that is a word of its own first: الى is إلى "to", not a form of ألوة "aloe"', () => {
    setFormTable('ar', table('ألوة 0ألى|0', 'إلى'));
    expect(tableForm('ar', 'الى')).toBe('إلى');
  });

  it('leaves the word as it is when its spellings are forms of different words, or it is short and not a common word', () => {
    // الآخرين "the others" (آخر) or الأخرين (أخر "to delay"): no guess.
    setFormTable('ar', table('آخر 0الآخرين|0', 'أخر 0الأخرين|0'));
    expect(tableForm('ar', 'الاخرين')).toBeNull();
    // اير in "اير فرانس" (Air France) is no أير.
    setFormTable('ar', table('أير'));
    expect(tableForm('ar', 'اير')).toBeNull();
  });
});
