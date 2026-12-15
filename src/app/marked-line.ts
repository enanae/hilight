/**
 * The line a word the app marked shows in its panels (story KW11): "Known since 5 Dec. HiLight marked it when you
 * turned the page." A word the reader marked shows none; one from a backup, the date it had there: "Learning since 22 Nov." The
 * level counts like any other: there is no lesser kind of Known.
 */
import { levelName } from './components/LevelMark';
import { levels } from './state';
import { vocabulary } from '../vocab/vocabulary';
import { markedBy, type MarkedBy } from '../vocab/marked-by';

/** "5 Dec". */
function day(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * The line for a word the app marked. A word from a backup keeps the date it had there (R21 design A, graham-5): its
 * line gives that date, `own`, and no backup, which is told once, in Backups; with no date of its own it has no line.
 */
export function markedLineOf(marked: MarkedBy, name: string, own?: number): string | null {
  if (marked.how === 'copy') return own === undefined ? null : `${name} since ${day(own)}.`;
  if (marked.how === 'read-past') return `${name} since ${day(marked.at)}. HiLight marked it when you turned the page.`;
  return `${name} since ${day(marked.at)}, when you marked the rest of the chapter ${name}.`;
}

/** The line for a word in a language, or null when the reader marked it (or nobody did). */
export function markedLine(language: string, word: string): string | null {
  const key = vocabulary.levelWord(language, word);
  const marked = markedBy(vocabulary, language, key);
  return marked ? markedLineOf(marked, levelName(levels.value, marked.level), vocabulary.changedAt(language, key)) : null;
}
