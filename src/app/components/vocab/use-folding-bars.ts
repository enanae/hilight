/**
 * Vocabulary's bottom bars on a phone held upright (search, ⋯, Words / Phrases) slide away while the reader scrolls
 * down the list and come back on any scroll up, at the list's top or near its end, as Safari's address bar does
 * (Ane, 9 Dec): with them at the bottom for the thumb, they no longer folded away with the top of the list.
 */
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

/** A scroll smaller than this, either way, is a finger resting on the list, not a direction. */
const DIRECTION_PX = 6;
/** Within this of the list's top or end the bars are always shown. */
const EDGE_PX = 40;

export function useFoldingBars(scroller: RefObject<HTMLElement | null>, on: boolean): boolean {
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const list = scroller.current;
    if (!on || !list) {
      setFolded(false);
      return;
    }
    let last = list.scrollTop;
    const onScroll = () => {
      const top = list.scrollTop;
      const step = top - last;
      const nearEdge = top < EDGE_PX || list.scrollHeight - list.clientHeight - top < EDGE_PX;
      if (nearEdge || step < -DIRECTION_PX) setFolded(false);
      else if (step > DIRECTION_PX) setFolded(true);
      if (Math.abs(step) > DIRECTION_PX || nearEdge) last = top;
    };
    list.addEventListener('scroll', onScroll, { passive: true });
    return () => list.removeEventListener('scroll', onScroll);
  }, [scroller, on]);
  return on && folded;
}
