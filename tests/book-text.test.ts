// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { rightToLeftRuns } from '../src/app/components/BookText';

const runs = (text: string) => rightToLeftRuns(text).map(([start, end]) => text.slice(start, end));

describe('the book words in a sentence of the app (R23 youssef-3, youssef-13)', () => {
  it('finds each run of Arabic or Hebrew, with the mark that ends it, and nothing of the English round it', () => {
    expect(runs('Chapters 1 to 2 · last read: لِنَعُدَّ الحَيَوَانَاتِ')).toEqual(['لِنَعُدَّ الحَيَوَانَاتِ']);
    expect(runs('Chapter 1 · أُحِبُّ أَنْ أَقْرَأَ!')).toEqual(['أُحِبُّ أَنْ أَقْرَأَ!']);
    expect(runs('Chapter 28 · سمبقوابر · 3 sentences')).toEqual(['سمبقوابر']);
    expect(runs('Words that match “שלום עולם”')).toEqual(['שלום עולם']);
    expect(runs('لِمَنْ سَأقْرَأُ؟ and more')).toEqual(['لِمَنْ سَأقْرَأُ؟']);
  });

  it('finds none in English or in Latin-script book words', () => {
    expect(runs('Chapter 3 · La decisión')).toEqual([]);
  });
});
