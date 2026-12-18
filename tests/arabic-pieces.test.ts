import { describe, expect, it } from 'vitest';
import { arabicPieces } from '../src/text/arabic-pieces';

const row = (printed: string, word: string) => arabicPieces(printed, word)?.map((part) => `${part.text}${part.meaning ? ` ${part.meaning}` : ''}`) ?? null;

describe('the pieces Arabic writes onto a word (Ane, 18 Dec 2026)', () => {
  it('names "and" in front and "my" at the end of وَجَدَّتِي', () => {
    expect(row('وَجَدَّتِي', 'جدة')).toEqual(['وَـ and', 'جَدَّة', 'ـي my']);
  });

  it('names prepositions, the article and the future', () => {
    expect(row('لِمَنْ', 'من')).toEqual(['لِـ for, to', 'مَن']);
    expect(row('سَأَقْرَأُ', 'أقرأ')).toEqual(['سَـ will', 'أَقْرَأ']);
    expect(row('وَالْبَيْتُ', 'بيت')).toEqual(['وَـ and', 'الْـ the', 'بَيْت']);
    expect(row('لِلْبَيْتِ', 'بيت')).toEqual(['لِـ for, to', 'لْـ the', 'بَيْت']);
    expect(row('بِالْقَلَمِ', 'قلم')).toEqual(['بِـ with, by, in', 'الْـ the', 'قَلَم']);
  });

  it('names لِ before a verb in the present as "so that, to; let", not "for"', () => {
    expect(arabicPieces('لِنَعُدَّ', 'نعد', 'Verb')?.map((part) => part.meaning)).toEqual(['so that, to; let', null]);
    expect(arabicPieces('لِبَيْتٍ', 'بيت', 'Noun')?.map((part) => part.meaning)).toEqual(['for, to', null]);
  });

  it('names a pronoun on the end, the longest that fits', () => {
    expect(row('كِتَابُهُمَا', 'كتاب')).toEqual(['كِتَاب', 'ـهُمَا their, them (two)']);
    expect(row('أُمِّي', 'أم')).toEqual(['أُمّ', 'ـي my']);
    expect(row('فَأَعْطَاهَا', 'أعطى')).toEqual(['فَـ so, then', 'أَعْطَى', 'ـهَا her, its']);
  });

  it('shows no row for a word as it is, or with letters around it that are not a known piece', () => {
    expect(row('بَيْتٌ', 'بيت')).toBeNull();
    expect(row('يَكْتُبُونَ', 'كتب')).toBeNull();
    expect(row('مَشْغُولَتَانِ', 'مشغولة')).toBeNull();
    expect(row('سَمَكَةٌ', 'مكة')).toBeNull();
  });
});
