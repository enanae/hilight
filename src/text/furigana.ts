/**
 * Furigana: the small kana a Japanese word's reading is written in above its kanji. They stand over the kanji alone:
 * a word written only in kana (きっぱり, ハリー) needs no help to be read, and the kana written after a kanji (the
 * okurigana of 変える, 言い聞かせた) read as they are printed, so the reading is not repeated over them (Ane, 17 Dec:
 * "why do we have hiragana hints over the hiragana").
 */

/** A kanji, or a mark that stands for one (々 repeats the one before it, ヶ in 三ヶ月 is a counter). */
const KANJI = /[\p{Script=Han}々〆ヶ〇]/u;
const KANJI_RUN = /([\p{Script=Han}々〆ヶ〇]+)/u;

/** True when the word holds a kanji, which is when a reading helps a reader at all. */
export function hasKanji(word: string): boolean {
  return KANJI.test(word);
}

/** A piece of a word: kana printed as they are, or kanji with the kana they are read as. */
export interface FuriganaPiece {
  text: string;
  /** Set only on kanji: how they are read here. */
  reading?: string;
}

/** Katakana as hiragana, so that a reading in either matches the kana printed in the word. */
function asHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/gu, (kana) => (kana === 'ヶ' ? kana : String.fromCharCode(kana.charCodeAt(0) - 0x60)));
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/**
 * The word cut into kanji, each with its share of the reading, and kana, with none: 言い聞かせた read いいきかせた
 * gives 言 (い), い, 聞 (き), かせた. A word with no kanji is one piece with no reading. When the kana printed in the word
 * cannot be found in the reading (a reading that does not fit the word), the kana at the word's two ends still stand
 * bare and the middle carries the rest of the reading.
 */
export function furigana(word: string, reading: string | undefined): FuriganaPiece[] {
  if (!reading || !hasKanji(word)) return [{ text: word }];
  const runs = word.split(KANJI_RUN).filter(Boolean);
  const pattern = new RegExp(`^${runs.map((run) => (hasKanji(run) ? '(.+?)' : `(${escaped(asHiragana(run))})`)).join('')}$`, 'u');
  const match = asHiragana(reading).match(pattern);
  if (match) return runs.map((run, i) => (hasKanji(run) ? { text: run, reading: match[i + 1]! } : { text: run }));
  return endsBare(word, reading);
}

/** The kana at the word's start and end that the reading starts and ends with, bare; the middle with the rest of the reading. */
function endsBare(word: string, reading: string): FuriganaPiece[] {
  const head = word.match(/^[^\p{Script=Han}々〆ヶ〇]*/u)![0];
  const tail = word.match(/[^\p{Script=Han}々〆ヶ〇]*$/u)![0];
  const read = asHiragana(reading);
  const start = read.startsWith(asHiragana(head)) ? head.length : 0;
  const end = read.endsWith(asHiragana(tail)) && read.length - tail.length >= start ? tail.length : 0;
  const middle = { text: word.slice(start, word.length - end), reading: reading.slice(start, reading.length - end) };
  if (!middle.reading) return [{ text: word }];
  return [{ text: word.slice(0, start) }, middle, { text: word.slice(word.length - end) }].filter((piece) => piece.text);
}
