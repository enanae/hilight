/**
 * Where the word's popup goes and how tall it is: the sheet at the bottom of a phone, the card beside the word on a
 * wider screen (DefinitionPopup.tsx). The constants and the arithmetic of placing,
 * and the measures it takes of the drawn popup.
 */
import { pointsWithMouse } from '../input-modality';
import { definitionsFromFix, wordTab } from '../panel-state';
import { PHONE_LAYOUT_WIDTH, PHONE_MAX_WIDTH } from '../../screen-size';
import { widthAtMost } from '../window-width';
/** The space between the popup and the word, the bars and the screen's edges. */
export const GAP = 8;
/** The space between a card and the message line on its edge (message-line.css). */
export const MESSAGE_GAP = 4;
/** How far a finger may move between down and up and still be a tap that closes the panel, in px. */
export const TAP_SLOP = 10;
/** Up to a phone's width (screen-size.ts) the popup is a sheet at the bottom of the screen. */
const SHEET_UP_TO_WIDTH = PHONE_MAX_WIDTH;
/** The sheet's share of the visible height, and the least it keeps when it must stay clear of a word it cannot move. */
export const SHEET_SHARE = 0.5;
const SHEET_LEAST_SHARE = 0.3;
/** The sheet's large height, as a share of the visible height. */
const SHEET_LARGE_SHARE = 0.9;
/** A pull shorter than this, in px, goes back where it began when let go, even as a flick (motion round 2, 3B). */
export const SHORT_PULL_PX = 40;
/** A release faster than this, in px per ms, is a flick. */
const FLICK_SPEED = 0.5;
/** A press on the handle that moves less than this is a tap. */
export const DRAG_SLOP = 6;
/** The drag of a finger pulling the definition down from its top (touch events, which have no pointer id of their own). */
export const BODY_PULL = -1;
/** A sideways swipe on the handle longer than this, and mostly sideways, steps to the next or previous word. */
export const SWIPE_PX = 48;
/** The card beside the text: a phone's width, so that its rows fit as the phone's panel does. */
const CARD_WIDTH = PHONE_LAYOUT_WIDTH;
/** The card's share of the visible height. */
const CARD_SHARE = 0.6;
/**
 * The most a card may take of the visible height, so that Here shows whole (the meaning, and Translate the sentence with
 * the room its translation takes) above the card's tabs, levels and ‹ Close › rather than cut off behind them.
 */
const CARD_MOST_SHARE = 0.75;

/** How tall a card of content `height` may be: its usual share of the visible height, more where its content needs it. */
export function cardCap(area: Box, height: number): number {
  const visible = area.bottom - area.top;
  return Math.max(CARD_SHARE * visible, Math.min(height, CARD_MOST_SHARE * visible));
}
/** How far the pressed word's outline reaches beyond the word (2 px away, 2 px wide; book-words.css): the card's gap is measured from it. */
export const OUTLINE_REACH = 4;
/** How long after a press of the card's Previous, Next or a level the step it leads to keeps the card's place (a level waits for the word to be saved). */
export const KEEP_CARD_MS = 2000;
/** Narrower than this beside a column of vertical text, the card goes above or below the word instead. */
export const CARD_LEAST_WIDTH = 240;
/** The least room the popup's body keeps beside the parts that do not scroll, in lines of its text: three whole lines. */
const LEAST_BODY_LINES = 3;
/** A phone's sheet grows beyond its usual share for the parts that do not scroll and three lines of body, up to this share of the visible height. */
export const SHEET_GROW_SHARE = 0.7;
/** With the browser's text enlarged (the root font above 20 px), the controls alone take most of a phone's height: the sheet may grow to this share. */
const SHEET_GROW_SHARE_LARGE_TEXT = 0.9;

/** The share of the visible height the sheet may grow to (SHEET_GROW_SHARE, more with large text). */
export function growShare(): number {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return root > 20 ? SHEET_GROW_SHARE_LARGE_TEXT : SHEET_GROW_SHARE;
}
/**
 * The room a word's sheet keeps for its body at the default height, whatever the body holds: the three lines
 * of the placeholder, which a short definition fills. The header and the level row then stay where they are
 * while the definition loads and from word to word; a longer entry scrolls inside.
 */
export const SHEET_BODY = 184;

/** A box on screen, in the coordinates of getBoundingClientRect. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the popup goes: its top edge, or its bottom edge when it grows upwards. */
export type Placement = {
  left: number;
  width: number;
  /** Beyond this height the popup's body scrolls. */
  maxHeight: number;
} & ({ top: number } | { bottom: number });

/**
 * The sheet at the bottom of a phone's screen: full width, on
 * the bottom of `room` (the visible area less the bars), at most half the
 * visible height. `word`, when given, is a word that could not be scrolled
 * clear of it (the end of a chapter): the sheet is lowered to stay below it,
 * down to 30 % of the visible height. In vertical text (`vertical`) a column
 * cannot be scrolled up, so the sheet stops just below the word, however
 * short that leaves it: the page's foot margin keeps the low sheet clear of
 * every column (story VR1), and nothing covers the word (story VR2).
 */
