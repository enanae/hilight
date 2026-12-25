/** Whether the word list is left out for now, while a word's page opened from the word panel is drawn. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { afterFrame } from '../../../browser-turns';

/**
 * True from the press on Open in Vocabulary until the word's page has been drawn. On a computer the list stands beside
 * the page, and working out both before either showed left the screen still for a third of a second and more in a long
 * book (Ane, 25 Dec 2026). `coming`: such a page is about to open.
 */
export function useListWaits(coming: boolean): boolean {
  const waits = useRef(false);
  const [, setDrawn] = useState(0);
  if (coming) waits.current = true;
  useEffect(() => {
    if (!coming) return;
    void afterFrame().then(() => {
      waits.current = false;
      setDrawn((n) => n + 1);
    });
  }, [coming]);
  return waits.current;
}
