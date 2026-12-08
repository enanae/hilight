/**
 * The line a word the app marked shows in its panels (story KW11): "Known since 5 Dec, marked when you turned the
 * page." A word the reader marked shows none. The level counts like any other: there is no lesser kind of Known.
 */
import { levelName } from './components/LevelMark';
import { levels } from './state';
import { vocabulary } from '../vocab/vocabulary';
import { markedBy, type MarkedBy } from '../vocab/marked-by';

/** "5 Dec". */
function day(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function markedLineOf(marked: MarkedBy, name: string): string {
  const how =
    marked.how === 'read-past'
      ? 'marked when you turned the page'
      : marked.how === 'rest-of-chapter'
        ? 'marked with the rest of the chapter'
        : marked.savedAt !== undefined
          ? `from the ${day(marked.savedAt)} backup`
          : 'from a backup';
  return `${name} since ${day(marked.at)}, ${how}.`;
}

/** The line for a word in a language, or null when the reader marked it (or nobody did). */
export function markedLine(language: string, word: string): string | null {
  const key = vocabulary.levelWord(language, word);
  const marked = markedBy(vocabulary, language, key);
  return marked ? markedLineOf(marked, levelName(levels.value, marked.level)) : null;
}
