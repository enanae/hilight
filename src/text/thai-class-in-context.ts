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
 * - ที่ is "that, which" before what someone is or does (คนที่มา); before a place, or after a verb of being and going
 *   somewhere, it is "at" (นั่งอยู่ที่โต๊ะ).
 * - ถึง before what someone does or must do is "that is why" (ทำไมเธอถึงมา); at the start of a clause "even though"; elsewhere "to, until".
 * - พอ and ส่วน at the start of a clause are "as soon as" and "as for"; elsewhere "enough" and "part".
 * - อัน, คัน and ดอก beside a number or "this" count things, vehicles and flowers; อัน before a description is "which is".
 * - ต่อ at the end of what is done is "on, further" (พูดต่อ "went on speaking"); elsewhere "to, per".
 * - หมด at the end of its clause, after "all" or a state, is "completely" (เต็มไปหมด); elsewhere "to run out".
 * - เจ้า before an animal or a child is a friendly word; elsewhere "you".
 * - เสีย before "already", "even" or "at all" is a word for emphasis; elsewhere "to lose, to break down".
 * - โดน before a part of the body or the rain is "to touch, to hit"; elsewhere it marks what is done to someone.
 * - ข้าง beside a number or "this" is one side of a pair; elsewhere it may be "beside".
 * - สัก is "just, about" (สักครั้ง "just once"), but for a tattoo's picture or its maker.
 * - ออก after "not" at the end of its clause is "able to" (นึกไม่ออก "cannot think of it").
 * - นี่ by itself is "hey!", and ตายแล้ว by itself "oh no!".
 * - ใช่ after "not" is "to be" (ไม่ใช่อาหาร "is not food"), not "yes".
 *
 * Pure.
 */

import { surely } from './sure-class';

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
const ASKED_TO = /(?:ทำ|สั่ง|ขอ|ขอร้อง|อยาก|ต้องการ|ช่วย|บอก|อนุญาต|ปล่อย|เพื่อ|เรียกร้อง|ไม่|ยอม|บังคับ|ห้าม|เตือน|แนะนำ|เชิญ|ชวน|จ้าง|ใช้|กำหนด|เสนอ|หวัง|ส่งผล|ผลักดัน|หนุน|กระตุ้น|ส่งเสริม|สอน|แจ้ง|ฉุด|แต่งตั้ง|คัดเลือก|ตัดสินใจ|วิงวอน)$/u;
/** After ให้ these name who gets something: ให้กับเขา, ให้แก่ลูก. */
const TO_SOMEONE = /^(?:กับ|แก่)/u;

/** After ให้ these say how something should come out: เตรียมตัวให้พร้อม "get ready". */
const SO_AS_TO_BE = /^(?:พร้อม|ดี|สะอาด|เรียบร้อย|แน่น|ทั่ว|แห้ง|ทัน|เร็ว|ครบ|เสร็จ|สวย|ถูกวิธี|ถูกต้อง|มากที่สุด|ละเอียด|ชัด|มิดชิด|เหมาะสม|บริสุทธิ์|สุก|ตรงเวลา|พอดี|ถ่องแท้|กว้าง)/u;

/** At the end of its clause ให้ is "for you" after what is done (เตรียมไว้ให้ "got ready for you"), and "to give" after these. */
const STILL_GIVES = /(?:^|[\s\p{P}]|การ|ได้|จะ|ไม่|ผู้|ที่|ต้อง|และ|หรือ|ก็|คน|เคย|ควร|อยาก|พ่อ|แม่|ฉัน|เธอ|เขา|เรา|คุณ|ครู|เพื่อน|กำหนด)$/u;
const ENDS_FOR_YOU = /^(?:$|[\s\p{P}]|นะ|เท่านั้น|ครับ|ค่ะ|คะ|แล้ว|ด้วย|เอง|หน่อย)/u;
/** Someone who gets to hear, see or eat what is made for them: อ่านหนังสือให้ฉันฟัง "reads a book to me". */
const FOR_SOMEONE = /^(?:(?:ฉัน|ผม|เขา|เธอ|เรา|หนู|แม่|พ่อ|ลูก|พวกเขา|พวกเรา|คุณ|เด็ก|เพื่อน)ๆ?\s?)(?:ฟัง|ดู|กิน|อ่าน|เล่น)/u;
/** What is done for someone: before ให้ these make it "for, to". */
const DONE_FOR = /(?:ไว้|ประโยชน์|รายได้|ขาย|เสิร์ฟ|เซิร์ฟ|ที่ปรึกษา|ร้องเพลง|อาหาร|เล่านิทาน|หนังสือ|ผลเสีย|ก๊าซ|ยิ้มแย้ม|ซื้อ|เงิน)$/u;

