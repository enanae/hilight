import { useLayoutEffect, useRef } from 'preact/hooks';
import { lastInput } from '../../input-modality';
import { neededHeight } from '../popup-place';
import { scrollRoom } from './kept-card';
import type { OpenPanel, PanelSurface } from './open-panel';

/** The card as it stood when last seen, for one opening of the panel. */
interface SeenCard {
  anchor: DOMRect;
  /** The height its content needed. */
  needed: number;
  /** Its foot, from the top of its word: the same however the page is scrolled. */
  footFromWord: number;
  box: DOMRect;
}

/** Content that grew or shrank by less than this, in px, is the same content (rounding). */
const SAME_PX = 2;

/**
 * A laptop card opened with a pointer keeps its levels where they were drawn while what it holds arrives: the
 * definition, the line on a verb's form, a noun's article and plural (Ane's rule: a control never moves under the
 * pointer). A card under its word has no room to grow upwards, so the book scrolls by as much as the card grew: the
 * word, its sentence and the card move up together and the card's foot stays. Where the book cannot scroll, the card
 * grows into the room it kept above it (lateRoom in place-panel.ts), and in vertical text it stands beside its word.
 *
 * Every arrival counts, not only the definition's: the form tables are often in use only after the first word's
 * definition has shown, and a press on a level then landed on the row above (24 Dec 2026).
 *
 * Returns what to call when the card's content changed size with no render of the panel: its lines load on their own.
 */
export function useFootKept(panel: OpenPanel, placeLatest: () => void): () => void {
  const seen = useRef<SeenCard | null>(null);
  const keepFoot = () => {
    const now = seeCard(panel);
    const last = seen.current;
    seen.current = now;
    if (!now || last?.anchor !== now.anchor || Math.abs(now.needed - last.needed) < SAME_PX) return;
    if (moveBack(panel, last, now)) placeLatest();
  };
  const latest = useRef(keepFoot);
  latest.current = keepFoot;
  useLayoutEffect(keepFoot);
  return useRef(() => latest.current()).current;
}

/** The card under or beside its word as it stands; null for a sheet, or a card whose foot stays by itself. */
function seeCard({ element, body, surface, placement, fixing, memory, liveRect }: OpenPanel): SeenCard | null {
  const el = element.current;
  const inner = body.current;
  // Only once drawn where this word's placement put it. Until then the card stands where the last word's did, and
  // measured there the page scrolled by the distance between the two (24 Dec 2026).
  if (!surface || !el || !inner || !placement || placement.sheet || !('top' in placement) || placement.madeFor !== surface.anchor) return null;
  // Fix, and a tab the reader went to, have their own way of staying put.
  if (fixing || memory.heldHeight.current?.anchor === surface.anchor) return null;
  const word = liveRect();
  if (!word || lastInput() !== 'pointer') return null;
  const box = el.getBoundingClientRect();
  return { anchor: surface.anchor, needed: neededHeight(el, inner, placement.cramped ?? false), footFromWord: box.bottom - word.top, box };
}

/** Bring the card's foot back to where it was before its content changed; whether the card is to be placed again. */
function moveBack({ surface, placement, memory, liveRect, liveScroller }: OpenPanel, last: SeenCard, now: SeenCard): boolean {
  const word = liveRect();
  const scroller = liveScroller();
  if (!surface || !word || !scroller) return false;
  // Kept in its box already: placed again, it grows upwards for what came (keptPlace).
  if (isFor(surface, memory.keptCard.current)) return true;
  const beside = last.box.left >= word.right || last.box.right <= word.left;
  const hasRoomAbove = isFor(surface, memory.lateRoom.current) && memory.lateRoom.current!.px > 0;
  if (hasRoomAbove || (surface.vertical && beside)) {
    memory.keptCard.current = { anchor: now.anchor, box: last.box, cramped: placement?.cramped ?? false, opened: true };
    return true;
  }
  if (surface.vertical) return false;
  const grown = now.footFromWord - last.footFromWord;
  const shift = Math.floor(Math.max(-scroller.scrollTop, Math.min(grown, scrollRoom(word, scroller))));
  if (shift === 0 || Math.sign(shift) !== Math.sign(grown)) return false;
  scroller.scrollBy({ top: shift, behavior: 'auto' });
  return true;
}

const isFor = (surface: PanelSurface, kept: { anchor: DOMRect } | null): boolean => kept?.anchor === surface.anchor;
