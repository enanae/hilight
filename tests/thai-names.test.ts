// @vitest-environment node
// Thai sentences with foreign names, cut with the real word list the app loads (thai-names.ts).
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseWordCounts, wordCountsOf } from '../src/text/best-split';
import { withNamesCutAgain } from '../src/text/thai-names';

const LIST = parseWordCounts(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL('../public/words/th.txt.gz', import.meta.url)) as ArrayLike<number>))));

describe('Thai around a name the word list does not have', () => {
  // The pieces are those the browser gave on 24 Dec 2026.
  it.each([
    // "When the Danube is in": บอ took its last letter from the name and ยู่ is no word.
    [['เมื่อ', 'ดานู', 'บอ', 'ยู่', 'ใน'], ['เมื่อ', 'ดานูบ', 'อยู่', 'ใน']],
    // "of the BBC"
    [['ขอ', 'งบีบี', 'ซี', 'ว่า'], ['ของ', 'บีบีซี', 'ว่า']],
    // "with a fjord"
    [['เดีย', 'วกับฟ', 'ยอร์ด'], ['เดียว', 'กับ', 'ฟยอร์ด']],
    // "Quebec, at": two unlisted pieces close together are one stretch.
    [['ค', 'วิ', 'เบ', 'กอ', 'ย่าง'], ['ควิเบก', 'อย่าง']],
    // "seems (a misspelled) ice cream": ดู|เห|มือ|น is one listed word across the edge of what is cut again.
    [['ชิ้น', 'ดู', 'เห', 'มือ', 'น', 'ไอศ', 'ครีม'], ['ชิ้น', 'ดูเหมือน', 'ไอศ', 'ครีม']],
    // "not know, you know" and "is not only": "not" beside a listed word is no name.
    [['ไม่รู้', 'สิ'], ['ไม่', 'รู้', 'สิ']],
    [['ที่', 'ไม่ใช่', 'แค่'], ['ที่', 'ไม่', 'ใช่', 'แค่']],
  ])('cuts %j again', (pieces, words) => {
    expect(withNamesCutAgain(pieces, LIST)).toEqual(words);
  });

  it('has names from other languages that are made of its own words', () => {
    // โอบามา (Obama) was โอ + บา + มา "to come".
    for (const name of ['โอบามา', 'วิมเบิลดัน', 'ปรากฏตัว']) expect(LIST.counts.get(name)).toBeGreaterThan(0);
  });

  it('keeps a name in one piece', () => {
    expect(withNamesCutAgain(['โมรา', 'เวีย'], LIST)).toEqual(['โมราเวีย']);
  });

  it('leaves pieces that are all listed as they are', () => {
    const pieces = ['แม่', 'ซื้อ', 'ผัก'];
    expect(withNamesCutAgain(pieces, LIST)).toBe(pieces);
  });

  it('keeps every letter, also in a long text with no listed words', () => {
    const pieces = Array.from({ length: 2000 }, () => 'ฟฬิก์');
    expect(withNamesCutAgain(pieces, wordCountsOf(['แม่'])).join('')).toBe(pieces.join(''));
  });
});
