import type { RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { MESSAGE_GAP, roomBetweenBars, type SheetPlacement } from '../popup-place';
import { visibleArea } from '../../visible-area';

/**
 * Whether the message line stands under the card rather than above it. A card under its word on a wider screen: the
 * message line above it would lie over the word's line (Ane, 7 Dec), so it stands under the card instead, where there
 * is room for it. Never for a sheet or a card pinned beside the text.
 */
export function useMessageBelow(
  element: RefObject<HTMLElement | null>,
  word: () => DOMRect | null,
  messageShown: boolean,
  placement: SheetPlacement | null,
  anchor: DOMRect | undefined,
): boolean {
  const [messageBelow, setMessageBelow] = useState(false);
  useLayoutEffect(() => {
    const el = element.current;
    const wordBox = word();
    const line = el?.querySelector<HTMLElement>(':scope > .panel-message-line');
    if (!messageShown || !el || !wordBox || !line || !placement || placement.sheet || placement.side) return setMessageBelow(false);
    const card = el.getBoundingClientRect();
    const room = roomBetweenBars(visibleArea());
    const under = card.top >= wordBox.bottom - 1;
    setMessageBelow(under && card.bottom + MESSAGE_GAP + line.getBoundingClientRect().height <= room.bottom);
  }, [messageShown, placement, anchor]);
  return messageBelow;
}
