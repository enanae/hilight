/** Whether the word list is left out for now, while a word's page opened from the word panel is drawn. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { afterFrame } from '../../../browser-turns';

/**
 * `listWaits`: from the press on Open in Vocabulary until the word's page has been drawn. On a computer the list stands
 * beside the page, and working out both before either showed left the screen still for a third of a second and more in
 * a long book (Ane, 25 Dec 2026). The list has no rows until then, which says nothing about what is in it.
 *
 * `pageOnly`: the list is not worked out, because it waits, or because the page covers it. Only where the page covers
 * the list: beside it, the list read "No words match the current filters" (Ane, 18 Dec).
 *
 * `coming`: such a page is about to open. `covering`: it is open, and covers the list where the two are not side by side.
 */
export function useListWaits({ sideBySide, coming, covering }: { sideBySide: boolean; coming: boolean; covering: boolean }): { listWaits: boolean; pageOnly: boolean } {
  const comingBeside = sideBySide && coming;
  const waits = useRef(false);
  const [, setDrawn] = useState(0);
  if (comingBeside) waits.current = true;
  useEffect(() => {
    if (!comingBeside) return;
    void afterFrame().then(() => {
      waits.current = false;
      setDrawn((n) => n + 1);
    });
  }, [comingBeside]);
  const listWaits = waits.current;
  return { listWaits, pageOnly: listWaits || (!sideBySide && (coming || covering)) };
}