export function placeSheet(room: Box, area: Box, word: Box | null = null, vertical = false): Placement {
  const visible = area.bottom - area.top;
  let maxHeight = Math.min(SHEET_SHARE * visible, room.bottom - room.top - GAP);
  if (word && word.top >= room.top && word.bottom + GAP > room.bottom - maxHeight) {
    const belowWord = room.bottom - word.bottom - GAP;
    maxHeight = vertical ? belowWord : Math.max(Math.min(SHEET_LEAST_SHARE * visible, maxHeight), belowWord);
  }
  return { left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, maxHeight) };
}

/**
 * How far to scroll the text so that a word (or a phrase) shows between the book's name and a sheet whose top is at
 * `sheetTop`, in px (positive moves the text up); 0 when it already does. The least that shows it (design rule 1):
 * its lower edge to just above the sheet, or its upper edge to just below the top of the room. Never up past the
 * book's name (bug check, 4 Dec): the sheet is drawn for a new word at first with the last one's height, and a word
 * scrolled clear of a taller sheet than its own went up behind the name.
 */
export function revealScroll(word: Box, room: Box, sheetTop: number): number {
  if (word.top < room.top) return word.top - room.top - GAP;
  if (word.bottom + GAP <= sheetTop) return 0;
  return Math.max(0, Math.min(word.bottom + GAP - sheetTop, word.top - room.top - GAP));
}

/** The sheet's large height: up to 90 % of the visible height, below the top bar, and never less than the default height `rest`. */
export function largeSheetHeight(room: Box, area: Box, rest: number): number {
  return Math.max(rest, Math.min(SHEET_LARGE_SHARE * (area.bottom - area.top), room.bottom - room.top - GAP));
}

/** The page a low word panel grows into never takes less than this share of the visible height (WP8). */
export const PAGE_LEAST_SHARE = 0.6;

/**
 * The height of the Fix step a phone's low word panel opens: up to just under the word's line, so
 * that the word stays in sight above it, and never less than PAGE_LEAST_SHARE of the visible height: a word lower than
 * that is scrolled up once, by the least, to stay in sight (revealScroll). Never more than the room between the bars.
 */
export function pageSheetHeight(room: Box, area: Box, word: Box | null): number {
  const whole = room.bottom - room.top - GAP;
  const least = Math.min(whole, PAGE_LEAST_SHARE * (area.bottom - area.top));
  if (!word) return least;
  return Math.max(least, Math.min(whole, room.bottom - word.bottom - GAP));
}

/**
 * The sheet's heights: a word's or a phrase's low sheet on a phone (story LP1: its line, the levels and the moves); the
 * default, as tall as its content (the note view); large, the Fix step a word's low sheet opens.
 */
export type SheetHeight = 'low' | 'default' | 'large';

/**
 * Where the sheet goes when the finger dragging it lifts. `from`: the height the drag started at; `shown`: how much of
 * the sheet is on screen at the release; `velocity`: in px per ms, downwards positive; `low` (a sheet that may be low,
 * story LP3), `rest` and `large`: its heights. The low sheet has no height above it: pulled up, it stays; pulled down
 * or flicked down, it closes. The Fix step goes back to low or stays. Shown less than two thirds of the lowest height,
 * the sheet closes. Otherwise the nearest height wins, with the middle between two heights as the border.
 */
export function sheetRelease(drag: { from: SheetHeight; shown: number; velocity: number; began?: number; low?: number; rest: number; large: number }): SheetHeight | 'closed' {
  const { from, shown, velocity, began, low, rest, large } = drag;
  const stops: [SheetHeight, number][] = low === undefined ? [['default', rest], ['large', large]] : from === 'low' ? [['low', low]] : [['low', low], ['large', large]];
  const at = Math.max(0, stops.findIndex(([name]) => name === from));
  // A short pull goes back where it began, flick or not: a slip of the thumb changes nothing (motion round 2, 3B).
  if (began !== undefined && Math.abs(shown - began) < SHORT_PULL_PX) return from;
  // The stop nearest to where the finger let go, the middle between two stops as the border.
  let nearest = 0;
  for (let i = 1; i < stops.length; i++) if (shown > (stops[i - 1]![1] + stops[i]![1]) / 2) nearest = i;
  // A flick moves one stop from where the sheet began, never two.
  if (velocity < -FLICK_SPEED) return stops[Math.min(stops.length - 1, Math.max(at + 1, nearest))]![0];
  if (shown < (2 / 3) * stops[0]![1]) return 'closed';
  if (velocity > FLICK_SPEED) {
    if (at === 0) return 'closed';
    return stops[Math.max(0, Math.min(at - 1, nearest))]![0];
  }
  return stops[nearest]![0];
}