const NUMBER = '\\d|[๐-๙]|ครึ่ง|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน|เอ็ด|หลาย|กี่|แต่ละ|ทุก|บาง|อีก';
const AFTER_NUMBER = new RegExp(`(?:${NUMBER})\\s?$`, 'u');
/** After a counting word: this, that, which, each, first, only one. */
const POINTS = /^\s?(?:นี้|ใหม่|นั้น|โน้น|ไหน|ละ|แรก|เดียว|หนึ่ง|ใด)/u;

const countsBeside = (before: string, after: string): boolean => AFTER_NUMBER.test(before) || POINTS.test(after);

const countOrBody = (before: string, after: string): string => (countsBeside(before, after) ? 'classifier' : 'noun');

const canOrDid = (before: string, after: string): string | undefined => {
  if (CLAUSE_END.test(after) || AFTER_CAN.test(after)) return 'verb';
  return LEAVES_OPEN.test(before) || THING_GOT.test(after) ? undefined : 'particle';
};

const giveOrLet = (before: string, after: string): string | undefined => {
  if (TO_SOMEONE.test(after)) return 'preposition';
  if (SO_AS_TO_BE.test(after)) return 'conjunction';
  if (ENDS_FOR_YOU.test(after)) return STILL_GIVES.test(before) ? undefined : surely('preposition');
  if (!ASKED_TO.test(before) && FOR_SOMEONE.test(after)) return surely('preposition');
  if (DONE_FOR.test(before) && !VERB_AFTER_LET.test(after)) return 'preposition';
  return ASKED_TO.test(before) || VERB_AFTER_LET.test(after) ? 'auxiliary' : undefined;
};

/** After ทรง "shape": หมวกทรงกว้าง "a wide hat". Before a verb it is a royal word. */
const HOW_SHAPED = /^(?:กว้าง|กลม|สูง|เตี้ย|ยาว|สั้น|เหลี่ยม|แคบ|ผม|เรียว|รี|ใหญ่|เล็ก)/u;

/** After these ขึ้น is "up, more" and ลง is "down, less": สูงขึ้น "higher", เพิ่มขึ้น "goes up", ลดลง "goes down". */
const BEFORE_UP_OR_DOWN =
  /(?:มาก|น้อย|สูง|ต่ำ|ดี|แย่|เพิ่ม|ลด|ใหญ่|เล็ก|ยิ่ง|เร็ว|ช้า|แรง|หนัก|เบา|เกิด|ยก|ลุก|สร้าง|จัด|ตั้ง|ก่อ|เขียน|ผลิต|พัฒนา|ทำ|นั่ง|ล้ม|ตก|วาง|หยุด|จบ|ปิด|สิ้นสุด|ขึ้น|อีก)$/u;

/** After a describing word: very, more, already, or the end: ถูกมาก "very cheap", แก่แล้ว "old now". */
const AFTER_DESCRIBING = /^(?:$|\s*\p{P}|มาก|กว่า|แล้ว|ไหม|จัง|เกิน|ที่สุด|ลง|นะ|ครับ|ค่ะ|คะ|ทั้ง|วิธี|ต้อง)/u;
/** Before หลัง these make it a part of the body: ปวดหลัง "a sore back". */
const BEFORE_BACK = /(?:ปวด|เจ็บ|แผ่น)$/u;

const BEFORE_HAIR = /(?:ตัด|สระ|หวี|ย้อม|เป่า|ถัก|มัด|รวบ|โกน|สี|ทรง|เส้น|กัดสี|ไว้|ปอย|ม้วน)$/u;
const AFTER_HAIR = /^(?:สี|ยาว|สั้น|หยิก|ตรง|ร่วง|หงอก|ดำ|ทอง|เปีย|เปียก|ยุ่ง|ม้า|เผ้า|ของ|เขาเริ่ม)/u;
const WRAPPED = /^(?:แผล|ผ้า|รอบ|คอ|ด้วยผ้า|ข้อ|ศีรษะ|หัว|เชือก|สาย|กัน)/u;
const GOING = /(?:ไป|มา|ส่ง|ถึง|กลับ|เดินทาง|ย้าย|หัน|มอง|นำ|ลง|ขึ้น|เข้า|กระจาย|ขยาย|โทร|ติดต่อ)$/u;
/** After ยัง these are what still is or is still done, not a place. */
const STILL_DOING = /^(?:ไม่|ได้|คง|มี|เป็น|ต้อง|อยู่|ไป|มา)/u;
const DONE_AMONG_THEMSELVES = /(?:โทษ|คุย|ทะเลาะ|เล่น|ตกลง|แบ่ง|ฆ่า|ช่วย|พูด|ทำ|จัดการ|สู้|แข่ง|ขัดแย้ง)$/u;

