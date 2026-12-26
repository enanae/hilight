/**
 * Vocabulary's days (R21 B): which words were marked all at once on a day, for its stack, and the line under a day
 * that says which chapters were read then.
 */
import { useMemo } from 'preact/hooks';
import { dayOf } from '../../../days';
import { bulkWordsByDay, dayReading } from '../../../diary/sittings';
import type { Book } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { markedBy } from '../../../vocab/marked-by';
import { vocabulary } from '../../../vocab/vocabulary';
import { dayChaptersText, type ChapterName } from '../../chapter-names';
import { bookIdOf, sittings } from '../../diary';

interface DayStacks {
  /** Whether the row's word was marked all at once on that day. */
  atOnce(group: WordGroup, day: string | null): boolean;
  /** The chapters read on that day in the open book, as a line; empty when none. */
  dayLine(day: string): string;
}

/**
 * `sittingsShown`: the diary as the list was last drawn, so that the stacks change with the list. `markedByApp`: whether
 * the app marked the word (a page turn, the rest of a chapter, a backup), not the reader.
 */
export function useDayStacks(lang: string, book: Book | null, chapterOf: ((section: number) => ChapterName | null) | null, sittingsShown: unknown, markedByApp: (word: string) => boolean): DayStacks {
  // Words marked all at once on a day: the app's marks still kept (page turns, the rest of a chapter, a backup) made that
  // day, and the diary's notes of Mark the rest known that day. A backup that kept the day a word was marked leaves it on
  // that day, marked as it was then.
  const bulkByDay = useMemo(() => bulkWordsByDay(sittings.value, lang), [lang, sittingsShown]);
  return {
    atOnce(group, day) {
      if (day === null) return false;
      const names = [group.key, ...group.words.map((w) => w.word)];
      const bulk = bulkByDay.get(day);
      return names.some((name) => {
        if (bulk?.has(name)) return true;
        const app = markedByApp(name) ? markedBy(vocabulary, lang, name) : null;
        return app !== null && dayOf(app.at) === day;
      });
    },
    dayLine(day) {
      if (!book || !chapterOf) return '';
      const read = dayReading(sittings.value, bookIdOf(book), day);
      return read ? dayChaptersText(chapterOf(read.from), chapterOf(read.to), chapterOf(read.last)) : '';
    },
  };
}
