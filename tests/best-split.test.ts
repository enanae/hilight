// @vitest-environment node
// Golden splits of real sentences, with the real word lists and counts the app loads (best-split.ts).
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bestSplit, keysOf, parseWordCounts, wordCountsOf } from '../src/text/best-split';
import { parseThaiGrammarWords, setThaiWords } from '../src/text/thai-words';
import { tokenize } from '../src/text/tokenizer';
import { loadVietnameseWords } from '../src/text/vietnamese-words';

const THAI_LIST = new Uint8Array(readFileSync(new URL('../public/words/th.txt.gz', import.meta.url)) as ArrayLike<number>);

/** The words of the text, as the reader sees them, separated by "|". */
const split = (text: string, language: string) =>
  tokenize(text, language)
    .filter((token) => token.isWord)
    .map((token) => token.text)
    .join('|');

describe('the best split of a run of pieces', () => {
  const keyOf = keysOf(['a', 'b', 'c', 'd']);

  it('takes the fewest words when the list has no counts', () => {
    expect(bestSplit(4, 4, keyOf, wordCountsOf(['ab', 'bcd']))).toEqual([1, 3]);
    expect(bestSplit(4, 4, keyOf, wordCountsOf([]))).toEqual([1, 1, 1, 1]);
  });

  it('weighs words by their counts: a rare listed word does not swallow two common ones', () => {
    const list = parseWordCounts('#total\t1000000\na\t20000\nb\t20000\nab\t50\nc\t10\nd\t10\ncd\t500\n');
    expect(bestSplit(4, 4, keyOf, list)).toEqual([1, 1, 2]);
  });

  it('joins no more pieces than allowed', () => {
    expect(bestSplit(4, 2, keyOf, wordCountsOf(['abcd']))).toEqual([1, 1, 1, 1]);
  });
});

describe('the keys of rows of pieces', () => {
  it('are the pieces from start to end, with what stands between them', () => {
    expect(keysOf(['ab', 'c', 'def'])(0, 2)).toBe('abc');
    const spaced = keysOf(['xe', 'đạp', 'mới'], ' ');
    expect([spaced(0, 1), spaced(0, 2), spaced(1, 3), spaced(2, 3)]).toEqual(['xe', 'xe đạp', 'đạp mới', 'mới']);
  });
});

describe('Thai: golden splits', () => {
  // With the grammar words the app loads with the list (thai-words.ts): ทุก, มาก and ไป keep uncounted listed words apart.
  beforeAll(() => setThaiWords(parseWordCounts(strFromU8(gunzipSync(THAI_LIST))), parseThaiGrammarWords(readFileSync(new URL('../src/dictionary/grammar-senses/th.txt', import.meta.url), 'utf8') as string)));
  afterAll(() => setThaiWords(null));

  it.each([
    // "Mother buys vegetables at the market": แม่ซื้อ (a guardian spirit) is listed, but the longest match was wrong here.
    ['แม่ซื้อผักที่ตลาด', 'แม่|ซื้อ|ผัก|ที่|ตลาด'],
    // "Mother buys sweets for her child."
    ['แม่ซื้อขนมให้ลูก', 'แม่|ซื้อ|ขนม|ให้|ลูก'],
    // "That woman goes to the library every day": the browser cuts ผู้หญิง and ห้องสมุด in two.
    ['ผู้หญิงคนนั้นไปห้องสมุดทุกวัน', 'ผู้หญิง|คน|นั้น|ไป|ห้องสมุด|ทุก|วัน'],
    // "My father works at the hospital."
    ['พ่อของฉันทำงานที่โรงพยาบาล', 'พ่อ|ของ|ฉัน|ทำงาน|ที่|โรงพยาบาล'],
    // "The weather is very good today; let's go to the sea."
    ['วันนี้อากาศดีมาก เราไปเที่ยวทะเลกัน', 'วันนี้|อากาศ|ดี|มาก|เรา|ไป|เที่ยว|ทะเล|กัน'],
    // "I like eating fried rice with a fried egg."
    ['ฉันชอบกินข้าวผัดกับไข่ดาว', 'ฉัน|ชอบ|กิน|ข้าวผัด|กับ|ไข่ดาว'],
    // "Obama appeared": โอบามา was โอ + บา + มา ("to come").
    ['โอบามาปรากฏตัว', 'โอบามา|ปรากฏตัว'],
    // "It may be today" and "he then tried": ก็ได้ is one word only at the end of its clause.
    ['เป็นวันนี้ก็ได้', 'เป็น|วันนี้|ก็ได้'],
    ['เขาก็ได้พยายาม', 'เขา|ก็|ได้|พยายาม'],
  ])('%s', (text, words) => {
    expect(split(text, 'th')).toBe(words);
  });
});

describe('Vietnamese: golden splits', () => {
  beforeAll(async () => {
    await loadVietnameseWords();
  });

  it.each([
    // Sentences from the UD Vietnamese treebank (VTB, CC BY-SA 4.0), where the longest match first took the wrong word of an overlap.
    // "mùa thu" (autumn) against "thu hoạch" (harvest): "the harvest season".
    ['Tới mùa thu hoạch tìm nhân công khó như hái sao trên trời vậy.', 'Tới|mùa|thu hoạch|tìm|nhân công|khó|như|hái|sao|trên|trời|vậy'],
    // "người dân" (people) against "dân tộc" (ethnic group): "of the ethnic minority people".
    ['Mua từ các làng bản của người dân tộc nên rất an toàn.', 'Mua|từ|các|làng|bản|của|người|dân tộc|nên|rất|an toàn'],
    // "không trung" (the sky) against "trung thực" (honest): "not even honest".
    ['Thậm chí không trung thực.', 'Thậm chí|không|trung thực'],
    // Words of three syllables where they fit.
    ['Em là học sinh trường trung học.', 'Em|là|học sinh|trường trung học'],
    ['Mẹ tôi mua cho tôi một chiếc xe đạp mới.', 'Mẹ|tôi|mua|cho|tôi|một|chiếc|xe đạp|mới'],
    ['Học sinh học bài ở nhà.', 'Học sinh|học|bài|ở|nhà'],
    ['Cô ấy làm việc ở bệnh viện.', 'Cô|ấy|làm việc|ở|bệnh viện'],
  ])('%s', (text, words) => {
    expect(split(text, 'vi')).toBe(words);
  });
});

describe('listed words the corpus never counted', () => {
  // ความ and รัก are common; ความรัก (love) is listed but never counted, as the Thai corpus writes ความ apart.
  const list = parseWordCounts('#total\t1000\nความ\t200\nรัก\t50\nความรัก\nแม่\t30\nซื้อ\t20\nแม่ซื้อ\t1\n');
  const key = keysOf(['ความ', 'รัก']);

  it('lose to their common pieces without listedJoins', () => {
    expect(bestSplit(2, 2, key, list)).toEqual([1, 1]);
  });

  it('join with listedJoins, or where its test says so', () => {
    expect(bestSplit(2, 2, key, { ...list, listedJoins: true })).toEqual([2]);
    expect(bestSplit(2, 2, key, { ...list, listedJoins: (parts) => parts[0] === 'ความ' })).toEqual([2]);
    expect(bestSplit(2, 2, key, { ...list, listedJoins: () => false })).toEqual([1, 1]);
  });

  it('leave a counted rare word to its count (แม่ซื้อ stays two words)', () => {
    expect(bestSplit(2, 2, keysOf(['แม่', 'ซื้อ']), { ...list, listedJoins: true })).toEqual([1, 1]);
  });
});
