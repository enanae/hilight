// @vitest-environment node
// Doubled words, counting words and the Vietnamese family words (interview round on the Languages page, 18 Dec 2026).
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseWordCounts } from '../src/text/best-split';
import { doubledEnding, doubledMeaning, isSofterDouble } from '../src/text/doubled-words';
import { aroundEndings, doubledWord } from '../src/text/analysers/chinese-endings';
import { parseHanziTable } from '../src/text/analysers/chinese';
import hanziTableText from '../src/text/analysers/hanzi-table';
import { setThaiWords } from '../src/text/thai-words';
import { loadVietnameseWords, softerDoubleBase } from '../src/text/vietnamese-words';
import { tokenize } from '../src/text/tokenizer';
import { countedNouns, parseCountingWords } from '../src/vocab/counting-words';
import { VIETNAMESE_FAMILY_WORDS } from '../src/languages/vietnamese-family-words';
import { familyWordsWith } from '../src/vocab/address-words';
import { shownEndings } from '../src/text/analysers/korean-endings';

const table = parseHanziTable(hanziTableText);
const words = (text: string, language: string) => tokenize(text, language).filter((token) => token.isWord);

describe('doubled words', () => {
  it('reads a Vietnamese pair as the second said twice the softer way, by its tone and end', () => {
    expect(isSofterDouble('đo', 'đỏ')).toBe(true);
    expect(isSofterDouble('lành', 'lạnh')).toBe(true);
    expect(isSofterDouble('tim', 'tím')).toBe(true);
    expect(isSofterDouble('đèm', 'đẹp')).toBe(true);
    expect(isSofterDouble('khang', 'khác')).toBe(true);
    // Two words that only look alike: ba bà is "three grandmothers"; xanh has a level tone, so xanh xanh is not this.
    expect(isSofterDouble('ba', 'bà')).toBe(false);
    expect(isSofterDouble('xanh', 'xanh')).toBe(false);
    expect(isSofterDouble('đỏ', 'đỏ')).toBe(false);
  });

  it('joins a Vietnamese softer pair into one word saved as the describing word, and marks it', async () => {
    await loadVietnameseWords();
    const found = words('Trời lành lạnh, ba bà đi.', 'vi');
    expect(found.map((t) => t.text)).toEqual(['Trời', 'lành lạnh', 'ba', 'bà', 'đi']);
    expect(found[1]).toMatchObject({ lemma: 'lạnh', endings: ['lạnh/TWD'] });
    expect(softerDoubleBase('đo đỏ')).toBe('đỏ');
    expect(softerDoubleBase('đẹp đẽ')).toBeNull();
  });

  it('marks a Thai word before the repeat mark, written on or apart', () => {
    setThaiWords(parseWordCounts(strFromU8(gunzipSync(new Uint8Array(readFileSync('public/words/th.txt.gz'))))));
    const found = words('เด็กๆ เดินรอบ ๆ บ้าน', 'th');
    expect(found.map((t) => [t.text, t.endings])).toEqual([
      ['เด็ก', ['ๆ/TW']],
      ['เดิน', undefined],
      ['รอบ', ['ๆ/TW']],
      ['บ้าน', undefined],
    ]);
    expect(words('ต่างๆ', 'th').map((t) => t.endings)).toEqual([['ๆ/TWK']]);
    expect(doubledMeaning('TWK', 'Adjective')).toBe('said twice: all kinds of, various');
  });

  it("says what a Thai doubling adds by the definition's word type", () => {
    expect(doubledMeaning('TW', 'Noun')).toBe('said twice: more than one, as a group');
    expect(doubledMeaning('TW', 'Adjective')).toBe('said twice: really, or done in that way');
    expect(doubledMeaning('TW', 'Verb')).toBe('said twice: again and again');
    expect(doubledMeaning('TW', null)).toBe('said twice');
    expect(shownEndings(`${doubledEnding('ๆ', '')}`, 'Noun')).toEqual([{ text: 'ๆ', meaning: 'said twice: more than one, as a group' }]);
  });

  it('reads Chinese words said twice: AA from a listed verb or describing word, AABB and ABAB from the word inside', () => {
    expect(doubledWord('看看', 'to take a look')).toBe('看/TWV');
    expect(doubledWord('慢慢', 'slowly')).toBe('慢/TWA');
    expect(doubledWord('天天', 'every day')).toBe('天/TWE');
    expect(doubledWord('高高兴兴', 'cheerful')).toBe('高兴/TWA');
    expect(doubledWord('研究研究', 'to look into')).toBe('研究/TWV');
    // Words of their own whose sense is not the character's: 往往 "often", 妈妈 "mum", 谢谢 "thanks".
    expect(doubledWord('往往', 'often')).toBeNull();
    expect(doubledWord('妈妈', 'mum')).toBeNull();
    expect(doubledWord('谢谢', 'to thank')).toBeNull();
  });

  it('reads 走 走, 想 一 想 and 研究 研究 printed as separate words as the verb said twice', () => {
    expect(aroundEndings({ text: '走' }, '去', ['走', null], table)).toEqual({ endings: ['走/TWV'], covered: 1 });
    expect(aroundEndings({ text: '想' }, '我', ['一', '想', null], table)).toEqual({ endings: ['想/TWV'], covered: 2 });
    expect(aroundEndings({ text: '笑' }, '他', ['了', '笑', null], table)).toEqual({ endings: ['笑/TWV', '了/ZH'], covered: 2 });
    expect(aroundEndings({ text: '研究', gloss: 'research; a study; to research' }, null, ['研究', null], table)).toEqual({ endings: ['研究/TWV'], covered: 1 });
    // 去 does not take 走 as its direction ("away") when 走 is said twice after it.
    expect(aroundEndings({ text: '去' }, null, ['走', '走', null], table)).toEqual({ endings: [], covered: 0 });
  });
});

