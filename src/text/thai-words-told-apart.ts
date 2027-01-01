/**
 * Thai words that the counts of the word list (thai-words.ts) cut in the wrong place, put right by the word beside them.
 *
 * Every piece is a listed word, so the counts alone do not see it: มี|หน้าที่ "has the duty" came as มีหน้า|ที่, and
 * รับ|คำขอโทษ "accept the apology" as รับคำ|ขอโทษ, "agree, apologise". Found by reading a book of 47 stories and by
 * comparing 4,600 sentences split by hand (UD Thai), 28 Dec 2026: tests/thai-words-told-apart.test.ts.
 *
 * Pure.
 */

/** Neighbouring words as they come out, and as they are read; `|` stands between words. */
const READ_AS: ReadonlyMap<string, string> = new Map([
  ['มีหน้า|ที่', 'มี|หน้าที่'],
  ['ลงพื้น|ที่', 'ลง|พื้นที่'],
  ['รับคำ|ขอโทษ', 'รับ|คำขอโทษ'],
  ['ว่าที่|จริง', 'ว่า|ที่จริง'],
  ['ก็ตาม|ติด', 'ก็|ตามติด'],
  ['ตัวอย่าง|ดี', 'ตัว|อย่างดี'],
  ['มองออก|ไป', 'มอง|ออกไป'],
  ['ลูกคิด|ว่า', 'ลูก|คิด|ว่า'],
  ['แต่ละ|มุด', 'แต่|ละมุด'],
  ['มาก|วาด', 'มา|กวาด'],
  ['มาก|วน', 'มา|กวน'],
  ['ผ|ลอย', 'ผลอย'],
  ['ปก|ปักษ์', 'ปกปักษ์'],
  ['พุด|ซ้อน', 'พุดซ้อน'],
  ['ผู้|ต้องหา', 'ผู้ต้องหา'],
  ['ตัวผู้|ต้องหา', 'ตัว|ผู้ต้องหา'],
  // Said as one word, with a small word in it that keeps the list from joining it (thai-words.ts).
  ['หรือ|เปล่า', 'หรือเปล่า'],
  ['เช่น|กัน', 'เช่นกัน'],
  ['เมื่อ|วาน', 'เมื่อวาน'],
  ['รวม|ถึง', 'รวมถึง'],
  ['มัว|แต่', 'มัวแต่'],
  ['ด้วย|ซ้ำ', 'ด้วยซ้ำ'],
  ['ก่อน|อื่น', 'ก่อนอื่น'],
]);

/** Words that are one word only before some words: ข้างต้น "above" is ข้าง|ต้น "beside the plant" before a plant. */
const ONE_WORD_UNLESS: ReadonlyMap<string, { parts: readonly string[]; before: RegExp }> = new Map([
  ['ข้างต้น', { parts: ['ข้าง', 'ต้น'], before: /^(?:ถั่ว|ไม้|กล้วย|มะ|ข้าว|หญ้า)/u }],
  // "Seen with the eye", not "to agree".
  ['เห็นด้วย', { parts: ['เห็น', 'ด้วย'], before: /^ตา/u }],
  // "Must look for", except in "is accused of": ต้องหาว่า.
  ['ต้องหา', { parts: ['ต้อง', 'หา'], before: /^(?!ว่า|คดี)./u }],
]);

/** To give evidence (ให้การ), and what is said of it: "denied", "confessed", "to the police". Elsewhere it is ให้ "give" and การ-. */
const GIVE_EVIDENCE = 'ให้การ';
const OF_EVIDENCE = /^(?:ว่า|กับ|ต่อ|ใน|แก่|ปฏิเสธ|ยอมรับ|รับ|สารภาพ|เท็จ|เป็น|ไว้|แล้ว|ซัดทอด|วกวน|และ|หรือ)/u;

/** The words of a run of Thai with those cuts put right. `isListed` tells the words of the list. */
export function withThaiWordsToldApart(words: readonly string[], isListed: (word: string) => boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const next = words[i + 1];
    const read = next === undefined ? undefined : READ_AS.get(`${word}|${next}`);
    if (read) {
      out.push(...read.split('|'));
      i++;
    } else if (word === GIVE_EVIDENCE && next !== undefined && !OF_EVIDENCE.test(next)) {
      const noun = `การ${next}`;
      if (isListed(noun)) i++;
      out.push('ให้', ...(isListed(noun) ? [noun] : ['การ']));
    } else {
      const apart = ONE_WORD_UNLESS.get(word);
      out.push(...(apart && next !== undefined && apart.before.test(next) ? apart.parts : [word]));
    }
  }
  return out;
}
