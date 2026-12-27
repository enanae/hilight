/**
 * Where the word panel goes, one function for each way it can stand: pinned beside the text, kept where the last word's
 * card was, on a phone's keyboard, as the low sheet, as a taller sheet, or as a card at the word.
 */
import { cardBetweenColumns, columnGapsOnScreen } from '../../../reader/vertical-pages';
import { reader } from '../../book-reader';
import { sentenceRect } from '../../pressed-word';
import { wordTab } from '../../panel-state';
import { cardBeside } from '../../side-panel';
import { readingHand } from '../../word-sheet';
import { asSheet, CARD_LEAST_WIDTH, cardCap, cardSide, contentHeight, END_DOT_ROOM_PX, fitted, fixedHeight, GAP, growShare, keptCardFit, keptCardGrowth, largeSheetHeight, layoutHeight, leastBody, neededHeight, noteRoom, pageSheetHeight, pinnedCard, pinsCard, placeCard, placeSheet, roomBetweenBars, SHEET_WHOLE_TO_ROOM, sheetBody, stateHeight, tabGrowth, wholeHeight, type Placement, type SheetPlacement } from '../popup-place';
import { type Box, visibleArea } from '../../visible-area';
import { scrollRoom } from './kept-card';
import { wordsOf, type OpenPanel, type PanelSurface } from './open-panel';
import { scrollForPanel } from './panel-scroll';
import { focusedElement } from './use-popup-focus';

/** The panel's parts and the room around it, measured once for a placement. */
interface Measured {
  surface: PanelSurface;
  el: HTMLElement;
  inner: HTMLElement;
  /** The word, measured again in case the page moved under it (a turned phone). */
  word: DOMRect;
  area: Box;
  room: Box;
  /** The height the content needs, also while the body scrolls (or the whole popup, when cramped). */
  needed: number;
  /** The parts that do not scroll: the popup's padding, the header and the controls under the body. */
  fixed: number;
  /**
   * The sheet is never shorter than the parts that do not scroll (the header, the levels, Previous and Next) and a
   * little of the body. A card keeps clear of its word instead; where its side of the word is too short for those
   * parts, the whole card scrolls (cramped), as a wide window that is very low (a phone on its side) needs.
   */
  least: number;
}

/** Where the open panel goes as things stand now; null while it is closed or not drawn yet. */
export function placePanel(panel: OpenPanel): SheetPlacement | null {
  const measured = measure(panel);
  if (!measured) return null;
  const { surface, area } = measured;
  if (!asSheet() && typesOnAShortScreen(measured)) return typingPlace(measured);
  if (pinsCard(surface.vertical)) return pinnedPlace(measured);
  if (cardBeside.value) cardBeside.value = null;
  if (!asSheet()) return panel.memory.keptCard.current?.anchor === surface.anchor ? keptPlace(panel, measured) : cardPlace(panel, measured);
  // Writing in the Fix step's field with a phone's keyboard up (the visible area is shorter than the page).
  if (wordTab.value === 'fix' && area.bottom < layoutHeight() - 1) return keyboardPlace(measured);
  return panel.lowShown ? lowSheetPlace(panel, measured) : sheetPlace(panel, measured);
}

function measure({ surface, element, body, placement, liveRect }: OpenPanel): Measured | null {
  const el = element.current;
  const inner = body.current;
  if (!surface || !el || !inner) return null;
  const area = visibleArea();
  const fixed = fixedHeight(el, inner);
  return {
    surface,
    el,
    inner,
    word: liveRect() ?? surface.anchor,
    area,
    room: roomBetweenBars(area),
    needed: neededHeight(el, inner, placement?.cramped ?? false),
    fixed,
    least: fixed + leastBody(inner),
  };
}

/** A card pinned beside the text: nothing about the word moves it (press in place): the text made room for it, and only scrolls. */
function pinnedPlace({ room, area, fixed }: Measured): SheetPlacement {
  const side = readingHand.value;
  const pin = pinnedCard(room, area, side);
  if (cardBeside.value?.side !== side || cardBeside.value.width !== pin.width + 2 * GAP) cardBeside.value = { side, width: pin.width + 2 * GAP };
  // As tall as what it holds, up to the room's height, standing on the room's foot: the levels and ‹ Close › stay
  // under the thumb from word to word, and no empty band opens between the buttons and the levels (10 Dec).
  return { left: pin.left, width: pin.width, bottom: pin.top + pin.height, maxHeight: pin.height, sheet: asSheet(), cramped: pin.height < fixed };
}

