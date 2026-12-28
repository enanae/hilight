/**
 * The lines under Vocabulary's search that say what the list shows when it does not show everything: words marked one
 * way, words with notes, one level, phrases that match too, words found in sentences, the order from the reader's place,
 * and the book still being read through. Each narrowing line has its Show all. Over a level's words in the open book it
 * shows that level's words from every book: a reader who pressed "Show all" beside "15 Learning words" expected those 15,
 * and got every word of the book instead (simulated readers, 25 Dec 2026).
 */
import type { JSX } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import { UNKNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { LevelMark } from '../LevelMark';
import { LevelTotal } from './LevelTotal';

interface Props {
  config: LevelConfig;
  lang: string;
  what: 'words' | 'phrases';
  /** How many rows the list shows. */
  shown: number;
  /** How many words are ignored, while the list shows those. */
  ignored: number | null;
  /** Who marked the words shown, said as in "Showing only words …", when the list shows only those. */
  markedSaid: string | null;
  notesOnly: boolean;
  /** The name of the reader's list shown (TP3), when the list shows only its words. */
  listName?: string | null;
  /** The one level shown, if any. */
  level: Level | null;
  /** The level's total in the language; asked only when it is shown. */
  levelCount: () => number;
  /** With a book open, the list's own count at the level: that book's words (LevelTotal). */
  inBook: number | null;
  /** With a book open, the list shows the level's words from every book. */
  everyBook: boolean;
  phrasesFound: number;
  search: string;
  /** Words saved that are in sentences with what is searched. */
  bySentence: number;
  frequentFromHere: boolean;
  /** The book being read through, said; empty when done. */
  reading: string;
  /** Choose every row shown at once (VT8's review), when that can be offered. */
  onMoveAll: (() => void) | null;
  onShowAllMarked(): void;
  onShowAllNotes(): void;
  onShowAllList?(): void;
  onEveryBook(every: boolean): void;
  onShowAllLevels(): void;
  onShowPhrases(): void;
}

/** "word", "words". */
const wordsOf = (n: number) => (n === 1 ? 'word' : 'words');

/** Beside a level's total: the rest of the level's words while the list holds only the open book's, else every level. */
function LevelButton({ count, inBook, everyBook, onEveryBook, onShowAllLevels }: Pick<Props, 'inBook' | 'everyBook' | 'onEveryBook' | 'onShowAllLevels'> & { count: number }): JSX.Element {
  const more = inBook !== null && count > inBook;
  const [label, onClick] = everyBook
    ? ['Only this book', () => onEveryBook(false)]
    : more
      ? [`Show all ${formatCount(count)}`, () => onEveryBook(true)]
      : ['Show all levels', onShowAllLevels];
  return (
    <button type="button" class="btn btn-secondary btn-small" onClick={onClick}>
      {label}
    </button>
  );
}

export function ListNotices(props: Props): JSX.Element {
  const { config, lang, ignored, what, shown, markedSaid, notesOnly, level, levelCount, phrasesFound, search, bySentence, frequentFromHere, reading } = props;
  const words = what === 'words';
  const levelName = (id: Level) => config.find((l) => l.id === id)?.name ?? '';
  if (ignored !== null) {
    return (
      <p class="vt-showing">
        <span>
          {formatCount(ignored)} <span class="ignored-look">ignored</span> {wordsOf(ignored)}
        </span>
        <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowAllLevels}>
          Show all
        </button>
      </p>
    );
  }
  return (
    <>
      {words && markedSaid !== null && (
        <p class="vt-showing">
          <span>
            Showing only words <b>{markedSaid}</b> · {formatCount(shown)} {wordsOf(shown)}
          </span>
          {/* Choose them all: every word shown, chosen at once, to give them another level or ignore them (VT8's review). */}
          {props.onMoveAll && (
            <button type="button" class="btn btn-secondary btn-small" onClick={props.onMoveAll}>
              Select them all
            </button>
          )}
          <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowAllMarked}>
            Show all
          </button>
        </p>
      )}
      {words && notesOnly && (
        <p class="vt-showing">
          <span>
            Showing only words <b>with notes</b> · {formatCount(shown)} {wordsOf(shown)}
          </span>
          <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowAllNotes}>
            Show all
          </button>
        </p>
      )}
      {words && props.listName && (
        <p class="vt-showing">
          <span>
            Showing only words on your list <b>{props.listName}</b> · {formatCount(shown)} {wordsOf(shown)}
          </span>
          <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowAllList}>
            Show all
          </button>
        </p>
      )}
      {level !== null && (
        <p class="vt-showing">
          {level === UNKNOWN && words ? (
            // The words never marked are the open book's only: no total for the language (GV2).
            <span>
              Showing only <LevelMark level={level}>{levelName(level)}</LevelMark> {what}
            </span>
          ) : (
            // The level's total in the language, over the list (R21 B, lucia-9).
            <LevelTotal config={config} lang={lang} level={level} count={levelCount()} what={what} inBook={props.inBook} everyBook={props.everyBook} />
          )}
          <LevelButton {...props} count={levelCount()} />
        </p>
      )}
      {words && phrasesFound > 0 && (
        <p class="vt-info vt-phrases-too">
          <span>
            {formatCount(phrasesFound)} of your {phrasesFound === 1 ? 'phrases matches' : 'phrases match'} too
          </span>
          <button type="button" class="btn btn-secondary btn-small" onClick={props.onShowPhrases}>
            Show phrases
          </button>
        </p>
      )}
      {words && search && bySentence > 0 && (
        <p class="vt-info">
          {formatCount(bySentence)} of your {bySentence === 1 ? 'words is' : 'words are'} in sentences with “{search.trim()}”
        </p>
      )}
      {words && !search && frequentFromHere && <p class="vt-info">Words you don’t know yet, from this chapter on, most frequent first</p>}
      {reading && <p class="vt-info vocab-scan-status">{reading}</p>}
    </>
  );
}
