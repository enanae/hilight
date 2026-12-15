/**
 * The word pages open in the Vocabulary panel, the one shown last: a word linked from a family or
 * history opens over the word it was linked from, and Back goes to that word again, on the tab it was left on.
 */
import { useRef, useState } from 'preact/hooks';
import type { WordTab } from './WordSheet';

export function useWordPageStack() {
  // The entries opened, the one shown last: a relative's entry opened from a family goes back to the word it was opened from.
  const [entries, setEntries] = useState<readonly string[]>([]);
  const entry = entries.at(-1) ?? null;
  const setEntry = (word: string | null) => setEntries(word === null ? [] : [word]);
  /** The tab each word under the one shown was left on when a word linked from its family or history was tapped. */
  const leftOn = useRef<WordTab[]>([]);
  /** The word come back to, by the entries that show it, and the tab it was left on: it opens on that tab again. */
  const [cameBackOn, setCameBackOn] = useState<{ entries: readonly string[]; tab: WordTab } | null>(null);
  const entriesNow = useRef(entries);
  entriesNow.current = entries;
  /** The definition each linked word's page opened on (bajo "under", from debajo's history), by its place in `entries`. */
  const linkedDefinitions = useRef<(string | undefined)[]>([]);
  /**
   * A word linked from the shown word's family or history: its page goes over this one, on the definition the link was
   * drawn with, and Back comes here, on `tab`.
   */
  const openLinked = (word: string, tab: WordTab, definition?: string) => {
    const now = entriesNow.current;
    leftOn.current = [...leftOn.current.slice(0, now.length - 1), tab];
    linkedDefinitions.current = [...Array.from({ length: now.length }, (_, i) => linkedDefinitions.current[i]), definition];
    setEntries([...now, word]);
  };
  /** One step back, to the word this one was opened from, on the tab it was left on; from the first word, to the list. */
  const stepBack = () => {
    const next = entriesNow.current.slice(0, -1);
    const tab = next.length > 0 ? leftOn.current[next.length - 1] : undefined;
    leftOn.current = leftOn.current.slice(0, Math.max(0, next.length - 1));
    setCameBackOn(tab ? { entries: next, tab } : null);
    setEntries(next);
  };
  /** A word opened from another word's page outside the panel (the word panel's family or history): Back goes to that word, on `tab`. */
  const openOver = (cameFrom: { word: string; tab: WordTab }, word: string) => {
    leftOn.current = [cameFrom.tab];
    setEntries([cameFrom.word, word]);
  };
  /** The definition the shown page opens on, when it was opened from a link that named one. */
  const shownDefinition = entries.length > 1 ? linkedDefinitions.current[entries.length - 1] : undefined;
  /** The tab the shown page opens on, when the reader came back to it. */
  const startTab = cameBackOn?.entries === entries ? cameBackOn.tab : undefined;

  return { entries, entry, setEntry, setEntries, openLinked, openOver, stepBack, shownDefinition, startTab };
}
