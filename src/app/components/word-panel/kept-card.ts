/** A laptop's card that stays in the box it had, so that the button just pressed is still under the pointer. */
import { asSheet, END_DOT_ROOM_PX, GAP, KEEP_CARD_MS, OUTLINE_REACH, roomBetweenBars } from '../popup-place';
import { type Box, visibleArea } from '../../visible-area';
import { wordsOf, type OpenPanel } from './open-panel';
import { stopPanelScroll } from './panel-scroll';

/**
 * After a press of one of the card's controls moved it to another word (pressedControl): scroll that
 * word onto the line of the last one, and keep the card's box, if the word is then clear of it.
 */
export function keepCard(panel: OpenPanel): void {
  const { surface, memory, liveRect, liveScroller } = panel;
  if (!surface || memory.keptCard.current?.anchor === surface.anchor) return;
  const before = memory.keptCard.current;
  memory.keptCard.current = null;
  if (keepCardAtSamePlace(panel, before?.box)) return;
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
 * From a word to the whole phrase it is in, or back to the word (the W key, or a press on the phrase's card): the card
 * stays on the side of the line it is on, with its foot where it was, and the page stays too (Ane, 25 Dec 2026: "when i
 * press w it jumps from up top to the bottom"). `kept`: the box it was already kept in, so that going back and forth
 * brings back the same card. Returns whether it is kept.
 */
function keepCardAtSamePlace(panel: OpenPanel, kept?: DOMRect): boolean {
  const { surface, memory, liveRect } = panel;
  const drawn = memory.drawnCard.current;
  const text = liveRect();
  if (!surface || !drawn || !text || asSheet() || surface.vertical || !wordsOf(panel).some((word) => drawn.words.includes(word))) return false;
  const box = clearOf(kept ?? drawn.box, text);
  if (!box) return false;
  stopPanelScroll(memory);
  memory.pressedControl.current = null;
  memory.keptCard.current = { anchor: surface.anchor, box, cramped: drawn.cramped, opened: true, pageStays: true };
  return true;
}

/** The box moved off a phrase that reaches on to the line the box lies over, on the side it is on; null when too little of it is left there. */
function clearOf(box: DOMRect, text: DOMRect): DOMRect | null {
  const above = text.top - OUTLINE_REACH - GAP;
  const below = text.bottom + OUTLINE_REACH + GAP;
  const beside = text.right + OUTLINE_REACH <= box.left || text.left - OUTLINE_REACH >= box.right;
  if (beside || box.bottom <= above || box.top >= below) return box;
  const room = roomBetweenBars(visibleArea());
  const isAbove = box.top + box.bottom < text.top + text.bottom;
  const height = Math.min(box.height, isAbove ? above - room.top - GAP : room.bottom - GAP - below);
  if (height < LEAST_KEPT_SHARE * box.height) return null;
  return new DOMRect(box.left, isAbove ? above - height : below, box.width, height);
}

/** Less of its height than this left on its side, and the card is placed anew: its buttons would not fit. */
const LEAST_KEPT_SHARE = 0.8;

/** Notes the card as it is drawn, once it stands where this word's or phrase's placement put it. */
export function noteDrawnCard(panel: OpenPanel): void {
  const { surface, element, placement, memory } = panel;
  if (!surface) memory.drawnCard.current = null;
  if (!surface || !element.current || !placement || placement.sheet || placement.madeFor !== surface.anchor) return;
  memory.drawnCard.current = { words: wordsOf(panel), box: element.current.getBoundingClientRect(), cramped: placement.cramped ?? false };
}

/**
 * Translate the sentence pressed on a laptop card: the card keeps its box, as after Next, so that it grows upwards
 * for the translation (the book scrolling the word up when the card is under it) and the button stays under the
 * pointer (press in place). `hasNewFoot`: something was added or taken away below everything else, and the card gets
 * longer or shorter there instead (the bar while the panel is edited).
 */
export function holdCard({ surface, element, placement, memory }: OpenPanel, hasNewFoot = false): void {
  const el = element.current;
  if (!surface || !el || asSheet() || surface.vertical || !placement || placement.sheet) return;
  memory.keptCard.current = { anchor: surface.anchor, box: hasNewFoot ? boxOfContent(el) : el.getBoundingClientRect(), cramped: placement.cramped ?? false, opened: true };
}

/** From where the card's top is now, as tall as what it holds, and moved up by what there is no room for below. */
function boxOfContent(el: HTMLElement): DOMRect {
  const { minHeight, maxHeight } = el.style;
  el.style.minHeight = el.style.maxHeight = '';
  const { left, top, width, height } = el.getBoundingClientRect();
  Object.assign(el.style, { minHeight, maxHeight });
  const { bottom } = roomBetweenBars(visibleArea());
  return new DOMRect(left, Math.min(top, bottom - GAP - height), width, height);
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