/** After these ที่ is "at": what is or goes, stops or looks somewhere. */
const BEFORE_AT =
  /(?:อยู่|ไป|มา|ไว้|นั่ง|แตะ|เริ่ม|เริ่มต้น|ดู|มอง|กลับ|หยุด|เกิดขึ้น|ยืน|นอน|เรียน|ทำงาน|ติด|พบ|พบกัน|เจอ|ยื่น|จบ|ปิด|พิง|จ้อง|ชี้|ตั้งแต่|พัก|ลงจอด|รอ|กด|เน้น|เลื่อน)\s?$/u;
/** Before these ที่ is "that, which" all the same: a verb, a describing word or who does it. */
const NO_PLACE =
  /^(?:มี|จะ|เรา|ไม่|ถูก|ดี|เป็น|จำเป็น|อยู่|ได้|คน|สำคัญ|ต้อง|สามารถ|ว่า|มา|กำลัง|ผ่าน|น่า|ผิด|เคย|ใช้|ทำ|อาจ|ยัง|ตน|ผู้|เห็น|ผม|ควร|ต่าง|แตก|เขา|ช่วย|เหลือ|สูง|เธอ|พวก|มัน|คุณ|ทั้ง|เล็ก|ใหญ่|สวย|เรียก|สุด|ชอบ|รัก|เกาะ|คอย)/u;
const PLACE =
  /^\s?(?:\d|จังหวัด|เบาะ|อู่|บริเวณ|บ้าน|เมือง|หาง|กรุง|ค่าย|โรง|ห้อง|ตู้|หน้า|ร้าน|ระดับ|สนาม|ลาน|ประตู|เขต|วัด|โต๊ะ|จัตุรัส|อำเภอ|สถานี|ศูนย์|มหาวิทยาลัย|ตลาด|ประเทศ|ท่า|สวน|ป้าย|มุม|พื้น|ปลาย|ด้าน|ขอบ|ริม|เชิง|คอ(?!ย)|จมูก|แท่ง|สำนักงาน|ถนน|หมู่บ้าน|ทะเล|ชายหาด)/u;
/** After ถึง these are what someone does because of it: ทำไมถึงคอยาว "why is its neck so long". */
const WHY = /(?:ทำไม|เรา|เธอ|เขา|ฉัน|ผม|คุณ|มัน)$/u;
const MUST = /^(?:ต้อง|จะต้อง|ได้มา|ไม่)/u;
const AT_START = /(?:^|[\s\p{P}])$/u;
/** Before อัน these still count: which one, this one. */
const DESCRIBED_BY = /^(?:สวยสด|ยอดเยี่ยม|งดงาม|สวย|ยิ่งใหญ่|เป็น|แสน|น่า|วกวน|ดี|มี|ยาวนาน|สำคัญ|ทรง)/u;
const GOES_ON = /(?:พูด|เล่น|เดินทาง|เดิน|กล่าว|ทำ|อ่าน|เล่า|ร้อง|ถาม|กิน|เรียน|อยู่|ไป|นอน)$/u;
const OF_A_STATE = /(?:ไป|กัน|ทั้ง|ผิด|เปียก|ถูก)$/u;
const FRIEND_NAMED =
  /^(?:ไก่|ลิง|แมว|หมา|สุนัข|กระรอก|กระต่าย|นก|หนู|ช้าง|เต่า|งู|หนอน|ผึ้ง|ผีเสื้อ|เด็ก|ตัว|วัว|ปลา|กบ|เสือ|สิงโต|หมู|ม้า|เป็ด|แมง|แมลง|อีกา|มด|หมี|ลูก|แท่ง|จระเข้|ยีราฟ|ตุ๊กตา|ค้างคาว|จิ้งจอก|แพะ|กวาง|ลา(?!\p{M}))/u;

