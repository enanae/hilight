// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { hamzaSpellings } from '../src/forms/arabic-hamza';
import { lookUpForms, setFormTable, tableForm } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { tableReadAsAt } from '../src/forms/usual-lists';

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
    const forms = table('إنتاج 0الإنتاج|0', 'اسم');
    setFormTable('ar', forms);
    expect(tableForm('ar', 'انتاج')).toBe('إنتاج');
    expect(tableForm('ar', 'الانتاج')).toBe('إنتاج');
    expect(lookUpForms(forms, 'ar', 'اسم')?.self).toBe('اسم');
    expect(tableForm('ar', 'كتاب')).toBeNull();
  });

  it('reads a word written with a hamza the dictionary has not as the word without it (26 Dec)', () => {
    setFormTable('ar', table('اجتماع', 'والى'));
    expect(tableForm('ar', 'إجتماع')).toBe('اجتماع');
    expect(tableForm('ar', 'وإلى')).toBeNull();
    expect(tableForm('ar', 'إكس')).toBeNull();
  });

  it('reads the common words news text writes without hamza as those words, before a rarer word the table has (new text, 15 Dec)', () => {
    const forms = table('مسى 0امس|0', 'ال 0ام|0', 'أن');
    setFormTable('ar', forms);
    expect(tableForm('ar', 'امس')).toBe('أمس');
    expect(tableForm('ar', 'ام')).toBe('أم');
    expect(tableForm('ar', 'ان')).toBe('أن');
    expect(tableForm('ar', 'فى')).toBe('في');
    // إحدى "one of", not احدي, a form of حدا "to spur on".
    expect(tableForm('ar', 'احدى')).toBe('إحدى');
  });

  it('reads a final ى the table does not know as ي: البريطانى is البريطاني (new text, 15 Dec)', () => {
    setFormTable('ar', table('بريطاني 0البريطاني|0', 'على'));
    expect(tableForm('ar', 'البريطانى')).toBe('بريطاني');
    expect(tableForm('ar', 'على')).toBe('على');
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

  it('takes a hamza off only where the word starts with an alif: الإثنين is اثنان, إنهم "indeed they" no form of نهم "greedy"', () => {
    const forms = table('اثنان 0الاثنين|0', 'نهم 0انهما|0');
    setFormTable('ar', forms);
    expect(tableForm('ar', 'الإثنين')).toBe('اثنان');
    expect(tableForm('ar', 'إنهما')).toBeNull();
    // Version 2.5.0 left every hamza as it was.
    setFormTable('ar', tableReadAsAt('ar', 4, forms));
    expect(tableForm('ar', 'الإثنين')).toBeNull();
  });
});
