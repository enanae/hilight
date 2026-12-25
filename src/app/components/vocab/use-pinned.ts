/** Words given a new level while the panel is open stay listed until the list is rebuilt, so one that leaves the filter does not vanish. */
import { useEffect, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';

export function usePinned(open: boolean, book: Book | null, language: string) {
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  const pin = (words: readonly string[]) => setPinned((current) => new Set([...current, ...words]));
  const unpin = () => setPinned((current) => (current.size === 0 ? current : new Set()));
  // Another opening, book or language builds the list again, so nothing need stay listed.
  useEffect(unpin, [open, book, language]);
  useEffect(() => {
    if (!open) return;
    return vocabulary.subscribe((change) => {
      if (change.language === language && !change.all && change.entries.length > 0) pin(change.entries.map(({ word }) => word));
    });
  }, [open, language]);
  return { pinned, pin, unpin };
}
