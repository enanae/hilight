import { describe, expect, it } from 'vitest';
import { thaiClassInContext } from '../src/text/thai-class-in-context';

describe('Thai grammar words read two ways', () => {
  it.each([
    ['เขา', 'ได้', 'สร้างบ้าน', 'particle', 'he built a house'],
    ['ฉันไม่', 'ได้', 'ไป', 'particle', 'I did not go'],
    ['พูดไทย', 'ได้', '', 'verb', 'can speak Thai'],
    ['ใช้', 'ได้', 'ในชีวิต', 'verb', 'can be used in life'],
    ['พูด', 'ได้', 'ว่า', 'verb', 'it can be said that'],
    ['เขา', 'ได้', 'เงิน', undefined, 'he got money'],
    ['จะ', 'ได้', 'เห็น', undefined, 'will get to see'],
    ['แสดง', 'ให้', 'เห็น', 'auxiliary', 'show: let see'],
    ['สั่ง', 'ให้', 'ลูกนอน', 'auxiliary', 'told the child to sleep'],
    ['แม่', 'ให้', 'เงินลูก', undefined, 'mother gives the child money'],
    ['ส่ง', 'ให้', 'กับเพื่อน', 'preposition', 'send to a friend'],
    ['หมาสอง', 'ตัว', '', 'classifier', 'two dogs'],
    ['เสื้อ', 'ตัว', 'นี้', 'classifier', 'this shirt'],
    ['ปรากฏ', 'ตัว', 'ที่', 'noun', 'showed oneself'],
    ['สูง', 'ขึ้น', '', 'adverb', 'higher'],
    ['เขา', 'ขึ้น', 'รถ', 'verb', 'he gets into the car'],
    ['เขามา', 'ด้วย', '', 'adverb', 'he is coming too'],
    ['หมวก', 'ทรง', 'กว้าง', 'noun', 'a wide hat'],
    ['เสื้อตัวนี้', 'ถูก', 'มาก', 'adjective', 'this shirt is very cheap'],
    ['เขา', 'ถูก', 'ตี', undefined, 'he was hit'],
    ['พ่อ', 'แก่', 'แล้ว', 'adjective', 'father is old now'],
    ['มอบให้', 'แก่', ' Holt', undefined, 'given to Holt'],
    ['ฉันปวด', 'หลัง', '', 'noun', 'my back hurts'],
    ['ไม่', 'ใช่', 'อาหาร', 'verb', 'it is not food'],
    ['ฉันไปตัด', 'ผม', '', 'noun', 'I go and have my hair cut'],
    ['', 'ผม', 'ไม่รู้', undefined, 'I do not know'],
    ['แม่', 'พัน', 'แผล', 'verb', 'mother dresses the wound'],
    ['หนึ่ง', 'พัน', 'คน', undefined, 'a thousand people'],
    ['เขามองไป', 'ยัง', 'บ้าน', 'preposition', 'he looks towards the house'],
    ['ที่ผ่านมา', 'ยัง', 'ไม่มี', undefined, 'until now there still is none'],
    ['พวกเขาทะเลาะ', 'กันเอง', '', 'adverb', 'they quarrel among themselves'],
    ['', 'บ้าน', '', undefined, 'house'],
  ])('%s[%s]%s is %s (%s... %s)', (before, word, after, wordClass, means) => {
    expect(thaiClassInContext(word, before, after), means).toBe(wordClass);
  });
});
