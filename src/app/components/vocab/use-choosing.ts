/** Choosing several words (VT8): the rows ticked, then one level for them all, or Ignore, with one Undo. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Book, Level } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { say } from '../../announce';
import { giveLevel, ignoreRows } from '../../choose-words';
import { formatCount } from '../../format';
import { sayInPlace, showError } from '../../state';
import type { ListPosition } from './list-position';

/** The key of the message about the whole list (round A): an Undo after changing many words, at the top of the list. */
export const ALL_ROWS = '*all';

export type Choosing = ReturnType<typeof useChoosing>;

export function useChoosing({ open, book, lang, levelNameOf }: { open: boolean; book: Book | null; lang: string; levelNameOf(level: Level): string }, { listScroll }: ListPosition, setEntries: (entries: readonly string[]) => void) {
  // The rows ticked, or null when not choosing; and whether Review before saving is up.
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // Opened again, or on another book or language, nothing is being chosen.
  useEffect(() => {
    if (!open) return;
    setChosen(null);
    setReviewing(false);
  }, [open, book, lang]);

  /**
   * Start choosing words (VT8). Wherever the bars fold with the list, the title row and the choose bar then stay above the list, so
   * the row at the top of the screen is kept where it was (no jump under the finger).
   */
  const keepRow = useRef<{ key: string; top: number } | null>(null);
  function startChoosing(): void {
    const scroller = listScroll.current;
    const box = scroller?.getBoundingClientRect();
    const row = box ? [...scroller!.querySelectorAll<HTMLElement>('.vb-row')].find((r) => r.getBoundingClientRect().bottom > box.top + 80) : undefined;
    keepRow.current = row?.dataset.key ? { key: row.dataset.key, top: row.getBoundingClientRect().top } : null;
    setEntries([]);
    setChosen(new Set());
  }
  useLayoutEffect(() => {
    const kept = keepRow.current;
    const scroller = listScroll.current;
    keepRow.current = null;
    if (!kept || !scroller || chosen === null) return;
    const row = [...scroller.querySelectorAll<HTMLElement>('.vb-row')].find((r) => r.dataset.key === kept.key);
    if (row) scroller.scrollTop += row.getBoundingClientRect().top - kept.top;
  }, [chosen !== null]);
  function toggleChosen(key: string): void {
    setChosen((now) => {
      const next = new Set(now ?? []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  /** Save the review (VT8): one level for every chosen row, or ignore them all; an Undo stays at the top of the list. */
  async function finishChoosing(rows: readonly WordGroup[], level: Level | 'ignore'): Promise<void> {
    setReviewing(false);
    setChosen(null);
    const count = `${formatCount(rows.length)} ${rows.length === 1 ? 'word' : 'words'}`;
    try {
      const undo = level === 'ignore' ? await ignoreRows(lang, rows) : await giveLevel(lang, rows, level);
      const said = `${count} ${rows.length === 1 ? 'is' : 'are'} now ${level === 'ignore' ? 'ignored' : levelNameOf(level)}`;
      sayInPlace('vocab-row', ALL_ROWS, said, undo);
      say(said);
    } catch {
      showError('Could not save that change. Please try again.');
    }
  }

  return { chosen, setChosen, reviewing, setReviewing, startChoosing, toggleChosen, finishChoosing };
}
