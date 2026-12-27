// @vitest-environment node
// With the real Thai word list in public/words/, read as the app reads it.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parseWordCounts } from '../src/text/best-split';
import { loadThaiWords, setThaiWords, thaiParts } from '../src/text/thai-words';
import { tokenize, wordsOf } from '../src/text/tokenizer';

const LIST = new Uint8Array(readFileSync(new URL('../public/words/th.txt.gz', import.meta.url)) as ArrayLike<number>);
const listed = () => parseWordCounts(strFromU8(gunzipSync(LIST)));

describe('Thai compounds joined by the word list', () => {
  beforeAll(() => setThaiWords(listed()));
  afterEach(() => setThaiWords(listed()));

  it('joins compounds the browser splits in two (woman, library)', () => {
    // "That woman goes to the library every day."
    const words = wordsOf('ผู้หญิงคนนั้นไปห้องสมุดทุกวัน', 'th');
    expect(words).toContain('ผู้หญิง');
    expect(words).toContain('ห้องสมุด');
    expect(words).not.toContain('หญิง');
    expect(words).not.toContain('สมุด');
  });

  it('keeps the text whole and leaves spaces and punctuation as gaps', () => {
    const text = 'ผู้หญิงอ่านหนังสือ ห้องสมุดเปิดแล้ว';
    const tokens = tokenize(text, 'th');
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.find((t) => t.text === ' ')?.isWord).toBe(false);
  });

  it('joins a silenced consonant to the word before it (word splitting check, 9 Dec)', () => {
    // เขตต์แดน, an old spelling of เขตแดน "border": the browser leaves ต์ on its own.
    const words = wordsOf('ได้เกินเขตต์แดนกรุงไทย', 'th');
    expect(words).not.toContain('ต์');
    expect(words).toContain('เขตต์แดน');
  });

  it('saves sara am typed in two parts as the one letter (ทํา is ทำ)', () => {
    expect(wordsOf('เขาทํางาน', 'th').join(' ')).toContain('ทำ');
    expect(wordsOf('น้ํา', 'th')).toEqual(['น้ำ']);
  });

  it('takes the repetition mark off the word it follows, and never makes it a word (starter book check, 14 Dec)', () => {
    // "friends" written เพื่อนๆ and เพื่อน ๆ: both are the word เพื่อน.
    const text = 'เพื่อนๆ ของเรา รอบ ๆ บ้าน';
    const tokens = tokenize(text, 'th');
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(wordsOf(text, 'th')).toEqual(['เพื่อน', 'ของ', 'เรา', 'รอบ', 'บ้าน']);
  });

  it('takes a number off the counting word stuck to it (13หัว, 1,000ชั่วโมง)', () => {
    const text = 'มี 13หัว นาน 1,000ชั่วโมง ปี 1941ใบ';
    const tokens = tokenize(text, 'th');
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(wordsOf(text, 'th')).toEqual(['มี', 'หัว', 'นาน', 'ชั่วโมง', 'ปี', 'ใบ']);
  });

  it('never joins across a space', () => {
    // ห้อง (room) and สมุด (notebook) as two words.
    expect(wordsOf('ห้อง สมุด', 'th')).toEqual(['ห้อง', 'สมุด']);
  });

  it('splits as the browser does without the list', () => {
    setThaiWords(null);
    expect(wordsOf('ผู้หญิง', 'th')).toEqual(['ผู้', 'หญิง']);
  });

  it('leaves other languages alone', () => {
    expect(wordsOf('the library', 'en')).toEqual(['the', 'library']);
  });
});

describe('loading the Thai word list', () => {
  it('fetches the gzipped list once and uses it', async () => {
    setThaiWords(null);
    const urls: string[] = [];
    const fetchFile = async (url: string) => {
      urls.push(url);
      return new Response(LIST);
    };
    expect(await Promise.all([loadThaiWords(fetchFile), loadThaiWords(fetchFile)])).toEqual([true, true]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/\/words\/th\.txt\.gz$/);
    expect(wordsOf('ห้องสมุด', 'th')).toEqual(['ห้องสมุด']);
  });

  it('tries again after a failed fetch', async () => {
    setThaiWords(null);
    expect(await loadThaiWords(async () => new Response('', { status: 404 }))).toBe(false);
    expect(await loadThaiWords(async () => new Response(LIST))).toBe(true);
  });
});

describe('the words a Thai word with no entry is made of (sprint 2, 15 Dec 2026)', () => {
  beforeAll(() => setThaiWords(listed()));
  afterEach(() => setThaiWords(listed()));

  it('splits a listed compound into the listed words inside it', () => {
    for (const word of ['ความแตกต่าง', 'ยุ้งฉาง', 'ห้วยหนอง', 'ก่อให้เกิด', 'เสียงดัง']) {
      const parts = thaiParts(word);
      // Recorded so a reviewer sees the splits; each must rebuild the word from two or more pieces.
      expect(parts?.join(''), word).toBe(word);
      expect(parts!.length, word).toBeGreaterThan(1);
    }
    expect(thaiParts('ความแตกต่าง')).toEqual(['ความ', 'แตกต่าง']);
  });

  it('gives nothing for a name the list does not have', () => {
    // ริชาร์ด (Richard) was explained by ริ "to initiate" (24 Dec 2026).
    expect(thaiParts('ริชาร์ด')).toBeUndefined();
  });

  it('gives nothing for one piece, for other scripts, or without the word list', () => {
    expect(thaiParts('ยุ้ย')).toBeUndefined();
    expect(thaiParts('hello')).toBeUndefined();
    setThaiWords(null);
    expect(thaiParts('ความแตกต่าง')).toBeUndefined();
  });
});
