// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseWordCounts } from '../src/text/best-split';
import { parseThaiGrammarWords, setThaiWords } from '../src/text/thai-words';
import { withThaiWordsToldApart } from '../src/text/thai-words-told-apart';
import { wordsOf } from '../src/text/tokenizer';

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));

/**
 * 28 Dec 2026, on 4,627 sentences split by hand (UD Thai TUD and PUD) and the Thai starter book, every change read:
 * 124 stretches of the sentences are cut anew. In each the words are those of the hand-split sentences, or the two halves
 * of a word they are not agreed on themselves (เช่นกัน and รวมถึง are one word in some of them and two in others).
 */
describe('Thai words cut in the wrong place, told by the word beside them', () => {
  beforeAll(() => setThaiWords(parseWordCounts(strFromU8(gunzipSync(new Uint8Array(file('public/words/th.txt.gz') as ArrayLike<number>)))), parseThaiGrammarWords(file('src/dictionary/grammar-senses/th.txt').toString('utf8'))));
  afterAll(() => setThaiWords(null));

  it.each([
    ['เรามีหน้าที่รักษา', ['มี', 'หน้าที่'], 'we have the duty to look after'],
    ['ผู้ที่ลงพื้นที่ช่วย', ['ลง', 'พื้นที่'], 'those who go to the area to help'],
    ['เราจะต้องหาทางออก', ['ต้อง', 'หา'], 'we must find a way out'],
    ['ซาร์ลามองออกไปนอกหน้าต่าง', ['มอง', 'ออกไป'], 'Sarla looks out of the window'],
    ['ลูกทำหรือเปล่า', ['หรือเปล่า'], 'did you do it or not'],
    ['ครูถามเมื่อวานนี้', ['เมื่อวาน'], 'the teacher asked yesterday'],
    ['อย่ามากวนใจนะ', ['มา', 'กวน'], 'do not come and bother me'],
  ])('%s', (sentence, expected) => {
    expect(wordsOf(sentence, 'th').join('|')).toContain(expected.join('|'));
  });

  it.each([
    [['ให้การ', 'ปฏิเสธ'], ['ให้การ', 'ปฏิเสธ'], 'denied it to the police'],
    [['ให้การ', 'พัฒนา'], ['ให้', 'การพัฒนา'], 'let the development'],
    [['ให้การ', 'แปรง'], ['ให้', 'การ', 'แปรง'], 'let brushing'],
    [['ต้องหา', 'ว่า'], ['ต้องหา', 'ว่า'], 'accused of'],
    [['ข้างต้น'], ['ข้างต้น'], 'mentioned above'],
    [['ข้างต้น', 'มะเขือเทศ'], ['ข้าง', 'ต้น', 'มะเขือเทศ'], 'beside the tomato plant'],
  ])('%j', (words, expected) => {
    expect(withThaiWordsToldApart(words, (word) => word === 'การพัฒนา')).toEqual(expected);
  });
});
