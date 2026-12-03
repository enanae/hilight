/**
 * Which script Chinese words are saved and listed in: Traditional characters,
 * as written in Taiwan, or Simplified, as written on the mainland. A word is
 * one word in either script (電話 and 电话 share a level), saved under its
 * form in this script. The reader's choice lives in the app's state
 * (chineseVariant); this module holds the current value for the Chinese
 * analyser, which is loaded apart from the app and must not depend on it.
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
