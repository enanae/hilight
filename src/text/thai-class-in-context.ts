/**
 * The class of some Thai grammar words that are read two ways, from the words beside them (25 Dec 2026). In 1,900
 * sentences of news they are among the commonest words, and the translation seldom gives them a word of their own:
 * - ได้ before a verb marks a past action (ได้สร้าง "built", ไม่ได้ไป "did not go"); after a verb, at the end of its
 *   clause, it is "can" (พูดได้ "can speak").
 * - ให้ before a verb is "let, have someone do" (ให้เห็น, สั่งให้ไป), not "give".
 * - ตัว counts animals and clothes beside a number or "this" (หมาสองตัว, ตัวนี้); elsewhere it is "body, self".
 * - ขึ้น and ลง after a verb or a describing word are "up, more" and "down, less"; alone they are "go up", "go down".
 * - ถูก and แก่ before "very", "more" or the end of a clause are "cheap, right" and "old", not "is done to" and "to".
 * - ผม after a word for cutting, washing or colouring, or before a colour or a shape, is "hair", not "I".
 * - พัน before a wound, a cloth or "around" is "to wrap", not "thousand".
 * - ยัง after "go", "come" or "send" is "to, towards" (ไปยัง), not "still".
 * - กันเอง after a verb is "among themselves", not "friendly".
 * - ใช่ after "not" is "to be" (ไม่ใช่อาหาร "is not food"), not "yes".
 *
 * Pure.
 */

/** Punctuation, a space or nothing: the end of a clause. */
const CLAUSE_END = /^(?:$|[\s\p{P}\u0E46\u0E2F])/u;

/**
 * What follows the verb and its ได้ and is no verb itself: link words, prepositions, words for how, how much and when,
 * and the small words at the end of a sentence.
 */
const AFTER_CAN =
  /^(?:ว่า(?!จ้าง)|หรือ|และ|แต่|เพราะ|เพื่อ|เมื่อ|ถ้า|หาก|จน|โดย|ใน|จาก|ด้วย|อย่าง|กับ|ที่|ตาม|แล้ว|ไหม|มั้ย|เลย|ทั้ง|ทุก|ทัน|ดี|ง่าย|เร็ว|ยาก|มาก|น้อย|นาน|แค่|เพียง|เท่า|ก็|นะ|ครับ|ค่ะ|คะ|สิ|หลาย|บ้าง|อีก|เอง|เสมอ|ตลอด|เฉพาะ|ไม่|นั้น|นี้)/u;
/** Before ได้ these leave it open: จะได้ไป is "will get to go". */
const LEAVES_OPEN = /(?:จะ|อาจ|ควร|เพื่อ|อยาก)$/u;
/** What is got, not done: ได้เงิน "got money", ได้ 3 คะแนน "got 3 points", ได้ความรู้ "gained knowledge". */
const THING_GOT = /^(?:ความ|การ|เงิน|เสียง|ประโยชน์|คะแนน|แต้ม|รางวัล|เหรียญ|ผล|ชื่อ|งาน|\d)/u;

/** The verbs that most often follow ให้. */
const VERB_AFTER_LET =
  /^(?:เห็น|เป็น|มี|ทำ|ไป|มา|ได้|อยู่|เกิด|รู้|กลับ|กิน|ดู|ฟัง|ใช้|เข้า|ออก|ขึ้น|ลง|พ้น|หาย|ดี|เสร็จ|ครบ|ตาย|หยุด|เลือก|เลิก|เรียน|เขียน|อ่าน|พูด|นอน|นั่ง|ยืน|เดิน|วิ่ง|ช่วย|จบ|คิด|เข้าใจ|แน่ใจ|ชัด|มากขึ้น|ถูก)/u;
/** What stands before ให้ when someone is made, asked or allowed to do a thing: สั่งให้, ขอให้, อยากให้, เพื่อให้, ไม่ให้. */
const ASKED_TO = /(?:ทำ|สั่ง|ขอ|ขอร้อง|อยาก|ต้องการ|ช่วย|บอก|อนุญาต|ปล่อย|เพื่อ|เรียกร้อง|ไม่|ยอม|บังคับ|ห้าม|เตือน|แนะนำ|เชิญ|ชวน|จ้าง|ใช้|กำหนด|เสนอ|หวัง)$/u;
/** After ให้ these name who gets something: ให้กับเขา, ให้แก่ลูก. */
const TO_SOMEONE = /^(?:กับ|แก่)/u;

const NUMBER = '\\d|[๐-๙]|ครึ่ง|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน|เอ็ด|หลาย|กี่|แต่ละ|ทุก|บาง|อีก';
const AFTER_NUMBER = new RegExp(`(?:${NUMBER})\\s?$`, 'u');
/** After a counting word: this, that, which, each, first, only one. */
const POINTS = /^\s?(?:นี้|ใหม่|นั้น|โน้น|ไหน|ละ|แรก|เดียว|หนึ่ง|ใด)/u;

const canOrDid = (before: string, after: string): string | undefined => {
  if (CLAUSE_END.test(after) || AFTER_CAN.test(after)) return 'verb';
  return LEAVES_OPEN.test(before) || THING_GOT.test(after) ? undefined : 'particle';
};

