/**
 * A part that gets higher or lower while it is read: what stands under it goes to its new place at the pace of a sheet, and
 * what the part has got comes out from behind it. The sentence on a Sort card jumped by up to 125 px when the definition
 * came over it (Ane, 29 Dec 2026).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { canAnimate } from '../motion';
import { cutAtFoot, lowered, OnItsWay } from './on-its-way';

/** `part`: the selector of the part inside `holder` that changes. Returns what to call when it may have (use-more-below.ts). */
export function useMakesRoom(holder: RefObject<HTMLElement | null>, part: string): () => void {
  /** The part's height when last seen, null before that. */
  const height = useRef<number | null>(null);
  const way = useRef(new OnItsWay());
  useLayoutEffect(() => () => way.current.stop(), []);
  return () => {
    const grown = holder.current?.querySelector<HTMLElement>(part);
    if (!grown) return;
    const was = height.current;
    height.current = grown.offsetHeight;
    if (was === null || height.current === was || !canAnimate(grown)) return;
    const under = [...holder.current!.children].filter((other) => grown.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    way.current.go(was - height.current, (going) => {
      const options = { duration: going.duration };
      return [
        grown.animate(going.frames((px) => cutAtFoot(-px)), options),
        ...under.map((other) => other.animate(going.frames(lowered), options)),
      ];
    });
  };
}