/** Where a card keeps clear of its word's sentence: below its lines, above them, or above the word (over what was read). */
export type CardSide = 'below-sentence' | 'above-sentence' | 'above-word';

const outlineOf = (pressed: Box): Box => ({ left: pressed.left - OUTLINE_REACH, top: pressed.top - OUTLINE_REACH, right: pressed.right + OUTLINE_REACH, bottom: pressed.bottom + OUTLINE_REACH });
const linesOf = (word: Box, sentence: Box) => ({ top: Math.min(word.top, sentence.top - OUTLINE_REACH), bottom: Math.max(word.bottom, sentence.bottom + OUTLINE_REACH) });

/**
 * The side a card for a word in running text takes, chosen once per word (the card then stays put while its content
 * arrives): the first of below the sentence, above it, above the word that has room for `height`; else the roomiest
 * of them that has `least`; null when none has, and the card goes by the word alone.
 */
export function cardSide(pressed: Box, room: Box, area: Box, height: number, sentence: Box, least = height): CardSide | null {
  const word = outlineOf(pressed);
  const wanted = Math.min(height, cardCap(area, height));
  const lines = linesOf(word, sentence);
  const rooms: [CardSide, number][] = [
    ['below-sentence', room.bottom - GAP - (lines.bottom + GAP)],
    ['above-sentence', lines.top - GAP - (room.top + GAP)],
    ['above-word', word.top - GAP - (room.top + GAP)],
  ];
  const whole = rooms.find(([, r]) => r >= wanted);
  if (whole) return whole[0];
  // No side takes the card whole (a low window): the side with most room, where its controls and a little of the
  // body fit; its body scrolls rather than the card covering the words after the word.
  const [side, most] = rooms.reduce((a, b) => (b[1] > a[1] ? b : a));
  return most >= Math.min(least, wanted) ? side : null;
}

/**
 * The card on a wider screen, inside `room` (the visible area less the bars)
 * and never over the word, 8 px from the word's outline. The side follows
 * from the room around the word, not the content's height, so the card stays
 * put while its content arrives: below, if the room there takes the card at
 * its largest or is more than above; else above. Below, its top
 * edge stays under the word; above, its bottom edge stays over it, so that
 * growing (the Fix tab) takes it away from the word. Beside a column of
 * vertical text, on the right if it fits there (the text already read), else
 * on the left. At most 60 % of the visible height; the body scrolls.
 *
 * `least` is the height of the parts that do not scroll with a little of the
 * body (the word, its levels). Where neither above nor below the word has that
 * much room (a phone on its side), the card goes beside the word, as for
 * vertical text, and may take the room's whole height, so that the levels
 * show without scrolling the card.
 *
 * `sentence`, the box around the lines of the word's sentence: the card keeps
 * clear of the whole sentence where it fits below or above it, else of the
 * words after the word (above the word, over what was already read), and only
 * then goes below the word.
 */
export function placeCard(pressed: Box, room: Box, area: Box, height: number, vertical = false, least = 0, sentence: Box | null = null, side?: CardSide | null, rtl = false): Placement {
  const word = outlineOf(pressed);
  const cap = cardCap(area, height);
  const width = Math.max(0, Math.min(CARD_WIDTH, room.right - room.left - 2 * GAP));
  // Lined up with the word itself, not its outline, at the word's start: its left edge in left-to-right text, its right
  // edge in right-to-left text, so that the card reaches over the rest of the lines and leaves their starts clear (R23
  // youssef-2: lined up on the left, the card hid the start of six Arabic lines).
  const lined = Math.max(room.left + GAP, Math.min(rtl ? pressed.right - width : pressed.left, room.right - GAP - width));
  const roomBelow = room.bottom - GAP - (word.bottom + GAP);
  const roomAbove = word.top - GAP - (room.top + GAP);
  const chosen = vertical || !sentence ? null : side === undefined ? cardSide(pressed, room, area, height, sentence) : side;
  if (chosen && sentence) {
    const left = lined;
    const lines = linesOf(word, sentence);
    if (chosen === 'below-sentence') return { left, width, maxHeight: Math.max(0, Math.min(cap, room.bottom - GAP - (lines.bottom + GAP))), top: lines.bottom + GAP };
    if (chosen === 'above-sentence') return { left, width, maxHeight: Math.max(0, Math.min(cap, lines.top - GAP - (room.top + GAP))), bottom: lines.top - GAP };
    return { left, width, maxHeight: Math.max(0, Math.min(cap, roomAbove)), bottom: word.top - GAP };
  }
  const short = Math.max(roomBelow, roomAbove) < Math.min(least, cap);
  if (vertical || short) {
    const roomRight = room.right - GAP - (word.right + GAP);
    const roomLeft = word.left - GAP - (room.left + GAP);
    if (Math.max(roomRight, roomLeft) >= CARD_LEAST_WIDTH) {
      // In vertical text the card is never over the columns still to read, on the left (story VR11).
      // In right-to-left text the other way round: on the left, over the rest of the line, where it fits.
      const right = vertical ? roomRight >= CARD_LEAST_WIDTH || roomRight >= width || roomRight >= roomLeft : rtl ? roomLeft < width && roomRight > roomLeft : roomRight >= width || roomRight >= roomLeft;
      const sideWidth = Math.min(width, right ? roomRight : roomLeft);
      const tallest = room.bottom - room.top - 2 * GAP;
      const maxHeight = Math.max(0, vertical ? Math.min(cap, tallest) : tallest);
      const top = Math.max(room.top + GAP, Math.min(pressed.top, room.bottom - GAP - Math.min(height, maxHeight)));
      // No taller than the room below its top: content that grows later (another tab) scrolls in the body.
      return { left: right ? word.right + GAP : word.left - GAP - sideWidth, top, width: sideWidth, maxHeight: Math.min(maxHeight, room.bottom - GAP - top) };
    }
  }
  const left = lined;
  // The side from the usual share, not the content's: content arriving does not move the card to the other side.
  const below = roomBelow >= CARD_SHARE * (area.bottom - area.top) || roomBelow >= roomAbove;
  const maxHeight = Math.max(0, Math.min(cap, below ? roomBelow : roomAbove));
  return below ? { left, width, maxHeight, top: word.bottom + GAP } : { left, width, maxHeight, bottom: word.top - GAP };
}