/** After เสีย these make it a word for emphasis: เสียแล้ว, เสียอีก, เสียจน "so much that". */
const AFTER_EMPHASIS = /^(?:สิ้น|แล้ว|เลย|อีก|ก่อน|ด้วย|ยิ่ง|เหลือเกิน|จน|ที|นี่)/u;
/** Before เสีย these break down, go bad or are lost. */
const GOES_BAD = /(?:รถ|เครื่อง|คอมพิวเตอร์|ไฟ|บูด|เน่า|ขาด|ท้อง|สูญ|ของ|ผล|ด้าน|การ|นม|อาหาร|โทรศัพท์|ที่|จะ|ต้อง)$/u;
const TOUCHED = /^(?:หัว|ตัว|มือ|ขา|หน้า|แขน|เท้า|ใจ|ผิว|น้ำ|ฝน|แดด|ไหล่|จมูก)/u;
const TATTOO_AFTER = /^(?:แล้ว|ลาย|ยันต์|รูป|$|[\s\p{P}])/u;
const TATTOO_BEFORE = /(?:รอย|ช่าง|การ|ลาย)$/u;
const ONE_OF_A_PAIR = /^\s?(?:ซ้าย|ขวา)/u;
const PERCHED_ON = /^(?:บน|กิ่ง|อยู่|ติด)/u;
const NOT_BEFORE = /ไม่$/u;
const ENDS_OR_AT_ALL = /^(?:$|[\s\p{P}]|เลย|อีก)/u;
const SMELLS = /^(?:$|[\s\p{P}]|อะไร|มาก|จัง|หวน|กรุ่น|หวาน|อร่อย|ฟุ้ง)/u;

const atOrThat = (before: string, after: string): string =>
  PLACE.test(after) || (BEFORE_AT.test(before) && !NO_PLACE.test(after)) ? 'preposition' : 'pronoun';

/** The class (as sense-fit.ts names classes) of a Thai `word` between `before` and `after`; undefined when they do not tell. */
export function thaiClassInContext(word: string, before: string, after: string): string | undefined {
  switch (word) {
    case 'ได้':
      return canOrDid(before, after);
    case 'ที่':
      return atOrThat(before, after);
    case 'ถึง':
      if (WHY.test(before) || MUST.test(after)) return 'adverb';
      // "2 ถึง 4 นิ้ว": from two to four.
      if (AT_START.test(before) && !/\d\s*$/u.test(before)) return 'conjunction';
      return NOT_BEFORE.test(before) && CLAUSE_END.test(after) ? surely('verb') : undefined;
    case 'พอ':
      return AT_START.test(before) && !CLAUSE_END.test(after) ? surely('conjunction') : 'adverb';
    case 'ส่วน':
      // "ส่วนที่อันตรายที่สุด": the part that is the most dangerous.
      return AT_START.test(before) && !CLAUSE_END.test(after) && !/^(?:ที่|หนึ่ง)/u.test(after) ? surely('conjunction') : undefined;
    case 'อัน':
      if (countsBeside(before, after)) return 'classifier';
      return DESCRIBED_BY.test(after) ? 'pronoun' : undefined;
    case 'ดอก':
    case 'คัน':
    case 'ตน':
      return countsBeside(before, after) ? 'classifier' : undefined;
    case 'ต่อ':
      return GOES_ON.test(before) && !/^\s*\p{Lu}/u.test(after) ? 'adverb' : undefined;
    case 'หมด':
      return OF_A_STATE.test(before) ? 'adverb' : 'verb';
    case 'เจ้า':
      return FRIEND_NAMED.test(after) ? surely('noun') : 'pronoun';
    case 'เสีย':
      return AFTER_EMPHASIS.test(after) && !GOES_BAD.test(before) ? surely('adverb') : undefined;
    case 'โดน':
      return TOUCHED.test(after) ? surely('verb') : undefined;
    case 'ข้าง':
      return countsBeside(before, after) || ONE_OF_A_PAIR.test(after) ? surely('noun') : undefined;
    case 'สัก':
      return TATTOO_AFTER.test(after) || TATTOO_BEFORE.test(before) ? 'verb' : surely('adverb');
    case 'ออก':
      return NOT_BEFORE.test(before) && ENDS_OR_AT_ALL.test(after) ? surely('adverb') : undefined;
    case 'นี่':
      return AT_START.test(before) && CLAUSE_END.test(after) ? surely('interjection') : undefined;
    case 'ตาย':
      return AT_START.test(before) && /^(?:แล้ว)?\s*!/u.test(after) ? surely('interjection') : undefined;
    case 'เกาะ':
      return PERCHED_ON.test(after) ? surely('verb') : undefined;
    case 'หอม':
      return SMELLS.test(after) ? surely('adjective') : undefined;
    case 'ปุ๋ย':
      return before.endsWith('หลับ') ? surely('adverb') : undefined;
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
      return GOING.test(before) && !STILL_DOING.test(after) ? 'preposition' : 'adverb';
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
