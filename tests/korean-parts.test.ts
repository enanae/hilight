import { describe, expect, it } from 'vitest';
import { mayBeKoreanParts, withPartSenses } from '../src/dictionary/korean-parts';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string, ...texts: string[]): DictionaryEntry => ({ word, definitions: texts.map((text) => ({ partOfSpeech: 'Noun', text })) }) as DictionaryEntry;
const firsts = async (language: string, ...parts: DictionaryEntry[]) => (await withPartSenses(language, parts)).map((part) => part.definitions[0]!.text);

describe('the parts of a Korean compound', () => {
  it('are shown by their usual sense, not the first the dictionary lists', async () => {
    expect(await firsts('ko', entry('상가', 'shopping street'), entry('시장', 'hunger', 'market'))).toEqual(['shopping complex; shopping mall', 'market']);
  });

  it('read a last syllable as the ending it is there (여행기 "travel" + "record")', async () => {
    const [, last] = await firsts('ko', entry('여행', 'travel'), entry('기', 'spirit; energy'));
    expect(last).toContain('record');
  });

  it('read the same syllable as a word when it comes first', async () => {
    const [first] = await firsts('ko', entry('시장', 'hunger'), entry('기', 'spirit; energy'));
    expect(first).toBe('market');
  });

  it('leave one syllable before the last as the dictionary has it (저영양 "low nutrition", not 저 "author")', async () => {
    expect((await firsts('ko', entry('저', 'low'), entry('영양', 'nutrition')))[0]).toBe('low');
  });

  it('read a last syllable after the name of a place as the kind of place (뉴욕시 "New York" + "city")', async () => {
    const newYork: DictionaryEntry = { word: '뉴욕', phonetic: '', definitions: [{ partOfSpeech: 'Proper noun', text: 'New York' }] };
    expect((await firsts('ko', newYork, entry('시', 'poem')))[1]).toBe('city');
    expect((await firsts('ko', newYork, entry('주', 'week')))[1]).toBe('state');
    expect((await firsts('ko', entry('사고', 'accident'), entry('시', 'poem')))[1]).toBe('when, at the time of; city; poem');
  });

  it('read a last syllable after a number as what is counted (삼십초 "thirty" + "second", not "candle")', async () => {
    expect((await firsts('ko', entry('삼십', 'thirty'), entry('초', 'candle')))[1]).toBe('second');
    expect((await firsts('ko', entry('십오', 'fifteen'), entry('분', 'anger')))[1]).toMatch(/^minute/);
    expect((await firsts('ko', entry('스무', 'twenty'), entry('살', 'flesh')))[1]).toBe('years old');
    expect((await firsts('ko', entry('부', 'part'), entry('분', 'anger')))[1]).toBe('person (polite); part, portion');
    expect((await firsts('ko', entry('수십', 'scores'), entry('분', 'anger')))[1]).toMatch(/^minute/);
  });

  it('read a word before a verb as the noun it is (비오다 "rain" + "to come", not "not"), and before 하다 as the prefix', async () => {
    expect((await firsts('ko', entry('비', 'rain'), entry('오다', 'to come')))[0]).toBe('rain');
    expect((await firsts('ko', entry('재', 'ash'), entry('점검하다', 'to inspect')))[0]).toBe('again');
  });

  it('read 주의 at the end of a longer word as "-ism"', async () => {
    expect((await firsts('ko', entry('개혁', 'reform'), entry('주의', 'caution')))[1]).toBe('-ism, a set of beliefs');
  });

  it('are pieces of one syllable only where they are known to join others (the name 아니타 is not "no" + "someone")', () => {
    expect(mayBeKoreanParts('아니', '타')).toBe(false);
    expect(mayBeKoreanParts('거리', '다')).toBe(false);
    expect(mayBeKoreanParts('나무', '꾼')).toBe(true);
    expect(mayBeKoreanParts('밥', '먹다')).toBe(true);
    expect(mayBeKoreanParts('경제', '영역')).toBe(true);
  });

  it('read a syllable that starts a word as the prefix it is there (총책임자 "general" + "person in charge", not "gun")', async () => {
    expect((await firsts('ko', entry('총', 'gun; rifle'), entry('책임자', 'person in charge')))[0]).toBe('total, general');
  });

  it('keep the other senses after it, none twice', async () => {
    const [, market] = await withPartSenses('ko', [entry('상가', 'shopping street'), entry('시장', 'hunger', 'market')]);
    expect(market!.definitions.map((d) => d.text)).toEqual(['market', 'hunger']);
  });

  it('stay as they are in other languages, and when there is only one', async () => {
    const parts = [entry('sol', 'sun'), entry('lys', 'light')];
    expect(await withPartSenses('da', parts)).toBe(parts);
    const one = [entry('시장', 'hunger')];
    expect(await withPartSenses('ko', one)).toBe(one);
  });
});
