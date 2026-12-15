/**
 * A Chinese reading written as the reader chose (Settings: pinyin, Zhuyin, or both), from pinyin. Shared by the Chinese
 * analyser and by every screen that shows a reading it did not make itself, such as the family files' pinyin (WF6),
 * so that a reader who reads Zhuyin sees Zhuyin everywhere.
 */
import { chineseReading } from './chinese-script';
import { pinyinWithToneMarks } from './analysers/pinyin';
import { numberedOf, zhuyinOf } from './analysers/zhuyin';

/** CC-CEDICT pinyin with tone numbers ("dian4 hua4") written as the reader chose: pinyin, Zhuyin, or both. */
export function readingText(numbered: string): string {
  const style = chineseReading();
  if (style === 'pinyin') return pinyinWithToneMarks(numbered);
  const zhuyin = zhuyinOf(numbered);
  return style === 'zhuyin' ? zhuyin : `${zhuyin} ${pinyinWithToneMarks(numbered)}`;
}

/** Tone-marked pinyin syllables ("diàn", "huà"), one per character, written as the reader chose. */
export function syllablesText(syllables: readonly string[]): string {
  if (chineseReading() === 'pinyin') return syllables.join('');
  return readingText(syllables.map(numberedOf).join(' '));
}