/** The tabs a word's card grows for: Fix (its list and tools), and Forms (the tense that holds the form, 9 Dec). */
const GROWING_TABS: readonly string[] = ['fix', 'forms'];

/** Whether the card grows for what it shows: a growing tab, or the definitions Fix opened, which are one of its steps. */
const growsForTab = (): boolean => GROWING_TABS.includes(wordTab.value ?? '') || (wordTab.value === 'meanings' && definitionsFromFix.value);

/**
 * How much taller a word's card grows while its Fix or Forms tab is open, so that what the tab holds shows whole
 * rather than scroll in a card held at Here's height. Only upwards: its bottom, with the tabs, the levels and
 * ‹ Close ›, stays under the pointer. Only where growing up keeps it off the word: a card above its word, or one
 * beside it (`left` and `width` given, clear of the word's sides). Up to the room above it and 60 % of the visible
 * height (75 % for Forms).
 */
export function fixGrowth(top: number, held: number, needed: number, word: Box, room: Box, area: Box, left?: number, width?: number): number {
  if (!growsForTab()) return 0;
  const beside = left !== undefined && width !== undefined && (left >= word.right || left + width <= word.left);
  if (top + held > word.top && !beside) return 0;
  // Forms grows as far as a card ever does (CARD_MOST_SHARE), so that a six-person tense shows whole on a laptop.
  const cap = (wordTab.value === 'forms' ? CARD_MOST_SHARE : CARD_SHARE) * (area.bottom - area.top);
  return Math.max(0, Math.min(needed - held, top - (room.top + GAP), cap - held));
}

/**
 * How much further a word's card grows downwards for its Fix or Forms tab, once growing up (fixGrowth) has used the
 * room above it: a card near the top of the page has none, and its Fix list was cut to a strip with its own scroll bar
 * (design check, 17 Dec). Downwards only while the card stays clear of the word: beside it, or wholly under it. What the
 * tab holds showing whole comes before its bottom row staying put; the row moves down only by what did not fit above.
 * Up to the room below and the same share of the visible height as growing up.
 */
export function fixGrowthDown(top: number, held: number, needed: number, word: Box, room: Box, area: Box, left?: number, width?: number): number {
  if (!growsForTab()) return 0;
  const beside = left !== undefined && width !== undefined && (left >= word.right || left + width <= word.left);
  if (!beside && top < word.bottom) return 0;
  const cap = (wordTab.value === 'forms' ? CARD_MOST_SHARE : CARD_SHARE) * (area.bottom - area.top);
  return Math.max(0, Math.min(needed - held, room.bottom - GAP - (top + held), cap - held));
}

/** How much a word's card grows for its Fix or Forms tab: up first (fixGrowth), then down by what did not fit (fixGrowthDown). */
export function tabGrowth(top: number, held: number, needed: number, word: Box, room: Box, area: Box, left?: number, width?: number): { up: number; down: number } {
  const up = fixGrowth(top, held, needed, word, room, area, left, width);
  return { up, down: fixGrowthDown(top - up, held + up, needed, word, room, area, left, width) };
}