/** The card stays in the box it had (see kept-card.ts), grown for what it now holds. */
function keptPlace({ memory, liveScroller }: OpenPanel, { word, needed, room, area }: Measured): SheetPlacement {
  const { box, cramped, opened, pageStays } = memory.keptCard.current!;
  // A card under its word has no room to grow upwards: the book scrolls up by what the card still lacks, as
  // far as the word can go below the book's name, so that the word stays clear above the taller card and the
  // button just pressed stays under the pointer. The text is seen moving up from under it, as on a phone.
  let shown = word;
  const lacks = needed - (box.bottom - box.top) - Math.max(0, keptCardGrowth(box, needed, word, room, area));
  const scroller = liveScroller();
  if (!pageStays && lacks >= 1 && box.top >= word.bottom && scroller) {
    const shift = Math.floor(Math.min(lacks, word.top - (room.top + GAP + END_DOT_ROOM_PX), scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (shift >= 1) {
      scrollForPanel(memory, scroller, shift);
      shown = new DOMRect(word.left, word.top - shift, word.right - word.left, word.bottom - word.top);
    }
  }
  return { left: box.left, width: box.width, ...keptCardFit(box, needed, shown, room, area, opened), sheet: false, cramped };
}

/** Less than this above a keyboard has no room for a card with its buttons and a field: a phone on its side, not a tablet. */
const LITTLE_LEFT_PX = 200;

/** A field in the card has the focus, and a phone on its side has some 60 to 100 px left above its keyboard. */
function typesOnAShortScreen({ el, area }: Measured): boolean {
  const field = focusedElement();
  return field !== null && field.matches('input, textarea') && el.contains(field) && area.bottom < layoutHeight() - 1 && area.bottom - area.top <= LITTLE_LEFT_PX;
}

/**
 * The card takes the height that is left above the keyboard and scrolls whole, without its buttons (definition-popup.css).
 * Decided apart from whether the parts fit: hidden buttons made them fit, and so came back over the field at the next
 * placing (iPhone simulator, 26 Dec 2026).
 */
function typingPlace({ el, area, needed }: Measured): SheetPlacement {
  const { left, width } = el.getBoundingClientRect();
  return { left, width, ...fitted(area.bottom, area.bottom - area.top - GAP, needed), sheet: false, cramped: true };
}

/** The sheet stands on the keyboard and leaves the levels and the moves out (CSS) so that the field shows. */
function keyboardPlace({ room, area }: Measured): SheetPlacement {
  return { left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, room.bottom - room.top - GAP), sheet: true, cramped: false, overKeyboard: true };
}

/**
 * The low sheet (LP1): as tall as its line, its state line and its band, on the bottom of the room, so that a
 * state line coming makes it grow upwards only (LP5).
 */
function lowSheetPlace(panel: OpenPanel, { room, area, word }: Measured): SheetPlacement {
  const maxHeight = Math.max(0, room.bottom - room.top - GAP);
  const large = keptPage(panel, room, area, word);
  const rest = panel.memory.restFloor.current;
  return { left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight, sheet: true, cramped: false, large, ...(rest > 0 && { rest }) };
}

/** A sheet taller than the low one: the Fix step, or a sheet under the finger. */
function sheetPlace(panel: OpenPanel, measured: Measured): SheetPlacement {
  const { popup, pose, sheetHeight, lowFits, memory } = panel;
  const { surface, inner, word, room, area, fixed, least } = measured;
  // While the reader scrolls the word up, the sheet keeps its full height.
  const placed = placeSheet(room, area, memory.ownScroll.current ? null : word, surface.vertical);
  // The most the sheet may take: the room between the bars, or in vertical text the room below the word, which a
  // column cannot be scrolled clear of (VR2: nothing covers the word).
  const ceiling = surface.vertical ? placed.maxHeight : room.bottom - room.top - GAP;
  const { maxHeight, rest } = sheetHeights(panel, measured, placed.maxHeight, ceiling);
  memory.restFloor.current = rest;
  // The Fix step a word's low sheet opened stops under the word's line, as tall as what it holds once drawn there.
  const large = surface.vertical
    ? maxHeight
    : lowFits && popup
      ? keptPage(panel, room, area, word, least, sheetHeight === 'large' && !pose && fixed > 0 ? contentHeight(inner, fixed) : undefined)
      : largeSheetHeight(room, area, maxHeight);
  return { ...placed, maxHeight, sheet: true, cramped: maxHeight < least, large, rest };
}

/** The most the sheet may take (`maxHeight`) and its default height (`rest`), given its usual share of the screen and the ceiling over it. */
function sheetHeights({ popup, memory }: OpenPanel, { el, inner, area, fixed, least }: Measured, share: number, ceiling: number): { maxHeight: number; rest: number } {
  const growLimit = growShare() * (area.bottom - area.top);
  // The sheet grows beyond its usual height for the parts that do not scroll and three lines of the body, up to SHEET_GROW_SHARE.
  let maxHeight = Math.min(ceiling, Math.max(share, Math.min(least, growLimit, ceiling)));
  // A part of the body that must be whole at the default height (the phrase sheet's download question, with its
  // buttons): the sheet grows down to its lower edge, up to the room there is.
  maxHeight = Math.max(maxHeight, Math.min(wholeHeight(inner, fixed), ceiling));
  // While a word's sheet stays open it keeps its height from tab to tab: Here grew it, and Meanings or Note keep it.
  maxHeight = Math.max(maxHeight, Math.min(memory.restFloor.current, ceiling));
  // A word's or a phrase's sheet has one height at the default height, not its content's: see SHEET_BODY.
  // Nor the header's, which can take a second line once the entry names the word's pronunciation. While the sheet stays open it does not
  // shrink either (a name has no level row): what is under the finger stays there from word to word.
  const head = el.querySelector<HTMLElement>(':scope > .hl-popup-head');
  const headExtra = head ? Math.max(0, head.getBoundingClientRect().height - (parseFloat(getComputedStyle(head).minHeight) || 0)) : 0;
  let usual = fixed - stateHeight(el) - headExtra + sheetBody();
  // Here is shown whole (a word not found, with its actions and the sentence): the sheet grows to it, up to SHEET_GROW_SHARE.
  usual = Math.max(usual, Math.min(wholeHeight(inner, fixed), growLimit, ceiling));
  // A question with buttons that must not be cut grows the sheet past SHEET_GROW_SHARE, up to the room there is.
  usual = Math.max(usual, Math.min(wholeHeight(inner, fixed, SHEET_WHOLE_TO_ROOM), ceiling));
  // A saved note: the sheet grows by what the note's first NOTE_LINES lines need, so that its text shows without
  // scrolling under a usual entry (within SHEET_GROW_SHARE; a longer note shows those lines, then the fade).
  const note = popup ? noteRoom(inner) : null;
  if (note) {
    const grown = Math.min(usual + note.need, fixed + note.bottom, growLimit, ceiling);
    usual = Math.max(usual, grown);
    maxHeight = Math.max(maxHeight, grown);
  }
  return { maxHeight, rest: Math.min(maxHeight, Math.max(memory.restFloor.current, usual, least)) };
}

/**
 * A card at the word or the phrase. It asks for room for Here whole, and keeps clear of the whole sentence where it can
 * (Ane, 3 Dec: a card beside the word covered the rest of its sentence). Beside the word only where the controls do not fit.
 */
function cardPlace(panel: OpenPanel, { surface, inner, word, room, area, needed, fixed, least }: Measured): SheetPlacement {
  const { memory, liveScroller } = panel;
  const { anchor, vertical } = surface;
  const cardLeast = Math.max(least, wholeHeight(inner, fixed));
  const sentence = vertical ? null : sentenceRect(wordsOf(panel));
  // Once a word's entry has shown, its card keeps that height whichever tab is open (press in place, Ane 3 Dec):
  // the tabs, the levels and ‹ Close › stay under the pointer, and a taller tab scrolls in the body.
  const held = memory.heldHeight.current?.anchor === anchor ? memory.heldHeight.current : null;
  const height = held?.height ?? Math.max(needed, cardLeast);
  // The side is kept while the word stays open and the card still fits there whole; chosen again when it no longer does.
  const kept = memory.sideOf.current?.anchor === anchor ? memory.sideOf.current.side : undefined;
  // A right-to-left book's card lines up with the word's right edge, where its lines start.
  const rtl = !vertical && reader.rtl?.value === true;
  const fits = kept !== undefined && kept !== null && sentence !== null && placeCard(word, room, area, height, false, cardLeast, sentence, kept, rtl).maxHeight >= Math.min(height, cardCap(area, height));
  if (sentence && !fits) memory.sideOf.current = { anchor, side: cardSide(word, room, area, height + roomForLateLine(panel, word), sentence, least) };
  const beside = placeCard(word, room, area, height, vertical, cardLeast, sentence, sentence ? memory.sideOf.current!.side : undefined, rtl);
  // Beside a column of vertical text, the card's edges stand in the gaps between columns (story VR11).
  const placed = vertical ? { ...beside, ...betweenColumns(beside, word, liveScroller()) } : beside;
  // Held where it was, too: its top as far from the word as it was when the height was held.
  if (held && placed.maxHeight >= held.height) {
    const top = word.top + held.fromWord;
    const { up, down } = tabGrowth(top, held.height, needed, word, room, area, placed.left, placed.width);
    return { left: placed.left, width: placed.width, ...fitted(top + held.height + down, held.height + up + down, needed), sheet: false, cramped: false };
  }
  // A word's card keeps its controls in view while they fit, however little of the body is left (a phone on its
  // side); only where they do not fit does the whole card scroll.
  return { ...withLateRoom(panel, placed, word, height), sheet: false, cramped: placed.maxHeight < fixed };
}

/** The most one line that comes late takes: a verb's form 28 px, a German noun's article and plural 34 px (39 px in larger text). */
const LATE_LINE_PX = 40;

/** The room a line on its way needs on the card's side of the word: what the book cannot make by scrolling up. */
function roomForLateLine({ awaiting, liveScroller }: OpenPanel, word: Box): number {
  const scroller = liveScroller();
  return awaiting && scroller ? Math.max(0, LATE_LINE_PX - Math.max(0, scrollRoom(word, scroller))) : 0;
}

/**
 * A card under its word stands a little lower while a line is on its way: the line then grows the card upwards, and
 * neither its buttons nor the page move (simulated readers, 25 Dec 2026: "the whole page jumped up a bit when the
 * meaning came").
 */
function withLateRoom(panel: OpenPanel, placed: Placement, word: Box, height: number): Placement {
  const { memory, surface } = panel;
  if (!surface || surface.vertical || !('top' in placed) || placed.top < word.bottom) return placed;
  if (memory.lateRoom.current?.anchor !== surface.anchor) {
    memory.lateRoom.current = { anchor: surface.anchor, px: Math.max(0, Math.min(panel.awaiting ? LATE_LINE_PX : 0, placed.maxHeight - height)) };
  }
  const { px } = memory.lateRoom.current;
  return { ...placed, top: placed.top + px, maxHeight: placed.maxHeight - px };
}

/** The card moved so that its edges are in the gaps between the columns of vertical text (story VR11). */
function betweenColumns(card: { left: number; width: number }, word: Box, scroller: HTMLElement | null): { left: number; width: number } {
  const root = scroller?.querySelector('.book-host')?.shadowRoot;
  if (!scroller || !root || card.left < word.left) return card;
  return cardBetweenColumns(card, word.right, columnGapsOnScreen(scroller, root), CARD_LEAST_WIDTH);
}

/**
 * The Fix step's height, kept for the word while it is open there; worked out again when the sheet went low.
 * `need`: the page's parts that do not scroll and LEAST_BODY_LINES of its body, known once the page is drawn. On a
 * small phone the stop under the word's line left one line of definition (fit check, 8 Dec: 47 px at 320 × 568): the
 * page then grows to give the body its lines, and the book scrolls the word up above it once more.
 * `content`: what the drawn page holds. Each tab is as tall as that (full word panel focus group, 9 Dec: a long tab
 * was cut off and a short one left an empty band), up to the whole room. Context and Fix work on the word in the text:
 * taller than the stop under the word's line, the book scrolls the word up above them (reveal); another tab may cover
 * it, as a part the reader opened gets the room it needs. On the same
 * tab the page only grows (a part that arrives late), so its top edge does not drop under the reader's eyes.
 */
function keptPage({ surface, sheetHeight, memory }: OpenPanel, room: Box, area: Box, word: Box, need = 0, content?: number): number {
  const most = room.bottom - room.top - GAP;
  const kept = memory.pageFor.current;
  if (kept && surface && kept.anchor === surface.anchor && sheetHeight === 'large') {
    const least = Math.min(most, need);
    let height = Math.max(kept.height, least);
    let tab = kept.tab;
    if (content !== undefined) {
      const shown = wordTab.peek();
      // Fix works on the word in the text and its list can be long: it stays under the word's line and scrolls.
      const cap = shown === 'fix' ? Math.max(kept.stop, least) : most;
      const fit = Math.max(least, Math.min(content, cap));
      height = tab === shown ? Math.max(height, fit) : fit;
      tab = shown;
    }
    // Fix works on the word in the text: grown past the stop, the book scrolls the word up above it again.
    const keepsWord = tab === 'fix';
    if (Math.abs(height - kept.height) > 0.5 || tab !== kept.tab) memory.pageFor.current = { ...kept, height, tab, revealed: height > kept.height + 0.5 && (keepsWord || height <= kept.stop) ? false : kept.revealed };
    return memory.pageFor.current!.height;
  }
  const stop = Math.max(pageSheetHeight(room, area, word), Math.min(most, need));
  if (surface) memory.pageFor.current = { anchor: surface.anchor, height: stop, revealed: false, stop, tab: null };
  return stop;
}
