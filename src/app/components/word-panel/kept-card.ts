/** A laptop's card that stays in the box it had, so that the button just pressed is still under the pointer. */
import { asSheet, END_DOT_ROOM_PX, GAP, KEEP_CARD_MS, OUTLINE_REACH, roomBetweenBars, visibleArea, type Box } from '../popup-place';
import type { OpenPanel } from './open-panel';
import { stopPanelScroll } from './panel-scroll';

/**
 * After a press of one of the card's controls moved it to another word (pressedControl): scroll that
 * word onto the line of the last one, and keep the card's box, if the word is then clear of it.
 */
export function keepCard(panel: OpenPanel): void {
  const { surface, memory, liveRect, liveScroller } = panel;
  if (!surface || memory.keptCard.current?.anchor === surface.anchor) return;
  memory.keptCard.current = null;
  const pressed = memory.pressedControl.current;
  if (!pressed || pressed.from === surface.anchor) return;
  memory.pressedControl.current = null;
  if (Date.now() - pressed.at > KEEP_CARD_MS || asSheet() || surface.vertical) return;
  const scroller = liveScroller();
  const word = liveRect();
  if (!scroller || !word) return;
  stopPanelScroll(memory);
  scroller.scrollBy({ top: word.top - pressed.word.top, behavior: 'auto' });
  const next = { anchor: surface.anchor, box: pressed.box, cramped: pressed.cramped };
  if (clearOfCard(panel, next.box)) memory.keptCard.current = next;
}

/**
 * Translate the sentence pressed on a laptop card: the card keeps its box, as after Next, so that it grows upwards
 * for the translation (the book scrolling the word up when the card is under it) and the button stays under the
 * pointer (press in place).
 */
export function holdCard({ surface, element, placement, memory }: OpenPanel): void {
  const el = element.current;
  if (!surface || !el || asSheet() || surface.vertical || !placement || placement.sheet) return;
  memory.keptCard.current = { anchor: surface.anchor, box: el.getBoundingClientRect(), cramped: placement.cramped ?? false, opened: true };
}

/** How far the book can scroll up with the word still in sight below the book's name. */
export function scrollRoom(word: Box, scroller: HTMLElement): number {
  const inSight = word.top - (roomBetweenBars(visibleArea()).top + GAP + END_DOT_ROOM_PX);
  return Math.min(inSight, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
}

/** Whether the word or the phrase is in the room between the bars, and clear of a card in this box. */
export function clearOfCard({ liveRect }: OpenPanel, box: DOMRect): boolean {
  const word = liveRect();
  const room = roomBetweenBars(visibleArea());
  if (!word || word.top < room.top || word.bottom > room.bottom) return false;
  return word.right + OUTLINE_REACH <= box.left || word.left - OUTLINE_REACH >= box.right || word.bottom + OUTLINE_REACH <= box.top || word.top - OUTLINE_REACH >= box.bottom;
}