/**
 * How much taller a laptop card grows when Previous or Next moved it to a word whose body needs more room than the
 * box it keeps from the last word (fit check, 8 Dec: "No definition found… Look it up online / Add my own" half under
 * the fade). Only upwards: its bottom, with the tabs, the levels and ‹ Close ›, stays where it was, so that the button
 * just pressed is still under the pointer (press in place). Up to the room above it, clear of the word when the card
 * is under it, and 60 % of the visible height.
 */
export function keptCardGrowth(box: Box, needed: number, word: Box, room: Box, area: Box): number {
  const held = box.bottom - box.top;
  const under = box.top >= word.bottom;
  const ceiling = under ? word.bottom + OUTLINE_REACH + GAP : room.top + GAP;
  const cap = CARD_SHARE * (area.bottom - area.top);
  return Math.max(0, Math.min(needed - held, box.top - ceiling, cap - held));
}

/**
 * How much further a kept card grows downwards once growing up (keptCardGrowth) has used the room above it: a card
 * near the top of the page has little, and the lists it opened were cut, with their row of buttons under the levels
 * (Ane, 17 Dec). As for Fix (fixGrowthDown): what the card holds showing whole comes before its bottom row staying
 * put; the row moves down only by what did not fit above. Only while it stays clear of the word, up to the room below
 * and 60 % of the visible height.
 */
export function keptCardGrowthDown(box: Box, up: number, needed: number, word: Box, room: Box, area: Box): number {
  // Downwards only while the card stays clear of the word: beside it, or wholly under it.
  const beside = box.left >= word.right || box.right <= word.left;
  if (!beside && box.top < word.bottom) return 0;
  const held = box.bottom - box.top + up;
  const cap = CARD_SHARE * (area.bottom - area.top);
  return Math.max(0, Math.min(needed - held, room.bottom - GAP - box.bottom, cap - held));
}

/**
 * Where a kept card stands and how tall it is: grown upwards for what it holds (keptCardGrowth), then, for a step the
 * reader `opened` in it (Translate the sentence, Add to your lists), downwards by what did not fit above
 * (keptCardGrowthDown); kept after Next or Previous, its bottom never moves (press in place). As tall as what it holds.
 */
export function keptCardFit(box: Box, needed: number, word: Box, room: Box, area: Box, opened = false): { top: number; maxHeight: number; minHeight: number } {
  const up = keptCardGrowth(box, needed, word, room, area);
  const down = opened ? keptCardGrowthDown(box, up, needed, word, room, area) : 0;
  return fitted(box.bottom + down, box.bottom - box.top + up + down, needed);
}

/**
 * The part of the page on screen: smaller than the window while a phone's keyboard is open, or zoomed in, and clear
 * of a notch or rounded corner at the sides (a phone on its side).
 */
export function visibleArea(): Box {
  return clearOfSides(visibleAreaOf(window.visualViewport, window.innerWidth, window.innerHeight), safeSides());
}

/** The area less what the screen's sides take. */
export function clearOfSides(area: Box, sides: { left: number; right: number }): Box {
  return { ...area, left: area.left + sides.left, right: area.right - sides.right };
}

let sides: { left: number; right: number } | null = null;

/**
 * What a notch or rounded corner takes at each side, as the body keeps clear of it (base.css, the safe-area insets).
 * Read once per window size: it changes only as the phone turns, and is not read again during a drag.
 */
function safeSides(): { left: number; right: number } {
  if (sides) return sides;
  const style = getComputedStyle(document.body);
  sides = { left: parseFloat(style.paddingLeft) || 0, right: parseFloat(style.paddingRight) || 0 };
  window.addEventListener('resize', () => (sides = null), { once: true });
  return sides;
}

/**
 * The visible area from the visual viewport. While iOS pulls the whole page down past its top (a drag on the sheet's
 * body that the sheet does not scroll), the offset goes below 0 and comes back when the finger lifts; the sheet must
 * not follow it, or it lifts off the bottom of the screen while the book's name drops (Ane, 4 Dec). An offset above 0
 * is real (a keyboard, a zoom; iOS may scroll the page itself then) and is followed as it is.
 */