const giveOrLet = (before: string, after: string): string | undefined => {
  if (TO_SOMEONE.test(after)) return 'preposition';
  return ASKED_TO.test(before) || VERB_AFTER_LET.test(after) ? 'auxiliary' : undefined;
};

const countOrBody = (before: string, after: string): string => (AFTER_NUMBER.test(before) || POINTS.test(after) ? 'classifier' : 'noun');

/** After ทรง "shape": หมวกทรงกว้าง "a wide hat". Before a verb it is a royal word. */
const HOW_SHAPED = /^(?:กว้าง|กลม|สูง|เตี้ย|ยาว|สั้น|เหลี่ยม|แคบ|ผม|เรียว|รี|ใหญ่|เล็ก)/u;

/** After these ขึ้น is "up, more" and ลง is "down, less": สูงขึ้น "higher", เพิ่มขึ้น "goes up", ลดลง "goes down". */
const BEFORE_UP_OR_DOWN =
  /(?:มาก|น้อย|สูง|ต่ำ|ดี|แย่|เพิ่ม|ลด|ใหญ่|เล็ก|ยิ่ง|เร็ว|ช้า|แรง|หนัก|เบา|เกิด|ยก|ลุก|สร้าง|จัด|ตั้ง|ก่อ|เขียน|ผลิต|พัฒนา|ทำ|นั่ง|ล้ม|ตก|วาง|หยุด|จบ|ปิด|สิ้นสุด|ขึ้น|อีก)$/u;

/** After a describing word: very, more, already, or the end: ถูกมาก "very cheap", แก่แล้ว "old now". */
const AFTER_DESCRIBING = /^(?:$|\s*\p{P}|มาก|กว่า|แล้ว|ไหม|จัง|เกิน|ที่สุด|ลง|นะ|ครับ|ค่ะ|คะ)/u;
/** Before หลัง these make it a part of the body: ปวดหลัง "a sore back". */
const BEFORE_BACK = /(?:ปวด|เจ็บ|แผ่น)$/u;

const BEFORE_HAIR = /(?:ตัด|สระ|หวี|ย้อม|เป่า|ถัก|มัด|รวบ|โกน|สี|ทรง|เส้น|กัดสี|ไว้|ปอย|ม้วน)$/u;
const AFTER_HAIR = /^(?:สี|ยาว|สั้น|หยิก|ตรง|ร่วง|หงอก|ดำ|ทอง|เปีย|เปียก|ยุ่ง|ม้า|เผ้า|ของ|เขาเริ่ม)/u;
const WRAPPED = /^(?:แผล|ผ้า|รอบ|คอ|ด้วยผ้า|ข้อ|ศีรษะ|หัว|เชือก|สาย|กัน)/u;
const GOING = /(?:ไป|มา|ส่ง|ถึง|กลับ|เดินทาง|ย้าย|หัน|มอง|นำ|ลง|ขึ้น|เข้า|กระจาย|ขยาย|โทร|ติดต่อ)$/u;
/** After ยัง these are what still is or is still done, not a place. */
const STILL_DOING = /^(?:ไม่|ได้|คง|มี|เป็น|ต้อง|อยู่|ไป|มา)/u;
const DONE_AMONG_THEMSELVES = /(?:โทษ|คุย|ทะเลาะ|เล่น|ตกลง|แบ่ง|ฆ่า|ช่วย|พูด|ทำ|จัดการ|สู้|แข่ง|ขัดแย้ง)$/u;

/** The class (as sense-fit.ts names classes) of a Thai `word` between `before` and `after`; undefined when they do not tell. */
export function thaiClassInContext(word: string, before: string, after: string): string | undefined {
  switch (word) {
    case 'ได้':
      return canOrDid(before, after);
    case 'ให้':
      return giveOrLet(before, after);
    case 'ตัว':
      return countOrBody(before, after);
    case 'ขึ้น':
    case 'ลง':
      return BEFORE_UP_OR_DOWN.test(before) ? 'adverb' : 'verb';
    case 'ถูก':
    case 'แก่':
      return AFTER_DESCRIBING.test(after) ? 'adjective' : undefined;
    case 'ผม':
      return BEFORE_HAIR.test(before) || AFTER_HAIR.test(after) ? 'noun' : undefined;
    case 'พัน':
      return !AFTER_NUMBER.test(before) && WRAPPED.test(after) ? 'verb' : undefined;
    case 'ยัง':
      return GOING.test(before) && !STILL_DOING.test(after) ? 'preposition' : undefined;
    case 'กันเอง':
      return DONE_AMONG_THEMSELVES.test(before) ? 'adverb' : undefined;
    case 'ใช่':
      return before.endsWith('ไม่') ? 'verb' : undefined;
    case 'หลัง':
      return BEFORE_BACK.test(before) ? 'noun' : undefined;
    case 'ทรง':
      return HOW_SHAPED.test(after) ? 'noun' : undefined;
    case 'ด้วย':
      // At the end of its clause it is "also": มาด้วย "is coming too".
      return CLAUSE_END.test(after) ? 'adverb' : undefined;
    default:
      return undefined;
  }
}
