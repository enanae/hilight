/**
 * Words given a new level while Vocabulary is open. They stay listed until the list is built again, so that a word
 * that leaves the level filter does not vanish under the reader's finger.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Book, WordLevel } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { showError } from '../../state';

export function usePinnedWords({ open, book, lang }: { open: boolean; book: Book | null; lang: string }) {
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  const pin = (words: readonly string[]) => setPinned((current) => new Set([...current, ...words]));
  const unpinAll = () => setPinned((current) => (current.size === 0 ? current : new Set()));

  // Another opening, book or language builds the list again, so nothing need stay listed.
  useEffect(unpinAll, [open, book, lang]);
  useEffect(() => {
    if (!open) return;
    return vocabulary.subscribe((change) => {
      if (change.language !== lang || change.all || change.entries.length === 0) return;
      pin(change.entries.map((entry) => entry.word));
    });
  }, [open, lang]);

  /** Give these words their new levels. A failure is told to the reader. */
  async function giveLevels(changes: WordLevel[]): Promise<void> {
    // Kept listed from the press on, before the change is saved and told (design rule 2): under a level filter the row
    // would otherwise leave for a moment.
    pin(changes.map((change) => change.word));
    try {
      await vocabulary.set(lang, changes);
    } catch (error) {
      console.error('[vocab] saving levels failed:', error);
      showError('Could not save that change. Please try again.');
    }
  }

  return { pinned, unpinAll, giveLevels };
}