export function visibleAreaOf(view: Pick<VisualViewport, 'offsetLeft' | 'offsetTop' | 'width' | 'height'> | null | undefined, innerWidth: number, innerHeight: number): Box {
  if (!view) return { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const left = Math.max(0, view.offsetLeft);
  const top = Math.max(0, view.offsetTop);
  return { left, top, right: left + view.width, bottom: top + view.height };
}

/**
 * At most this tall (a phone on its side), a word's card may cover the running head and the footline: between them it
 * kept too little room for the definition, which shrank to nothing beside the tabs and levels (R17, Leo).
 */
const SHORT_SCREEN_PX = 500;

/** A pinned card's share of the screen's width at most (a phone on its side): the text keeps the rest. */
const PINNED_SHARE = 0.42;

/**
 * A phone on its side (R18): a card, not a sheet, on a screen without a mouse at most SHORT_SCREEN_PX tall, for horizontal text.
 * Its card is pinned to one side (see cardBeside) rather than placed by the word.
 */
export function pinsCard(vertical: boolean): boolean {
  // The layout's height, not the visible area's: a tablet's keyboard makes the visible area short, not the screen.
  return !asSheet() && !vertical && !pointsWithMouse() && window.innerHeight <= SHORT_SCREEN_PX;
}

/** The pinned card's box: the whole height of the room, on the reading hand's side, where the thumb reaches it. */
export function pinnedCard(room: Box, area: Box, hand: 'left' | 'right'): { left: number; top: number; width: number; height: number } {
  const width = Math.round(Math.min(CARD_WIDTH, PINNED_SHARE * (area.right - area.left)));
  const left = hand === 'right' ? area.right - GAP - width : area.left + GAP;
  return { left, top: room.top + GAP, width, height: Math.max(0, room.bottom - room.top - 2 * GAP) };
}

/**
 * The visible area less the book's name above the page and the footline below it. A phone's sheet lies over the
 * footline (the locked mockups), so only the name counts for it; a card keeps clear of both,
 * except on a short screen.
 */
export function roomBetweenBars(area: Box, footline = !asSheet()): Box {
  if (footline && !asSheet() && area.bottom - area.top <= SHORT_SCREEN_PX) return { ...area };
  let { top, bottom } = area;
  const middle = (area.top + area.bottom) / 2;
  for (const bar of document.querySelectorAll(footline ? '.running-head-title, #footline .footline-row' : '.running-head-title')) {
    const r = bar.getBoundingClientRect();
    // A bar not shown takes no room.
    if (r.height <= 0 || r.width <= 0) continue;
    if (r.bottom <= middle) top = Math.max(top, r.bottom);
    else if (r.top >= middle) bottom = Math.min(bottom, r.top);
  }
  return { left: area.left, right: area.right, top, bottom };
}

/**
 * How much taller the low panel's line would be with a definition of the most lines it shows (word-panel-low.css clamps
 * it at three): the low panel is as tall as its definition (focus group, 9 Dec), and the foot margin of a vertical page
 * keeps room for the tallest, so that a word with a long definition covers no text and moves none (VR1). Null when the
 * line shows no definition (Show definition), which gives no line height to measure.
 */
export function lowDefinitionGrowth(el: HTMLElement): number | null {
  const row = el.querySelector<HTMLElement>('.word-panel-low-row');
  const gloss = row?.querySelector<HTMLElement>(':scope > .word-panel-low-gloss');
  if (!row || !gloss) return null;
  const most = parseInt(getComputedStyle(gloss).getPropertyValue('-webkit-line-clamp'), 10) || 3;
  const range = document.createRange();
  range.selectNodeContents(gloss);
  const lines = Math.max(1, new Set([...range.getClientRects()].filter((r) => r.height > 0).map((r) => Math.round(r.top))).size);
  if (lines >= most) return 0;
  const glossBox = gloss.getBoundingClientRect();
  const rowHeight = row.getBoundingClientRect().height;
  // The definition grows down from where it starts; the row is a button's height at least. One beside the word goes to
  // a line of its own under it once it needs more than one line (PR 740): its longest starts under the word's line.
  const parts = [...row.children].map((child) => child.getBoundingClientRect()).filter((r) => r.height > 0);
  const top = Math.min(...parts.map((r) => r.top));
  const before = parts.filter((r) => (r.right <= glossBox.left + 0.5 || r.left >= glossBox.right - 0.5) && r.bottom > glossBox.top + 0.5 && r.top < glossBox.bottom - 0.5);
  const rowGap = parseFloat(getComputedStyle(row).rowGap) || 0;
  const start = before.length > 0 ? Math.max(...before.map((r) => r.bottom)) + rowGap : glossBox.top;
  const bottom = Math.max(...parts.map((r) => r.bottom), start + (most * glossBox.height) / lines);
  const full = Math.max(rowHeight, bottom - top);
  return Math.max(0, full - rowHeight);
}

/** The parts of the low panel that any word can have: its line, the line for its ending, and the row of buttons. */
const USUAL_PARTS = '.word-panel-low-line, .word-panel-low-parts, .word-panel-low-actions-wrap:not(:has(> :not(.word-panel-low-actions)))';

/** Whether the low panel `el` holds one word's usual parts and nothing more: no phrase around it, translation or list. */
export function hasOnlyUsualParts(el: HTMLElement): boolean {
  const low = el.querySelector('.word-panel-low:not(.word-panel-low-phrase)');
  return low !== null && [...low.children].every((part) => part.matches(USUAL_PARTS));
}

/** What the low panel's line heights follow: its width and its text size. */
export function lowPanelShape(el: HTMLElement): string {
  const row = el.querySelector('.word-panel-low-row') ?? el;
  return `${el.clientWidth}px ${getComputedStyle(row).fontSize}`;
}

/** The height of the state line(s) among the controls, which come and go from word to word (a word's sheet keeps its height whether they are there or not). */
export function stateHeight(el: HTMLElement): number {
  const controls = el.querySelector<HTMLElement>(':scope > .hl-popup-controls');
  if (!controls?.querySelector(':scope > .hl-popup-state')) return 0;
  const box = controls.getBoundingClientRect();
  // What the controls take below the state line: the first part after it, with its own margin (the line's margin collapses into it).
  const rest = [...controls.children].find((child) => !child.classList.contains('hl-popup-state'));
  if (!rest) return box.height;
  const without = box.bottom - rest.getBoundingClientRect().top + (parseFloat(getComputedStyle(rest).marginTop) || 0);
  return Math.max(0, box.height - without);
}

/**
 * A card kept in place (after Next, Translate the sentence or Add to your lists, or held from tab to tab): its bottom,
 * with the levels and ‹ Close ›, stays at `bottom`, and it is as tall as what it holds, up to `most`. A step that
 * closes (the lists, a Fix tool, the translation) gives its room back from the top, so no empty band is left between
 * the buttons and the levels (Ane, 17 Dec), and the row of buttons, just above the levels, stays under the pointer.
 */
export function fitted(bottom: number, most: number, needed: number): { top: number; maxHeight: number; minHeight: number } {
  const height = Math.max(0, Math.min(most, needed));
  return { top: bottom - height, maxHeight: height, minHeight: height };
}

/**
 * The height the popup needs for what it holds, also while its body scrolls (or the whole popup, when `cramped`). Not
 * the height it is held at: a kept card's min-height (press in place) would count as content, and a card grown for a
 * step that then closed (Add to your lists, a Fix tool, the sentence's translation) would keep that height for good
 * (Ane, 17 Dec). So the min-height is lifted while measuring, and put back before anything is drawn.
 */
export function neededHeight(el: HTMLElement, inner: HTMLElement, cramped: boolean): number {
  const held = el.style.minHeight;
  if (held) el.style.minHeight = '';
  const needed = cramped ? el.scrollHeight : el.getBoundingClientRect().height + inner.scrollHeight - inner.clientHeight;
  if (held) el.style.minHeight = held;
  // Whole pixels: a card grown by a fraction less than it needs scrolls its body by that fraction, and its buttons move.
  return Math.ceil(needed);
}

/** The height of the popup's parts that do not scroll: its padding and border, its header, the lead under it and the controls under the body, and the body's own padding. */
export function fixedHeight(el: HTMLElement, inner: HTMLElement): number {
  const px = (value: string) => parseFloat(value) || 0;
  const style = getComputedStyle(el);
  const body = getComputedStyle(inner);
  let height = px(style.paddingTop) + px(style.paddingBottom) + px(style.borderTopWidth) + px(style.borderBottomWidth) + px(body.paddingTop) + px(body.paddingBottom);
  for (const part of el.querySelectorAll<HTMLElement>(':scope > .hl-popup-head, :scope > .hl-popup-lead, :scope > .hl-popup-controls')) {
    const own = getComputedStyle(part);
    height += part.getBoundingClientRect().height + px(own.marginTop) + px(own.marginBottom);
  }
  return height;
}

/** The body's room for LEAST_BODY_LINES lines of its text, with its padding. */
export function leastBody(inner: HTMLElement): number {
  const style = getComputedStyle(inner);
  const line = parseFloat(style.lineHeight) || 1.45 * (parseFloat(style.fontSize) || 16);
  return Math.ceil(LEAST_BODY_LINES * line + (parseFloat(style.paddingBottom) || 0) + 2);
}

/** Lines of a saved note shown at the sheet's default height. */
export const NOTE_LINES = 3;

/**
 * The room a saved note's first NOTE_LINES lines take in the body (its label and the lines, with the note's margin):
 * `need`, and `bottom`, the lower edge of those lines from the top of the body's content.
 * Null without a note.
 */
export function noteRoom(inner: HTMLElement): { need: number; bottom: number } | null {
  const text = inner.querySelector<HTMLElement>('.hl-note-text');
  const note = text?.closest<HTMLElement>('.hl-note');
  if (!text || !note) return null;
  const style = getComputedStyle(text);
  const line = parseFloat(style.lineHeight) || 1.45 * (parseFloat(style.fontSize) || 16);
  const box = text.getBoundingClientRect();
  const shown = Math.min(box.height, NOTE_LINES * line);
  const own = getComputedStyle(inner);
  const top = inner.getBoundingClientRect().top + (parseFloat(own.borderTopWidth) || 0) + (parseFloat(own.paddingTop) || 0);
  const need = box.top - note.getBoundingClientRect().top + shown + (parseFloat(getComputedStyle(note).marginTop) || 0);
  const bottom = box.top + shown - top + inner.scrollTop;
  return { need: Math.ceil(need), bottom: Math.ceil(bottom) };
}

/** SHEET_BODY at the browser's text size: the room grows with the root font (16 px by default). */
export function sheetBody(): number {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return Math.round((SHEET_BODY * root) / 16);
}

/** Marks a part of the sheet's body that is shown whole at the default height (see wholeHeight). */
const SHEET_WHOLE_ATTRIBUTE = 'data-sheet-whole';
/**
 * The value of SHEET_WHOLE_ATTRIBUTE on a part that is shown whole up to the room there is, past SHEET_GROW_SHARE:
 * a question whose buttons must not be cut (the phrase sheet's download question).
 */
export const SHEET_WHOLE_TO_ROOM = 'to-room';

/**
 * The sheet's height that shows the body down to the lower edge of its part
 * marked SHEET_WHOLE_ATTRIBUTE, given the height of the parts that do not
 * scroll (`fixed`, the body's padding included); 0 when nothing is marked.
 */
export function wholeHeight(inner: HTMLElement, fixed: number, value?: string): number {
  const part = inner.querySelector<HTMLElement>(value === undefined ? `[${SHEET_WHOLE_ATTRIBUTE}]` : `[${SHEET_WHOLE_ATTRIBUTE}="${value}"]`);
  if (!part) return 0;
  const style = getComputedStyle(inner);
  const top = inner.getBoundingClientRect().top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0);
  const below = part.getBoundingClientRect().top + naturalHeight(part) + parseFloat(getComputedStyle(part).marginBottom || '0') - top + inner.scrollTop;
  return Math.ceil(fixed + below);
}

