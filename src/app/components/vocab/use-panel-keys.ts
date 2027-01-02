/** What each of the word list's keys does in Vocabulary (story W2), and the keyboard's focus that follows them. */
import { useLayoutEffect } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Level, WordLevel } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { shownLevels } from '../../level-order';
import type { ListAction } from './list-keys';
import { useListKeys } from './use-list-keys';

interface PanelKeys {
  open: boolean;
  /** The words chosen are being reviewed, in a sheet with keys of its own. */
  reviewing: boolean;
  panel: RefObject<HTMLElement | null>;
  listScroll: RefObject<HTMLElement | null>;
  /** The keys of the rows listed, in order, and the row the keys are on. */
  rows: readonly string[];
  focused: string | null;
  groups: readonly WordGroup[];
  /** The word whose page is open. */
  entryGroup: WordGroup | null;
  /** Whether a word's or a phrase's page is open. */
  pageOpen: boolean;
  search: string;
  clearSearch(): void;
  focusRow(key: string): void;
  openWord(key: string): void;
  /** One step back from the page that is open. */
  goBack(): void;
  close(): void;
  giveLevels(changes: WordLevel[]): Promise<void>;
  /** Gives the phrase whose page is shown a level; null while no phrase's is. */
  givePhraseLevel: ((level: Level) => void) | null;
}

export function usePanelKeys({ open, reviewing, panel, listScroll, rows, focused, groups, entryGroup, pageOpen, search, clearSearch, focusRow, openWord, goBack, close, giveLevels, givePhraseLevel }: PanelKeys): void {
  function giveLevelByKey(key: string | null, index: number): boolean {
    const level = shownLevels.value[index]?.id;
    if (key === null && level !== undefined && givePhraseLevel) {
      givePhraseLevel(level);
      return true;
    }
    const group = key === null ? entryGroup : groups.find((g) => g.key === key);
    if (level === undefined || !group) return false;
    const words = new Set([group.key, ...group.words.map((w) => w.word)]);
    void giveLevels([...words].map((word) => ({ word, level })));
    return true;
  }

  function act(action: ListAction): boolean {
    switch (action.kind) {
      case 'focus':
        focusRow(action.key);
        return true;
      case 'peek':
      case 'entry':
        openWord(action.key);
        return true;
      case 'back':
        goBack();
        return true;
      case 'close-peek':
      case 'close':
        close();
        return true;
      case 'search':
        panel.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus();
        return true;
      case 'level':
        return giveLevelByKey(action.key, action.index);
    }
  }

  // A phrase's page is an entry too: Escape goes back from it to the list (R19), as from a word's.
  useListKeys(open && !reviewing, { view: { rows, focused, peeked: null, entry: pageOpen }, search, clearSearch, act });

  // The row in focus takes the keyboard's focus and comes on screen; an entry opened from it gives focus to its Back.
  // Before the next picture: until the row has the focus, its frame is the keyboard's, also for a reader who tapped.
  useLayoutEffect(() => {
    if (!open || focused === null) return;
    if (pageOpen) return void panel.current?.querySelector<HTMLElement>('.frame-back')?.focus({ preventScroll: true });
    const row = [...(listScroll.current?.querySelectorAll<HTMLElement>('.vb-row') ?? [])].find((r) => r.dataset.key === focused);
    const button = row?.querySelector<HTMLElement>('.vb-row-btn');
    button?.focus({ preventScroll: true });
    button?.scrollIntoView?.({ block: 'nearest' });
  }, [open, focused, pageOpen]);
}
