/**
 * Whether the flashcard has too little room in Sort's low sheet: with very large text the word filled it and the
 * sentence lay hidden behind the answers (first-impression interviews, 24 Dec 2026). The sheet is then a page, and a
 * card still too tall scrolls (sort.css).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

/** Once crowded, it stays so while the pass lasts, so that the answers do not move from card to card. */
export function useCrowded(box: RefObject<HTMLElement | null>, at: number): boolean {
  const [crowded, setCrowded] = useState(false);
  useLayoutEffect(() => {
    const scroller = box.current?.closest<HTMLElement>('.frame-low .frame-body');
    if (!scroller || crowded) return;
    // Watched, not measured once: the sentence and the tallest card come a moment after the first card.
    const watch = new ResizeObserver(() => {
      if (scroller.scrollHeight > scroller.clientHeight + 1) setCrowded(true);
    });
    watch.observe(scroller);
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, [box, at, crowded]);
  return crowded;
}