/** The height the whole panel needs for what it holds: its fixed parts and its body's content, not the room it was given. */
export function contentHeight(inner: HTMLElement, fixed: number): number {
  // `fixed` counts the body's padding already, and so does its natural height.
  const style = getComputedStyle(inner);
  return Math.ceil(fixed + naturalHeight(inner) - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0));
}

/**
 * The height a part needs for its content, not the height it is stretched to: Here fills the body and pins
 * "Translate the sentence" to its foot, so its own box grows with the sheet and cannot say how tall the sheet must be.
 */
function naturalHeight(part: HTMLElement): number {
  const style = getComputedStyle(part);
  const children = [...part.children] as HTMLElement[];
  if (style.display !== 'flex' || children.length === 0) return part.getBoundingClientRect().height;
  const gap = parseFloat(style.rowGap) || 0;
  const px = (value: string) => parseFloat(value) || 0;
  const shown = children.filter((child) => getComputedStyle(child).display !== 'none');
  const content = shown.reduce((sum, child) => sum + child.getBoundingClientRect().height + px(getComputedStyle(child).marginBottom), 0);
  return px(style.paddingTop) + content + gap * Math.max(0, shown.length - 1) + px(style.paddingBottom);
}

/** The height of the layout viewport, which a fixed element's `bottom` is measured from. */
export const layoutHeight = () => document.documentElement.clientHeight || window.innerHeight;

