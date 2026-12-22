/**
 * Which script Chinese words are saved and listed in: Traditional characters,
 * as written in Taiwan, or Simplified, as written on the mainland. A word is
 * one word in either script (電話 and 电话 share a level), saved under its
 * form in this script. The reader's choice lives in the app's state
 * (chineseVariant); this module holds the current value for the Chinese
 * analyser, which is loaded apart from the app and must not depend on it.
 * The same goes for how readings are written: pinyin, Zhuyin or both.
 */
export type ChineseScript = 'traditional' | 'simplified';

let current: ChineseScript = 'traditional';

/** The script Chinese words are saved in now. */
export function chineseScript(): ChineseScript {
  return current;
}

/** The script, for Chinese (for splitting-key.ts); how readings are written changes no word. */
export const chineseScriptKey = (language: string): string => (language.startsWith('zh') ? current : '');

/** Save Chinese words in this script from now on; the caller re-splits the text and moves saved words. */
export function setChineseScript(script: ChineseScript): void {
  current = script;
}

/** How a Chinese word's reading is written: pinyin (diànhuà), Zhuyin (ㄉㄧㄢˋ ㄏㄨㄚˋ), or Zhuyin with pinyin after it. */
export type ChineseReading = 'pinyin' | 'zhuyin' | 'both';

let reading: ChineseReading = 'pinyin';

export function chineseReading(): ChineseReading {
  return reading;
}

/** Write readings this way from now on; the caller re-splits the text. */
export function setChineseReading(style: ChineseReading): void {
  reading = style;
}

/**
 * Common characters written differently in the two scripts, each pair Traditional then Simplified. A text's script is
 * read off which of each pair it uses: shared characters such as 人 or 大 say nothing.
 */
const PAIRS = '這这們们個个來来說说時时會会為为過过對对國国學学開开間间還还麼么樣样讓让見见東东從从頭头經经點点現现種种電电話话沒没嗎吗聽听媽妈爺爷車车長长門门給给問问讀读書书';
const TRADITIONAL = new Set([...PAIRS].filter((_, i) => i % 2 === 0));
const SIMPLIFIED = new Set([...PAIRS].filter((_, i) => i % 2 === 1));
/** The most characters looked at: a page or two says which script a book is in. */
const LOOKED_AT = 20_000;

/** The script a Chinese text is printed in, or null when it says too little (fewer than five telling characters). */
export function writtenScript(text: string): ChineseScript | null {
  let traditional = 0;
  let simplified = 0;
  for (const character of text.slice(0, LOOKED_AT)) {
    if (TRADITIONAL.has(character)) traditional++;
    else if (SIMPLIFIED.has(character)) simplified++;
  }
  if (traditional + simplified < 5) return null;
  return traditional > simplified ? 'traditional' : 'simplified';
}

/**
 * The language tag text is shown under, so that the browser draws it in its script's typeface: Traditional characters
 * in the Traditional face, whose shapes Taiwan and Hong Kong readers know (骨, 角, 直 differ in their strokes), also
 * when the reader has not chosen Taiwan Mandarin. Other languages, and text that does not say, keep their tag.
 */
export function shownLanguageTag(language: string, text: string): string {
  if (language.toLowerCase() !== 'zh') return language;
  return writtenScript(text) === 'traditional' ? 'zh-Hant' : language;
}
