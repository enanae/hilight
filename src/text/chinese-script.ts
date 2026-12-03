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