/** Whether the popup is the sheet at the bottom of a phone's screen. */
export const asSheet = () => widthAtMost(SHEET_UP_TO_WIDTH);

export { reducedMotion } from '../../motion';

/** The focused element, inside shadow roots too. */

/**
 * Where the popup was placed, as drawn: the placement, and what kind of sheet or card it is. `madeFor` is the anchor of
 * the word or phrase it was made for: a word just opened is first drawn where the last one's panel stood.
 */
export type SheetPlacement = Placement & { sheet: boolean; madeFor?: DOMRect; large?: number; rest?: number; cramped?: boolean; minHeight?: number; overKeyboard?: boolean; side?: boolean };

/** The room above a word or phrase for its start dot (a 12 px knob above the outline, end-handles.ts). */
export const END_DOT_ROOM_PX = 14;

/**
 * The sheet's height: low, as tall as its content; at the default height a word's sheet's own height
 * (rest), and a phrase's as tall as its content (up to the placement's
 * maxHeight); at the large height that height; under the finger
 * the dragged height, pushed down by `shift` below the default height.
 */
export function sheetStyle(
  placement: SheetPlacement,
  height: SheetHeight,
  pose: { height: number; shift: number } | null,
): Record<string, string> {
  if (!placement.sheet || placement.large === undefined) return {};
  if (pose) return { height: `${pose.height}px`, maxHeight: `${Math.max(placement.large, pose.height)}px`, transform: pose.shift ? `translateY(${pose.shift}px)` : '' };
  if (height === 'large') return { height: `${placement.large}px`, maxHeight: `${placement.large}px` };
  // The low sheet is as tall as what it holds (LP1).
  if (height === 'low') return {};
  return placement.rest === undefined ? {} : { height: `${placement.rest}px` };
}