describe('counting words', () => {
  const lists = (language: string) => parseCountingWords(strFromU8(gunzipSync(new Uint8Array(readFileSync(`public/counting/${language}.txt.gz`)))), language);

  it('lists the nouns a Chinese measure word counts, under both its spellings, the most used first', () => {
    const zh = lists('zh');
    const ben = countedNouns(zh, '本', 'zh');
    expect(ben[0]?.gloss).toBe('book');
    expect(countedNouns(zh, '條', 'zh').map((n) => n.gloss)).toContain('fish');
    expect(countedNouns(zh, '条', 'zh').length).toBe(countedNouns(zh, '條', 'zh').length);
    expect(countedNouns(zh, '书', 'zh')).toEqual([]);
  });

  it('lists the nouns of Thai and Vietnamese classifiers, common nouns before rare ones', () => {
    const lem = countedNouns(lists('th'), 'เล่ม', 'th').slice(0, 5).map((n) => n.word);
    expect(lem).toContain('หนังสือ');
    const cuon = countedNouns(lists('vi'), 'cuốn', 'vi').slice(0, 3).map((n) => n.word);
    expect(cuon).toContain('sách');
    // Nouns whose spelling is mostly another word's sink: ออก "sea eagle" is mostly "to go out".
    expect(countedNouns(lists('th'), 'ตัว', 'th').slice(0, 12).map((n) => n.word)).not.toContain('ออก');
  });

  it('keeps every definition short and pointing nowhere else', () => {
    for (const language of ['zh', 'th', 'vi']) {
      for (const nouns of lists(language).values()) {
        for (const noun of nouns) {
          expect(noun.gloss.length).toBeLessThanOrEqual(49);
          expect(noun.gloss).not.toMatch(/\bform of\b|^clipping of|\($/);
        }
      }
    }
  });
});

describe('Vietnamese family words', () => {
  it('knows each family word, in any case, and only in Vietnamese', () => {
    expect(familyWordsWith('Anh', 'vi')).toEqual(VIETNAMESE_FAMILY_WORDS);
    expect(familyWordsWith('ba', 'vi')).toEqual(VIETNAMESE_FAMILY_WORDS);
    expect(familyWordsWith('anh', 'th')).toEqual([]);
    expect(familyWordsWith('sách', 'vi')).toEqual([]);
  });

  it('answers each word with a word of the table, and puts the older above the younger', () => {
    const all = new Set(VIETNAMESE_FAMILY_WORDS.flatMap((group) => group.words.flatMap((row) => row.word.split('/'))));
    for (const group of VIETNAMESE_FAMILY_WORDS) for (const row of group.words) for (const answer of row.answers) expect(all.has(answer)).toBe(true);
    const firstYounger = VIETNAMESE_FAMILY_WORDS.findIndex((group) => !group.older);
    expect(VIETNAMESE_FAMILY_WORDS.slice(firstYounger).every((group) => !group.older)).toBe(true);
  });
});
