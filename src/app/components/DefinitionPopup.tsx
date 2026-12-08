import { effect, untracked } from '@preact/signals';
import { cardBeside, sidePanelOpen } from '../side-panel';
import { Reading } from './Reading';
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { startFetchAhead } from '../../dictionary/fetch-ahead-page';
import { onNetworkChange } from '../../dictionary/network';
import type { DictionaryEntry, LookupResult } from '../../types';
import { normalizeWord } from '../../text/tokenizer';
import { isVocabularySpan } from '../../reader/highlighter';
import { vocabulary } from '../../vocab/vocabulary';
import { formArrow } from '../../text/script';
import { pressedSentenceRect, pressedWordRect, pressedWordScroller, pressedWordSpan, reader, retryDefinition, scrollerOf } from '../actions';
import { lastInput, pointsWithMouse } from '../input-modality';
import { definition, dismissToast, language, showNotice, toasts, vocabularyVersion, type DefinitionPopup as DefinitionPopupState } from '../state';
import { keepWordAfter, nameWholeRun, onPhraseSheet, stepWord, toggleName, wordModeNote, type WordModeNote } from '../word-mode';
import { definitionFound, guessName } from '../name-guess';
import { clearGuessOutline, drawGuessOutline } from '../../phrases/outline';
import { offerUndo, popupUndo } from '../popup-undo';
import { sectionNoun } from '../../reader/reader';
import { Icon } from './Icon';
import { FixTab } from './word-panel/FixTab';
import { LiveRegion } from './LiveRegion';
import { sheetSaid } from '../announce';
import { POPUP_KIND_ID, POPUP_NAME_ID } from './popup-ids';
import { LevelMark } from './LevelMark';
import { limitText, PhraseBack, PhraseSheet, phraseNote } from './PhraseSheet';
import { PopupLayout } from './PopupLayout';
import { endHandleAt } from '../../phrases/end-handles';
import { PanelHead, PanelMessage, PanelTopRow, panelMessageShown } from './word-panel/PanelHead';
import { LikePhrase } from './LikePhrase';
import { partialAround } from '../../phrases/chunks';
import { PanelControls } from './word-panel/PanelControls';
import { HereView, type Waiting } from './word-panel/HereView';
import { markedLine } from '../marked-line';
import { MeaningsView } from './word-panel/MeaningsView';
import { RecallView } from './word-panel/RecallView';
import { FormsView } from './word-panel/FormsView';
import { NoteTab } from './word-panel/NoteTab';
import { entryOf, hereIndex, partSenses, shownLemma, wordClass, wordSenses, type Sense } from './word-panel/senses';
import { sentenceParts, sentenceWindow, type SentenceWindow } from './word-panel/sentence-window';
import { sentenceWithout, wordFromTranslations } from '../word-by-translation';
import { sentenceAround } from '../sentence';
import { keepSheetSizeOnce, recall, showRecalled, wordTab } from '../panel-state';
import { pickedSense } from '../sense-picks';
import { senseFittingTranslation } from '../sense-fit';
import { knownTranslation, targetLanguage, translate, translationSupport } from '../../translate/translator';
import { NoteEditor } from './NoteField';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { closePopup, phrase as phraseSignal, phraseRect, shownPhrase, type Phrase } from '../../phrases/selection';
import { FingerSpeed, rubberBand, springFrames } from '../drag-motion';
import { definitionShown, readingHand } from '../word-sheet';
import { LowLine, type LowForms, type LowName } from './word-panel/LowLine';
import { formChoices } from './word-panel/form-choices';
import { setDictionaryForm, storedName } from '../corrections';
import { isNotForMe } from '../../vocab/not-for-me';
import { useBackCloses } from '../back-closes';

/** The space between the popup and the word, the bars and the screen's edges. */
const GAP = 8;
/** The space between a card and the message line on its edge (message-line.css). */
const MESSAGE_GAP = 4;
/** How far a finger may move between down and up and still be a tap that closes the panel, in px. */
const TAP_SLOP = 10;
/** Below this window width the popup is a sheet at the bottom of the screen. */
const SHEET_BELOW_WIDTH = 600;
/** The sheet's share of the visible height, and the least it keeps when it must stay clear of a word it cannot move. */
const SHEET_SHARE = 0.5;
const SHEET_LEAST_SHARE = 0.3;
/** The sheet's large height, as a share of the visible height. */
const SHEET_LARGE_SHARE = 0.9;
/** The most a sheet pulled past its large height gives, as a share of that height. */
const RUBBER_SHARE = 0.1;
/** A release faster than this, in px per ms, is a flick. */
const FLICK_SPEED = 0.5;
/** A press on the handle that moves less than this is a tap. */
const DRAG_SLOP = 6;
/** The drag of a finger pulling the definition down from its top (touch events, which have no pointer id of their own). */
const BODY_PULL = -1;
/** A sideways swipe on the handle longer than this, and mostly sideways, steps to the next or previous word. */
const SWIPE_PX = 48;
/** A click on the handle this soon after a drag ended is the drag's own click. */
const CLICK_AFTER_DRAG_MS = 400;
const CARD_WIDTH = 360;
/** The card's share of the visible height. */
const CARD_SHARE = 0.6;
/**
 * The most a card may take of the visible height, so that Here shows whole (the meaning, and Translate the sentence with
 * the room its translation takes) above the card's tabs, levels and ‹ Close › rather than cut off behind them.
 */
const CARD_MOST_SHARE = 0.75;

/** How tall a card of content `height` may be: its usual share of the visible height, more where its content needs it. */
function cardCap(area: Box, height: number): number {
  const visible = area.bottom - area.top;
  return Math.max(CARD_SHARE * visible, Math.min(height, CARD_MOST_SHARE * visible));
}
/** How far the pressed word's outline reaches beyond the word (2 px away, 2 px wide; book-words.css): the card's gap is measured from it. */
const OUTLINE_REACH = 4;
/** How long after a press of the card's Previous, Next or a level the step it leads to keeps the card's place (a level waits for the word to be saved). */
const KEEP_CARD_MS = 2000;
/** The width of a phone's panel beside the columns of vertical text (story V1). */
const SIDE_WIDTH = 190;
/** Narrower than this beside a column of vertical text, the card goes above or below the word instead. */
const CARD_LEAST_WIDTH = 240;
/** The least room the popup's body keeps beside the parts that do not scroll, in lines of its text: three whole lines. */
const LEAST_BODY_LINES = 3;
/** A phone's sheet grows beyond its usual share for the parts that do not scroll and three lines of body, up to this share of the visible height. */
const SHEET_GROW_SHARE = 0.7;
/** With the browser's text enlarged (the root font above 20 px), the controls alone take most of a phone's height: the sheet may grow to this share. */
const SHEET_GROW_SHARE_LARGE_TEXT = 0.9;

/** The share of the visible height the sheet may grow to (SHEET_GROW_SHARE, more with large text). */
function growShare(): number {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return root > 20 ? SHEET_GROW_SHARE_LARGE_TEXT : SHEET_GROW_SHARE;
}
/**
 * The room a word's sheet keeps for its body at the default height, whatever the body holds: the three lines
 * of the placeholder, which a short definition fills. The header and the level row then stay where they are
 * while the definition loads and from word to word; a longer entry scrolls inside.
 */
const SHEET_BODY = 184;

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
 * clear of it (vertical text, the end of a chapter): the sheet is lowered
 * to stay below it, down to 30 % of the visible height. In vertical text
 * (`vertical`) a word that would still be covered, with more room above it,
 * gets the sheet at the top of the room instead.
 */
export function placeSheet(room: Box, area: Box, word: Box | null = null, vertical = false): Placement {
  const visible = area.bottom - area.top;
  let maxHeight = Math.min(SHEET_SHARE * visible, room.bottom - room.top - GAP);
  if (word && word.top >= room.top && word.bottom + GAP > room.bottom - maxHeight) {
    const lowered = Math.max(Math.min(SHEET_LEAST_SHARE * visible, maxHeight), room.bottom - word.bottom - GAP);
    // A column of vertical text cannot be scrolled up: a word low in it that the lowered sheet would still cover
    // gets the sheet at the top of the room instead, where there is more room above the word than below it.
    const above = word.top - GAP - room.top;
    if (vertical && word.bottom + GAP > room.bottom - lowered && above > room.bottom - word.bottom - GAP) {
      return { left: area.left, width: area.right - area.left, top: room.top, maxHeight: Math.max(0, Math.min(maxHeight, above)) };
    }
    maxHeight = lowered;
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

/**
 * A phone's panel in vertical text (story V1): a column on the right, over the columns already read, from below the
 * book's name to above the footline (`room`), its full height. On the left (`onLeft`) when the word's column cannot
 * be moved clear of the right (the first columns of a chapter); it then lies over columns ahead.
 */
export function placeSide(room: Box, area: Box, onLeft = false): Placement {
  const width = Math.min(SIDE_WIDTH, 0.6 * (area.right - area.left));
  return { left: onLeft ? area.left : area.right - width, width, top: room.top, maxHeight: Math.max(0, room.bottom - room.top) };
}

/**
 * How far to scroll the columns of vertical text so that a word's column stands clear of the panel beside them, in
 * px of scrollLeft (a positive amount moves the columns to the left, back towards the start); 0 when it already is.
 * `back` is how far the scroller can go back. Null when the column cannot be moved clear of a panel on the right.
 */
export function sideScroll(word: Box, area: Box, back: number): number | null {
  const edge = area.right - Math.min(SIDE_WIDTH, 0.6 * (area.right - area.left)) - GAP;
  if (word.right > edge) {
    const wanted = word.right - edge;
    return wanted <= back ? wanted : null;
  }
  // A column cut by the left edge comes forward just enough to show.
  if (word.left < area.left + GAP) return word.left - (area.left + GAP);
  return 0;
}

/** The sheet's large height: up to 90 % of the visible height, below the top bar, and never less than the default height `rest`. */
export function largeSheetHeight(room: Box, area: Box, rest: number): number {
  return Math.max(rest, Math.min(SHEET_LARGE_SHARE * (area.bottom - area.top), room.bottom - room.top - GAP));
}

/**
 * The sheet's heights: a word's low sheet on a phone (story LP1: one line, the levels and ‹ Close ›); the default,
 * the whole panel (a phrase's: as tall as its content up to half the visible height); or large.
 */
export type SheetHeight = 'low' | 'default' | 'large';

/**
 * Where the sheet goes when the finger dragging it lifts. `from`: the height
 * the drag started at; `shown`: how much of the sheet is on screen at the
 * release; `velocity`: in px per ms, downwards positive; `low` (a word's sheet
 * on a phone, story LP3), `rest` and `large`: its heights. A flick goes one
 * height up or down, and down from the lowest it closes. Shown less than two
 * thirds of the lowest height, the sheet closes. Otherwise the nearest height
 * wins, with the middle between two heights as the border.
 */
export function sheetRelease(drag: { from: SheetHeight; shown: number; velocity: number; low?: number; rest: number; large: number }): SheetHeight | 'closed' {
  const { from, shown, velocity, low, rest, large } = drag;
  const stops: [SheetHeight, number][] = [...(low === undefined ? [] : [['low', low] as [SheetHeight, number]]), ['default', rest], ['large', large]];
  const at = Math.max(0, stops.findIndex(([name]) => name === from));
  if (velocity < -FLICK_SPEED) return stops[Math.min(at + 1, stops.length - 1)]![0];
  if (shown < (2 / 3) * stops[0]![1]) return 'closed';
  if (velocity > FLICK_SPEED) return at === 0 ? 'closed' : stops[at - 1]![0];
  let nearest = 0;
  for (let i = 1; i < stops.length; i++) if (shown > (stops[i - 1]![1] + stops[i]![1]) / 2) nearest = i;
  return stops[nearest]![0];
}

/** What tells a word or a phrase opened again from another one: see spotOf and phraseSpot. */
type Spot = string | { start: Element; end: Element };

/**
 * Where a word stands in its text, the same when the word is opened again (its box moves with the page's scroll):
 * the text before it in its block, or for a block's first word the text after it. Null when that is not known.
 */
const spotOf = ({ context }: { context?: { before: string; after: string } }): string | null => (!context ? null : context.before || `\n${context.after}`);

/** A phrase's two ends on the page: with one end moved, it is the same phrase. */
const phraseSpot = (phrase: Phrase): Spot => ({ start: phrase.anchor, end: phrase.focus });

function sameSpot(a: Spot | null, b: Spot | null): boolean {
  if (a === null || b === null) return false;
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.start === b.start || a.end === b.end;
}

/**
 * Where a tap on the handle takes the sheet: a word's sheet on a phone (`low`) between the low height and the whole
 * panel (LP3), from the large height back to the whole panel; any other sheet between its two heights.
 */
export function handleTap(from: SheetHeight, low: boolean): SheetHeight {
  if (!low) return from === 'large' ? 'default' : 'large';
  return from === 'low' ? 'default' : from === 'large' ? 'default' : 'low';
}

/** The height one step up (`step` 1) or down (-1) from `from`, staying at the ends; low only for a word's sheet on a phone. */
export function heightBeside(from: SheetHeight, step: 1 | -1, low: boolean): SheetHeight {
  const heights: SheetHeight[] = low ? ['low', 'default', 'large'] : ['default', 'large'];
  const at = Math.max(0, heights.indexOf(from));
  return heights[Math.min(heights.length - 1, Math.max(0, at + step))]!;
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
export function placeCard(pressed: Box, room: Box, area: Box, height: number, vertical = false, least = 0, sentence: Box | null = null, side?: CardSide | null): Placement {
  const word = outlineOf(pressed);
  const cap = cardCap(area, height);
  const width = Math.max(0, Math.min(CARD_WIDTH, room.right - room.left - 2 * GAP));
  const roomBelow = room.bottom - GAP - (word.bottom + GAP);
  const roomAbove = word.top - GAP - (room.top + GAP);
  const chosen = vertical || !sentence ? null : side === undefined ? cardSide(pressed, room, area, height, sentence) : side;
  if (chosen && sentence) {
    const left = Math.max(room.left + GAP, Math.min(pressed.left, room.right - GAP - width));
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
      const right = roomRight >= width || roomRight >= roomLeft;
      const sideWidth = Math.min(width, right ? roomRight : roomLeft);
      const tallest = room.bottom - room.top - 2 * GAP;
      const maxHeight = Math.max(0, vertical ? Math.min(cap, tallest) : tallest);
      const top = Math.max(room.top + GAP, Math.min(pressed.top, room.bottom - GAP - Math.min(height, maxHeight)));
      // No taller than the room below its top: content that grows later (another tab) scrolls in the body.
      return { left: right ? word.right + GAP : word.left - GAP - sideWidth, top, width: sideWidth, maxHeight: Math.min(maxHeight, room.bottom - GAP - top) };
    }
  }
  // Lined up with the word itself, not its outline.
  const left = Math.max(room.left + GAP, Math.min(pressed.left, room.right - GAP - width));
  // The side from the usual share, not the content's: content arriving does not move the card to the other side.
  const below = roomBelow >= CARD_SHARE * (area.bottom - area.top) || roomBelow >= roomAbove;
  const maxHeight = Math.max(0, Math.min(cap, below ? roomBelow : roomAbove));
  return below ? { left, width, maxHeight, top: word.bottom + GAP } : { left, width, maxHeight, bottom: word.top - GAP };
}

/**
 * How much taller a word's card grows while its Fix tab is open, so that the list and its tools show whole rather than
 * scroll in a card held at Here's height (a word low on the page). Only a card above its word grows, and only upwards:
 * its bottom, with the tabs, the levels and ‹ Close ›, stays under the pointer. Up to the room above it and 60 % of the
 * visible height.
 */
export function fixGrowth(top: number, held: number, needed: number, word: Box, room: Box, area: Box): number {
  if (wordTab.value !== 'fix' || top + held > word.top) return 0;
  const cap = CARD_SHARE * (area.bottom - area.top);
  return Math.max(0, Math.min(needed - held, top - (room.top + GAP), cap - held));
}

/** Closes the definition, or the phrase's sheet shown in its place. */
const close = closePopup;

/** The part of the page on screen: smaller than the window while a phone's keyboard is open, or zoomed in. */
function visibleArea(): Box {
  return visibleAreaOf(window.visualViewport, window.innerWidth, window.innerHeight);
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
function pinsCard(vertical: boolean): boolean {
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
function roomBetweenBars(area: Box, footline = !asSheet()): Box {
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

/** The height of the state line(s) among the controls, which come and go from word to word (a word's sheet keeps its height whether they are there or not). */
function stateHeight(el: HTMLElement): number {
  const controls = el.querySelector<HTMLElement>(':scope > .hl-popup-controls');
  if (!controls?.querySelector(':scope > .hl-popup-state')) return 0;
  const box = controls.getBoundingClientRect();
  // What the controls take below the state line: the first part after it, with its own margin (the line's margin collapses into it).
  const rest = [...controls.children].find((child) => !child.classList.contains('hl-popup-state'));
  if (!rest) return box.height;
  const without = box.bottom - rest.getBoundingClientRect().top + (parseFloat(getComputedStyle(rest).marginTop) || 0);
  return Math.max(0, box.height - without);
}

/** The height of the popup's parts that do not scroll: its padding and border, its header, the lead under it and the controls under the body, and the body's own padding. */
function fixedHeight(el: HTMLElement, inner: HTMLElement): number {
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
function leastBody(inner: HTMLElement): number {
  const style = getComputedStyle(inner);
  const line = parseFloat(style.lineHeight) || 1.45 * (parseFloat(style.fontSize) || 16);
  return Math.ceil(LEAST_BODY_LINES * line + (parseFloat(style.paddingBottom) || 0) + 2);
}

/** Lines of a saved note shown at the sheet's default height. */
const NOTE_LINES = 3;

/**
 * The room a saved note's first NOTE_LINES lines take in the body (its label and the lines, with the note's margin):
 * `need`, and `bottom`, the lower edge of those lines from the top of the body's content.
 * Null without a note.
 */
function noteRoom(inner: HTMLElement): { need: number; bottom: number } | null {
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
function sheetBody(): number {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return Math.round((SHEET_BODY * root) / 16);
}

/** Marks a part of the sheet's body that is shown whole at the default height (see wholeHeight). */
export const SHEET_WHOLE_ATTRIBUTE = 'data-sheet-whole';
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
function wholeHeight(inner: HTMLElement, fixed: number, value?: string): number {
  const part = inner.querySelector<HTMLElement>(value === undefined ? `[${SHEET_WHOLE_ATTRIBUTE}]` : `[${SHEET_WHOLE_ATTRIBUTE}="${value}"]`);
  if (!part) return 0;
  const style = getComputedStyle(inner);
  const top = inner.getBoundingClientRect().top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0);
  const below = part.getBoundingClientRect().top + naturalHeight(part) + parseFloat(getComputedStyle(part).marginBottom || '0') - top + inner.scrollTop;
  return Math.ceil(fixed + below);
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
const layoutHeight = () => document.documentElement.clientHeight || window.innerHeight;

/** Whether the popup is the sheet at the bottom of a phone's screen. */
const asSheet = () => window.innerWidth < SHEET_BELOW_WIDTH;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** The focused element, inside shadow roots too. */
function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * The dictionary entry of a word, next to the word, placed again when the
 * visible area changes. It is the word-by-word mode (word-mode.ts): it closes
 * on its close button, a press outside it that is not on a word, or Escape. Its body scrolls when
 * the entry is taller than the room. A non-modal dialog: opened from the
 * keyboard it takes focus, opened by a pointer it leaves focus where it is
 * until Tab moves it in; on closing, focus goes back to where it was.
 */
export function DefinitionPopup() {
  const popup = definition.value;
  // A phrase's sheet (src/phrases/) uses the same surface, placed next to its words.
  const phrase = popup ? null : shownPhrase();
  /** A word's panel or a phrase's (story R12): both keep their height from tab to tab and grow to show Here whole. */
  const asPanel = popup !== null || phrase !== null;
  const surface = popup ? { anchor: popup.anchor, vertical: popup.vertical === true } : phrase ? { anchor: phrase.anchorRect, vertical: phrase.vertical } : null;
  /** Where the word or the phrase is on screen now, and the scroller that holds it. */
  const liveRect = () => (popup ? pressedWordRect() : phrase ? phraseRect(phrase.words) : null);
  const liveScroller = () => (popup ? pressedWordScroller() : phrase?.anchor.isConnected ? scrollerOf(phrase.anchor) : null);
  const element = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** `large`: the sheet's large height. */
  /** `cramped`: too low for the parts that do not scroll, so the whole popup scrolls. */
  /** `rest`: a word's sheet's height at the default height (SHEET_BODY). */
  /** `minHeight`: a card kept where it was (see keepCard). */
  /** `side`: a phone's panel beside the columns of vertical text (story V1). */
  const [placement, setPlacementState] = useState<(Placement & { sheet: boolean; large?: number; rest?: number; cramped?: boolean; minHeight?: number; overKeyboard?: boolean; side?: boolean }) | null>(null);
  /** Placed again (place runs after every change of size): a placement like the one drawn draws nothing again. */
  const setPlacement = (next: NonNullable<typeof placement>) => setPlacementState((drawn) => (drawn && sameFields(drawn, next) ? drawn : next));
  /** The word or phrase whose panel beside the columns went on the left, its column being at the start of the chapter. */
  const sideOnLeft = useRef<DOMRect | null>(null);
  /** A word's or a phrase's panel stands beside the columns of vertical text on a phone (story V1). */
  const besideColumns = surface !== null && asPanel && surface.vertical && asSheet();
  /** The sheet's height, for the word it was chosen for: back to the default for another word. */
  const [sized, setSized] = useState<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  /** The note view (NoteField.tsx), open for the word or phrase whose box this is, in place of the body. */
  const [noteFor, setNoteFor] = useState<DOMRect | null>(null);
  const noting = surface !== null && noteFor === surface.anchor;
  /**
   * A word's or a phrase's sheet on a phone may be low (stories LP1 to LP3; phrases too, Ane 4 Dec). Each new word or
   * phrase opens low (Ane, 4 Dec: Next should not leave the panel covering half the screen); a size the reader picks
   * is for the word or phrase it was picked for. Not beside columns of vertical text, nor while writing its note.
   */
  const lowFits = surface !== null && !surface.vertical && asSheet() && !noting;
  // The same word or phrase opened again keeps its size: a word after following its dictionary form, an undo, or a
  // join or split made on the Fix tab (which comes back at the whole panel); a phrase
  // with an end moved, or back from one of its words. Another word or phrase opens low.
  const lastSurface = useRef<{ anchor: DOMRect; spot: Spot | null; height: SheetHeight | null } | null>(null);
  const keptFor = useRef<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  /** The phrase open while one of its words is looked at, and its size, for "Back to the phrase". */
  const phraseLeft = useRef<{ spot: Spot; height: SheetHeight } | null>(null);
  if (phraseSignal.value === null) phraseLeft.current = null;
  const last = lastSurface.current;
  const spot = popup ? spotOf(popup) : phrase ? phraseSpot(phrase) : null;
  if (surface && last && last.anchor !== surface.anchor && keptFor.current?.anchor !== surface.anchor && keepSheetSizeOnce.next && popup) {
    keepSheetSizeOnce.next = false;
    keptFor.current = last.height ? { anchor: surface.anchor, height: last.height } : null;
  }
  if (surface && last && last.anchor !== surface.anchor && keptFor.current?.anchor !== surface.anchor) {
    const back = phrase && phraseLeft.current && sameSpot(phraseLeft.current.spot, spot) ? phraseLeft.current.height : null;
    keptFor.current =
      last.height && sameSpot(last.spot, spot)
        ? { anchor: surface.anchor, height: last.height }
        : back
          ? { anchor: surface.anchor, height: back }
          : null;
  }
  const chosenHere = !surface ? null : sized?.anchor === surface.anchor ? sized.height : keptFor.current?.anchor === surface.anchor ? keptFor.current.height : null;
  if (phrase && spot) phraseLeft.current = chosenHere ? { spot, height: chosenHere } : null;
  lastSurface.current = surface ? { anchor: surface.anchor, spot, height: chosenHere } : null;
  const sheetHeight: SheetHeight = chosenHere === 'large' ? 'large' : !lowFits ? 'default' : (chosenHere ?? 'low');
  /** The sheet under the finger: its height, and how far it is pushed down below the default height. */
  /**
   * `keepLow`: the drag began on the low line, which stays drawn until the finger lifts (see moveDrag).
   */
  const [pose, setPose] = useState<{ height: number; shift: number; keepLow?: boolean } | null>(null);
  /** The low sheet's height, measured when last drawn there (0 until then). */
  const lowHeight = useRef(0);
  /**
   * The low sheet's one line shows (LP1): at the low height, and under the finger at it or below it. Pulled above it,
   * the whole panel shows, its bottom band in place and its top uncovered as the sheet grows (style.css).
   */
  const lowShown = lowFits && (pose ? pose.keepLow === true || (lowHeight.current > 0 && pose.height <= lowHeight.current + 0.5) : sheetHeight === 'low');
  /** The word whose definition the reader uncovered in the low line, with "Show the definition: When I tap" (LP6). */
  const [tappedFor, setTappedFor] = useState<DOMRect | null>(null);
  /** The pose as last rendered; the moves after it are written to the sheet's style directly (see onPointerMove). */
  const drawnPose = useRef(pose);
  drawnPose.current = pose;
  /** The pose a change of height starts from, animated to the new height once drawn. */
  const settleFrom = useRef<{ height: number; shift: number; speed: number } | null>(null);
  /** The sheet's height at the default height, measured when last drawn there. */
  const restHeight = useRef(0);

  /** A word's sheet's default height so far while it stays open (see place). */
  const restFloor = useRef(0);
  if (!surface) restFloor.current = 0;
  /** What had focus when the popup opened. */
  const opener = useRef<HTMLElement | null>(null);
  /** Set when the popup opens from the keyboard, until it has taken focus. */
  const takeFocus = useRef(false);
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = useRef(false);
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);

  /** The sheet's height as last drawn at its default height, for scrolling the next word clear of it. */
  const shownHeight = useRef(0);
  /** The word the sheet's height in shownHeight was drawn for (story RT1). */
  const drawnFor = useRef<DOMRect | null>(null);
  /** The height of the parts that do not scroll when last seen, to place the sheet again when it changes. */
  const fixedSeen = useRef(0);
  /** Set by the note view's Back: what was written is thrown away. */
  const discardNote = useRef(false);
  const openNote = (on: boolean, discard = false) => {
    if (!surface) return;
    discardNote.current = discard;
    setNoteFor(on ? surface.anchor : null);
  };

  /**
   * A control under the card's body just pressed with a pointer (Previous, Next, a level that moves on): the
   * card's box then, the word's or the phrase's, and when. The next word's card takes the same box (`kept`),
   * so that the control is still under the pointer, and the page scrolls the next word onto the line of the
   * last one, which the card did not cover (see keepCard). On a phone the sheet keeps its place by itself.
   */
  const pressedControl = useRef<{ box: DOMRect; cramped: boolean; from: DOMRect; word: DOMRect; at: number } | null>(null);
  const keptCard = useRef<{ anchor: DOMRect; box: DOMRect; cramped: boolean } | null>(null);
  /** A word's card height once its entry has shown, kept from tab to tab while the same word is open. */
  const heldHeight = useRef<{ anchor: DOMRect; height: number; fromWord: number } | null>(null);
  /** The side of the word's sentence the card took, kept while the same word is open. */
  const sideOf = useRef<{ anchor: DOMRect; side: CardSide | null } | null>(null);

  /** The reader's scroller while it scrolls the word clear of the sheet; its scroll events do not close the popup. */
  const ownScroll = useRef<HTMLElement | null>(null);

  const place = () => {
    const el = element.current;
    const inner = body.current;
    if (!surface || !el || !inner) return;
    // The height the content needs, also while the body scrolls (or the whole popup, when cramped).
    const needed = placement?.cramped ? el.scrollHeight : el.getBoundingClientRect().height + inner.scrollHeight - inner.clientHeight;
    // The parts that do not scroll: the popup's padding, the header and the controls under the body.
    const fixed = fixedHeight(el, inner);
    // The word, measured again in case the page moved under it (a turned phone).
    const word = liveRect() ?? surface.anchor;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    const sheet = asSheet();
    // While the reader scrolls the word up, the sheet keeps its full height.
    // The sheet is never shorter than the parts that do not scroll (the header, the levels, Previous and Next) and a
    // little of the body. A card keeps clear of its word instead; where its side of the word is too short for those
    // parts, the whole card scrolls (cramped), as a wide window that is very low (a phone on its side) needs.
    const least = fixed + leastBody(inner);
    if (pinsCard(surface.vertical)) {
      // Nothing about the word moves it (press in place): the text made room for it, and only scrolls.
      const pin = pinnedCard(room, area, readingHand.value);
      const side = readingHand.value;
      if (cardBeside.value?.side !== side || cardBeside.value.width !== pin.width + 2 * GAP) cardBeside.value = { side, width: pin.width + 2 * GAP };
      return setPlacement({ left: pin.left, width: pin.width, top: pin.top, maxHeight: pin.height, minHeight: pin.height, sheet, cramped: pin.height < fixed });
    }
    if (cardBeside.value) cardBeside.value = null;
    const keep = keptCard.current;
    if (!sheet && keep?.anchor === surface.anchor) {
      const { box, cramped } = keep;
      return setPlacement({ left: box.left, width: box.width, top: box.top, maxHeight: box.height, minHeight: box.height, sheet, cramped });
    }
    // Writing in the Note tab, or in the Fix tab's field, with a phone's keyboard up (the visible area is shorter than the
    // page): the sheet stands on the keyboard, as the note view does, and leaves the levels and the moves out (CSS) so
    // that the field shows.
    if (sheet && asPanel && (wordTab.value === 'note' || wordTab.value === 'fix') && area.bottom < layoutHeight() - 1) {
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, room.bottom - room.top - GAP), sheet, cramped: false, overKeyboard: true });
    }
    if (sheet && noting) {
      // Writing a note: the sheet stands on the bottom of the visible area (on a phone's keyboard, when it is open),
      // as tall as the note view, up to the whole room; no handle, no second height.
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, room.bottom - room.top - GAP), sheet, cramped: false });
    }
    if (sheet && besideColumns) {
      // Its full height between the book's name and the footline, whatever the tab: nothing in it moves (press in place).
      const placed = placeSide(roomBetweenBars(area, true), area, sideOnLeft.current === surface.anchor);
      return setPlacement({ ...placed, minHeight: placed.maxHeight, sheet, side: true, cramped: placed.maxHeight < least });
    }
    if (sheet && lowShown) {
      // The low sheet (LP1): as tall as its line, its state line and its band, on the bottom of the room, so that a
      // state line coming makes it grow upwards only (LP5).
      const maxHeight = Math.max(0, room.bottom - room.top - GAP);
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight, sheet, cramped: false, large: largeSheetHeight(room, area, restFloor.current || SHEET_SHARE * (area.bottom - area.top)), ...(restFloor.current > 0 && { rest: restFloor.current }) });
    }
    if (sheet) {
      const placed = placeSheet(room, area, ownScroll.current ? null : word, surface.vertical);
      // The sheet grows beyond its usual height for the parts that do not scroll and three lines of the body, up to SHEET_GROW_SHARE.
      const grow = Math.min(least, growShare() * (area.bottom - area.top), room.bottom - room.top - GAP);
      let maxHeight = 'top' in placed ? placed.maxHeight : Math.max(placed.maxHeight, grow);
      // A part of the body that must be whole at the default height (the phrase sheet's download question, with its
      // buttons): the sheet grows down to its lower edge, up to the room there is.
      if (!('top' in placed)) maxHeight = Math.max(maxHeight, Math.min(wholeHeight(inner, fixed), room.bottom - room.top - GAP));
      // While a word's sheet stays open it keeps its height from tab to tab: Here grew it, and Meanings or Note keep it.
      if (asPanel && !('top' in placed)) maxHeight = Math.max(maxHeight, Math.min(restFloor.current, room.bottom - room.top - GAP));
      // At the top of the room (a word low in a column of vertical text) the sheet has one height, its content's, and no handle.
      if ('top' in placed) return setPlacement({ ...placed, sheet, cramped: maxHeight < least });
      // A word's or a phrase's sheet has one height at the default height, not its content's: see SHEET_BODY.
      // Nor the header's, which can take a second line once the entry names the word's pronunciation. While the sheet stays open it does not
      // shrink either (a name has no level row): what is under the finger stays there from word to word.
      const head = el.querySelector<HTMLElement>(':scope > .hl-popup-head');
      const headExtra = head ? Math.max(0, head.getBoundingClientRect().height - (parseFloat(getComputedStyle(head).minHeight) || 0)) : 0;
      let usual = fixed - stateHeight(el) - headExtra + sheetBody();
      // Here is shown whole (a word not found, with its actions and the sentence): the sheet grows to it, up to SHEET_GROW_SHARE.
      if (asPanel) usual = Math.max(usual, Math.min(wholeHeight(inner, fixed), growShare() * (area.bottom - area.top), room.bottom - room.top - GAP));
      // A question with buttons that must not be cut grows the sheet past SHEET_GROW_SHARE, up to the room there is.
      if (asPanel) usual = Math.max(usual, Math.min(wholeHeight(inner, fixed, SHEET_WHOLE_TO_ROOM), room.bottom - room.top - GAP));
      // A saved note: the sheet grows by what the note's first NOTE_LINES lines need, so that its text shows without
      // scrolling under a usual entry (within SHEET_GROW_SHARE; a longer note shows those lines, then the fade).
      const note = popup ? noteRoom(inner) : null;
      if (note) {
        const grown = Math.min(usual + note.need, fixed + note.bottom, growShare() * (area.bottom - area.top), room.bottom - room.top - GAP);
        usual = Math.max(usual, grown);
        maxHeight = Math.max(maxHeight, grown);
      }
      const rest = asPanel ? Math.min(maxHeight, Math.max(restFloor.current, usual, least)) : undefined;
      if (rest !== undefined) restFloor.current = rest;
      setPlacement({ ...placed, maxHeight, sheet, cramped: maxHeight < least, large: largeSheetHeight(room, area, maxHeight), ...(rest !== undefined && { rest }) });
    } else {
      // A word's card asks for room for Here whole, and keeps clear of the word's sentence where it can (Ane, 3 Dec:
      // a card beside the word covered the rest of its sentence). Beside the word only where the controls do not fit.
      const cardLeast = asPanel ? Math.max(least, wholeHeight(inner, fixed)) : least;
      const sentence = popup && !surface.vertical ? pressedSentenceRect() : null;
      // Once a word's entry has shown, its card keeps that height whichever tab is open (press in place, Ane 3 Dec):
      // the tabs, the levels and ‹ Close › stay under the pointer, and a taller tab scrolls in the body.
      const locked = asPanel && heldHeight.current?.anchor === surface.anchor ? heldHeight.current.height : null;
      const height = locked ?? Math.max(needed, cardLeast);
      // The side is kept while the word stays open and the card still fits there whole; chosen again when it no longer does.
      const kept = sideOf.current?.anchor === surface.anchor ? sideOf.current.side : undefined;
      const fits = kept !== undefined && kept !== null && sentence !== null && placeCard(word, room, area, height, false, cardLeast, sentence, kept).maxHeight >= Math.min(height, cardCap(area, height));
      if (sentence && !fits) sideOf.current = { anchor: surface.anchor, side: cardSide(word, room, area, height, sentence, least) };
      const placed = placeCard(word, room, area, height, surface.vertical, cardLeast, sentence, sentence ? sideOf.current!.side : undefined);
      // A word's card keeps its controls in view while they fit, however little of the body is left (a phone on its
      // side); only where they do not fit does the whole card scroll.
      // Held where it was, too: its top as far from the word as it was when the height was held.
      if (locked !== null && placed.maxHeight >= locked) {
        const top = word.top + heldHeight.current!.fromWord;
        const grown = fixGrowth(top, locked, needed, word, room, area);
        return setPlacement({ left: placed.left, width: placed.width, top: top - grown, maxHeight: locked + grown, minHeight: locked + grown, sheet, cramped: false });
      }
      setPlacement({ ...placed, sheet, cramped: placed.maxHeight < (asPanel ? fixed : least) });
    }
  };

  /** On a phone, scroll the word into the visible part above the sheet, if the sheet would cover it. */
  const reveal = () => {
    if (surface && cardBeside.value) return revealPinned();
    // A card leaves the page where it is: nothing to measure, so the page is not laid out early for it.
    if (!surface || !asSheet()) return;
    const scroller = liveScroller();
    const word = liveRect();
    if (!scroller || !word) return;
    const area = visibleArea();
    if (besideColumns) return revealBeside(scroller, word, area);
    const room = roomBetweenBars(area);
    // The sheet's real height (story RT1): as drawn for this word, else its usual share until it is drawn. Once drawn,
    // and whenever it grows (the entry arrives), this runs again and scrolls by the extra height only if the word would
    // then be hidden.
    const drawn = drawnFor.current === surface.anchor ? element.current?.getBoundingClientRect() : undefined;
    // The low sheet's height as last drawn (LP1); until it has been drawn once, it is placed clear once drawn.
    const guess = lowShown ? lowHeight.current : placeSheet(room, area).maxHeight;
    if (!drawn && guess <= 0) return;
    // The message line just above the sheet ("fin: Known", Undo) covers the page too: the word is kept clear of it.
    const sheetTop = (drawn ? drawn.top : room.bottom - guess) - messageLineHeight();
    // The start dot stands above the word's line (end-handles.ts): it is kept clear of the book's bar too (walk of 6 Dec).
    const wanted = revealScroll(word, { ...room, top: room.top + END_DOT_ROOM_PX }, sheetTop);
    if (wanted === 0) return;
    const delta = Math.max(-scroller.scrollTop, Math.min(wanted, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (Math.abs(delta) < 1) return;
    ownScroll.current = scroller;
    const done = () => {
      clearTimeout(timer);
      for (const name of ['scrollend', 'wheel', 'touchstart'] as const) scroller.removeEventListener(name, done);
      if (ownScroll.current !== scroller) return;
      ownScroll.current = null;
      latestPlace.current();
    };
    // The scroll ends with scrollend; a browser without it, by the timer.
    const timer = setTimeout(done, 1000);
    for (const name of ['scrollend', 'wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
    // At once, not smoothly: stepping from word to word must answer in the same frame (story R9, Ane 3 Dec), and a
    // glide of a few hundred milliseconds reads as lag.
    scroller.scrollBy({ top: delta, behavior: 'auto' });
  };
  /** The height of the message line standing on the sheet's top edge, 0 when there is none. */
  const messageLineHeight = (): number => element.current?.querySelector<HTMLElement>(':scope > .panel-message-line')?.getBoundingClientRect().height ?? 0;
  /** Beside a pinned card the word is never under it: only a word above or below the room is scrolled into it. */
  const revealPinned = () => {
    const scroller = liveScroller();
    const word = liveRect();
    if (!scroller || !word) return;
    const room = roomBetweenBars(visibleArea());
    if (word.top >= room.top + END_DOT_ROOM_PX && word.bottom <= room.bottom) return;
    ownScroll.current = scroller;
    scroller.scrollBy({ top: word.top + word.height / 2 - (room.top + room.bottom) / 2, behavior: 'auto' });
    ownScroll.current = null;
  };
  /**
   * Beside the columns of vertical text (story V1): the word's column is moved clear of the panel by the least scroll
   * (design rule 1), back towards the start when the panel would cover it; where the start is too near for that, the
   * panel goes on the left instead and the text does not move.
   */
  const revealBeside = (scroller: HTMLElement, word: DOMRect, area: Box) => {
    const back = Math.max(0, -scroller.scrollLeft);
    const delta = sideScroll(word, area, back);
    sideOnLeft.current = delta === null ? surface!.anchor : null;
    if (delta === null || Math.abs(delta) < 1) return;
    ownScroll.current = scroller;
    scroller.scrollBy({ left: delta, behavior: 'auto' });
    ownScroll.current = null;
  };
  /** A control that had focus and was replaced (Try again, N more forms, a Fix tool) hands focus to the popup. */
  const keepFocus = () => {
    const el = element.current;
    if (el && focusInside.current && focusedElement() === null) el.focus({ preventScroll: true });
  };
  const settle = () => {
    place();
    keepFocus();
  };
  /**
   * After a press of one of the card's controls moved it to another word (see pressedControl): scroll that
   * word onto the line of the last one, and keep the card's box, if the word is then clear of it.
   */
  const keepCard = () => {
    if (!surface || keptCard.current?.anchor === surface.anchor) return;
    keptCard.current = null;
    const pressed = pressedControl.current;
    if (!pressed || pressed.from === surface.anchor) return;
    pressedControl.current = null;
    if (Date.now() - pressed.at > KEEP_CARD_MS || asSheet() || surface.vertical) return;
    const scroller = liveScroller();
    const word = liveRect();
    if (!scroller || !word) return;
    scroller.scrollBy({ top: word.top - pressed.word.top, behavior: 'auto' });
    const next = { anchor: surface.anchor, box: pressed.box, cramped: pressed.cramped };
    if (clearOfCard(next.box)) keptCard.current = next;
  };
  /** Whether the word or the phrase is in the room between the bars, and clear of a card in this box. */
  const clearOfCard = (box: DOMRect): boolean => {
    const word = liveRect();
    const room = roomBetweenBars(visibleArea());
    if (!word || word.top < room.top || word.bottom > room.bottom) return false;
    return word.right + OUTLINE_REACH <= box.left || word.left - OUTLINE_REACH >= box.right || word.bottom + OUTLINE_REACH <= box.top || word.top - OUTLINE_REACH >= box.bottom;
  };
  // The footline's button reads Close while the panel stands beside the columns (story V1).
  const beside = besideColumns && placement?.side === true;
  useLayoutEffect(() => {
    sidePanelOpen.value = beside;
  }, [beside]);
  useEffect(() => () => void (sidePanelOpen.value = false), []);
  // The text gives back the room a pinned card took once the card closes.
  useEffect(() => () => void (cardBeside.value = null), []);
  useEffect(() => {
    if (!surface) cardBeside.value = null;
  }, [surface === null]);
  useLayoutEffect(keepCard, [surface?.anchor]);
  useLayoutEffect(reveal, [surface?.anchor]);
  // A message appearing above the sheet (a level just set, with its Undo) must not cover the word: the text moves
  // once, by the least that shows it, only when it would (Ane, 7 Dec).
  const messageShown = !noting && panelMessageShown();
  useLayoutEffect(() => {
    if (messageShown) reveal();
  }, [messageShown]);
  // A card under its word on a wider screen: the message line above it would lie over the word's line (Ane, 7 Dec),
  // so it stands under the card instead, where there is room for it.
  const [messageBelow, setMessageBelow] = useState(false);
  useLayoutEffect(() => {
    const el = element.current;
    const word = liveRect();
    const line = el?.querySelector<HTMLElement>(':scope > .panel-message-line');
    if (!messageShown || !el || !word || !line || !placement || placement.sheet || placement.side) return setMessageBelow(false);
    const card = el.getBoundingClientRect();
    const room = roomBetweenBars(visibleArea());
    const under = card.top >= word.bottom - 1;
    setMessageBelow(under && card.bottom + MESSAGE_GAP + line.getBoundingClientRect().height <= room.bottom);
  }, [messageShown, placement, surface?.anchor]);
  // A card's height just before the reader switches tabs (or shows a covered definition) is held from then on, so
  // that what was pressed stays under the pointer.
  const lastCard = useRef<{ anchor: DOMRect; view: string; height: number; fromWord: number } | null>(null);
  // Read while rendering, so that a switch of tab renders this component and runs the effect below.
  const view = `${wordTab.value} ${recall.value?.shown ?? ''}`;
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !surface || !placement || placement.sheet || !asPanel) return;
    const last = lastCard.current;
    const switched = last !== null && last.anchor === surface.anchor && last.view !== view;
    const box = el.getBoundingClientRect();
    const word = liveRect() ?? surface.anchor;
    lastCard.current = switched ? { ...last, view } : { anchor: surface.anchor, view, height: box.height, fromWord: box.top - word.top };
    if (switched && heldHeight.current?.anchor !== surface.anchor) {
      heldHeight.current = { anchor: surface.anchor, height: last.height, fromWord: last.fromWord };
      place();
    }
  });
  // A sheet is placed again when its view changes under the same word (Show definition swaps Recall for Here): Here can
  // need more room, and the sheet grows for it so that Translate the sentence stands where Show was pressed.
  const lastSheetView = useRef<{ anchor: DOMRect; view: string } | null>(null);
  useLayoutEffect(() => {
    if (!surface || !placement?.sheet || !asPanel) return;
    const last = lastSheetView.current;
    lastSheetView.current = { anchor: surface.anchor, view };
    if (last !== null && last.anchor === surface.anchor && last.view !== view) place();
  });
  useLayoutEffect(settle, [popup ?? phrase]);
  // Measured again once drawn as a sheet: its padding is the sheet's, which the first measure, before placing, did not have;
  // and when the low sheet's one line gives way to the whole panel, or comes back (LP3).
  useLayoutEffect(() => {
    if (placement?.sheet) place();
  }, [placement?.sheet, lowShown]);
  const latestPlace = useRef(place);
  latestPlace.current = place;

  useLayoutEffect(() => {
    if (!revealFocus.current) return;
    revealFocus.current = false;
    const field = focusedElement();
    if (field && element.current?.contains(field)) (field.closest('form') ?? field).scrollIntoView?.({ block: 'nearest' });
  }, [placement]);

  useLayoutEffect(() => {
    if (!takeFocus.current || !element.current) return;
    takeFocus.current = false;
    element.current.focus({ preventScroll: true });
  }, [surface?.anchor]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      focusInside.current = element.current !== null && event.composedPath().includes(element.current);
    };
    window.addEventListener('focusin', onFocusIn, true);
    // Runs as soon as the popup opens, moves or closes, before it is drawn or removed.
    let shown: DOMRect | null = null;
    const stop = definition.subscribe((next) => {
      const anchor = next?.anchor ?? null;
      if (anchor === shown) return;
      const active = focusedElement();
      const hadFocus = active !== null && element.current !== null && element.current.contains(active);
      if (!anchor) {
        if (hadFocus && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
        opener.current = null;
        focusInside.current = false;
      } else {
        if (!hadFocus) opener.current = active;
        // The popup takes focus only when opened from the keyboard.
        takeFocus.current = hadFocus || lastInput() === 'keyboard';
      }
      shown = anchor;
    });
    return () => {
      stop();
      window.removeEventListener('focusin', onFocusIn, true);
    };
  }, []);

  useEffect(() => {
    if (!surface) return;
    const replace = () => {
      revealFocus.current = true;
      keptCard.current = null;
      latestPlace.current();
    };
    const view = window.visualViewport;
    window.addEventListener('resize', replace);
    view?.addEventListener('resize', replace);
    view?.addEventListener('scroll', replace);
    return () => {
      window.removeEventListener('resize', replace);
      view?.removeEventListener('resize', replace);
      view?.removeEventListener('scroll', replace);
    };
  }, [surface !== null]);

  useEffect(() => {
    if (!surface) return;
    const inside = (event: Event) => element.current !== null && event.composedPath().includes(element.current);
    const onPointerDown = (event: PointerEvent) => {
      if (inside(event)) return;
      const target = event.composedPath()[0];
      // A press on a word leaves the word-by-word mode on: a tap or a long press moves it there, Shift+click
      // extends the word or phrase to it, and a drag selects a phrase (gestures.ts, actions.ts). A handle on the
      // text moves an end of the word or the phrase (end-handles.ts).
      if (target instanceof Element && target.closest('.hl-word')) return;
      // The footline's Close beside the columns closes the panel on its click (Footline.tsx), not opening the desk after.
      if (sidePanelOpen.value && target instanceof Element && target.closest('#btn-desk')) return;
      // A press beside an end of the word's fill may be a drag of that end (end-handles.ts). Nothing is drawn there
      // since 7 Dec, so a press lifted where it came down is a tap beside the word, which closes the panel as any tap does.
      if (endHandleAt(event.clientX, event.clientY, event.pointerType)) {
        pendingTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
      // A finger on the page between words may be starting a scroll or a fling: the panel closes on a tap only, when
      // the finger lifts where it came down (bug check, 4 Dec: flings near the top of a book, which start on its title
      // or the space around it, closed the panel).
      const scroller = liveScroller();
      if (event.pointerType === 'touch' && scroller && event.composedPath().includes(scroller)) {
        pendingTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
      close();
    };
    let pendingTap: { id: number; x: number; y: number } | null = null;
    const onPointerUp = (event: PointerEvent) => {
      const tap = pendingTap;
      pendingTap = null;
      if (tap && tap.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < TAP_SLOP) close();
    };
    const onPointerCancel = () => void (pendingTap = null);
    // A scroll does not end the mode: the card follows its word while the word is in the room between the bars.
    let frame = 0;
    const onScroll = (event: Event) => {
      // The reader scrolling the word clear of the sheet (see reveal) places the sheet when it ends.
      if (ownScroll.current !== null && event.target === ownScroll.current) return;
      if (inside(event)) return;
      // A finger that scrolls the page is no tap.
      pendingTap = null;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (asSheet()) return;
        // A kept card stays where it is while its word is clear of it; once the word is under it, it follows the word again.
        if (keptCard.current && !clearOfCard(keptCard.current.box)) keptCard.current = null;
        const word = liveRect();
        const room = roomBetweenBars(visibleArea());
        if (word && word.bottom > room.top && word.top < room.bottom) latestPlace.current();
      });
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [surface !== null]);

  /**
   * The sheet's height as drawn, low or the whole panel, measured for drags that start at another height and for
   * scrolling the next word clear of it. Not while it settles, when it is drawn at a height on the way: once it has.
   */
  const measureDrawn = () => {
    const el = element.current;
    if (!el || !placement?.sheet || 'settling' in el.dataset) return;
    if (sheetHeight === 'large' || pose || noting || placement.overKeyboard) return;
    const height = el.getBoundingClientRect().height;
    const changed = drawnFor.current !== surface?.anchor || Math.abs(height - shownHeight.current) > 0.5;
    shownHeight.current = height;
    if (lowShown) lowHeight.current = height;
    else restHeight.current = height;
    drawnFor.current = surface?.anchor ?? null;
    // Drawn for a new word, or grown for a longer definition: the word is kept clear of the sheet as drawn, by the
    // least scroll (story RT1); reveal does nothing when it is clear.
    if (changed) reveal();
  };
  const latestMeasure = useRef(measureDrawn);
  latestMeasure.current = measureDrawn;
  // A change of height animated from where it started.
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !placement?.sheet) return;
    measureDrawn();
    const from = settleFrom.current;
    settleFrom.current = null;
    if (!from || reducedMotion() || typeof el.animate !== 'function') return;
    const to = el.getBoundingClientRect().height;
    // A spring on the sheet's visible top, from where the finger left it and at the finger's speed (drag-motion.ts).
    const fromTop = from.height - from.shift;
    const poseAt = (top: number): Keyframe => {
      const share = fromTop === to ? 1 : (top - fromTop) / (to - fromTop);
      const height = from.height + (to - from.height) * share;
      return { height: `${height}px`, maxHeight: `${height}px`, transform: `translateY(${from.shift * (1 - share)}px)` };
    };
    const { frames, duration } = springFrames(fromTop, to, -from.speed, poseAt);
    if (duration <= 0) return;
    // While it settles, what does not fit in it yet is hidden (reading-screen.css).
    el.dataset.settling = '';
    const settling = el.animate(frames, { duration });
    settling.onfinish = settling.oncancel = () => {
      delete el.dataset.settling;
      latestMeasure.current();
    };
  });

  /**
   * Take the sheet to a height, or close it, from how it stands now (`from`, or as drawn), carrying on at `speed`
   * (the finger's, in px per ms, positive downwards) when a drag let it go.
   */
  const settleSheet = (asked: SheetHeight | 'closed', from?: { height: number; shift: number }, speed = 0) => {
    const el = element.current;
    if (!surface || !el) return;
    const to = asked;
    const start = { ...(from ?? { height: el.getBoundingClientRect().height, shift: 0 }), speed };
    setPose(null);
    if (to === 'closed') {
      if (reducedMotion() || typeof el.animate !== 'function') return close();
      // It slides out of the screen at the finger's speed, then closes once it is all but gone.
      const { frames, duration } = springFrames(start.shift, start.height + GAP, speed, (shift) => ({ transform: `translateY(${shift}px)` }), 0.97);
      el.animate(frames, { duration, fill: 'forwards' }).onfinish = close;
      return;
    }
    settleFrom.current = start;
    setSized({ anchor: surface.anchor, height: to });
  };

  /** A drag of the handle or the heading, from pointerdown to its release. */
  const drag = useRef<{
    id: number;
    from: SheetHeight;
    startX: number;
    startY: number;
    /** Whether the press began on the handle itself, where a sideways swipe steps to another word. */
    onHandle: boolean;
    /** The sheet's height when the drag started, and the height below which it moves down instead of shrinking. */
    start: number;
    rest: number;
    /** A word's low height on a phone (LP3), when the sheet may be low; and whether the sheet was last drawn low. */
    low?: number;
    lowDrawn: boolean;
    /** The press began on the low line: it stays drawn until the lift (see moveDrag). */
    onLine: boolean;
    moved: boolean;
    /** The finger's speed, for the release. */
    speed: FingerSpeed;
    /** The pose last set (the state may not be drawn yet). */
    pose: { height: number; shift: number; keepLow?: boolean } | null;
  } | null>(null);
  /** When the last drag ended, so that the click that follows a drag on the handle does not change the height again. */
  /** Whether the pointer of the coming click on the handle went down on the handle itself. */
  const handlePressed = useRef(false);
  const dragged = useRef(-Infinity);

  /**
   * Whether the press that ends in a click began inside the popup. The finger of a long press that opened the
   * popup is still down when it appears, perhaps over one of its buttons: lifting it there is not a choice.
   */
  const pressedInside = useRef(false);
  const onClickCapture = (event: MouseEvent) => {
    const pressed = pressedInside.current;
    pressedInside.current = false;
    const control = event.target instanceof Element ? event.target.closest('.hl-popup-controls button') : null;
    const word = liveRect();
    if (pressed && event.detail !== 0 && control && surface && word && element.current && placement && !placement.sheet) {
      pressedControl.current = { box: element.current.getBoundingClientRect(), cramped: placement.cramped === true, from: surface.anchor, word, at: Date.now() };
    }
    // A click from the keyboard (Enter or Space) has no pointer behind it.
    if (event.detail === 0 || pressed) return;
    event.preventDefault();
    event.stopPropagation();
  };

  /** Start a drag of the sheet at (x, y): from the handle, the header, or (by a finger) the definition at its top. */
  const beginDrag = (id: number, x: number, y: number, t: number, onHandle: boolean, onLine = false): boolean => {
    const el = element.current;
    if (!el || !placement?.sheet || placement.large === undefined) return false;
    const start = el.getBoundingClientRect().height;
    // A word's sheet shrinks down to its low height, from the whole panel or the large height alike, and only then moves down.
    const low = lowFits && lowHeight.current > 0 ? Math.min(lowHeight.current, start) : undefined;
    const rest = low ?? (sheetHeight === 'default' ? start : Math.min(restHeight.current || placement.maxHeight, placement.maxHeight));
    const speed = new FingerSpeed();
    speed.add(y, t);
    drag.current = { id, from: sheetHeight, startX: x, startY: y, onHandle, start, rest, low, lowDrawn: lowShown, onLine: onLine && lowShown, moved: false, speed, pose: null };
    return true;
  };

  const onPointerDown = (event: PointerEvent) => {
    pressedInside.current = true;
    // A drag whose lift never came (a pointer lost on the way) ends here, where it is: a new press is a new gesture.
    if (drag.current && drag.current.id !== BODY_PULL && drag.current.id !== event.pointerId) endDrag(true, event.clientX, event.clientY, event.timeStamp);
    const target = event.target instanceof Element ? event.target : null;
    if (!event.isPrimary || event.button !== 0) return;
    // The handle, and the header above the body or a phrase at the top of it, but not the buttons in the header.
    const handle = target?.closest('.hl-popup-handle, .hl-popup-head, .hl-popup-body > .phrase-text:first-child, .word-panel-low');
    if (!handle || (!handle.classList.contains('hl-popup-handle') && target?.closest('button, a'))) return;
    if (!beginDrag(event.pointerId, event.clientX, event.clientY, event.timeStamp, handle.classList.contains('hl-popup-handle'), handle.classList.contains('word-panel-low'))) return;
    followPointer(event.pointerId, event.target);
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the drag ends with pointercancel or not at all.
    }
  };

  /** Move the dragged sheet with the finger at `y`. */
  const moveDrag = (y: number, t: number) => {
    const d = drag.current;
    if (!d || placement?.large === undefined) return;
    const dy = y - d.startY;
    if (!d.moved && Math.abs(dy) < DRAG_SLOP) return;
    if (!d.moved && d.id !== BODY_PULL) {
      // Once it is a drag, the sheet itself holds the pointer: the part it went down on may leave the page mid-drag
      // (the low line gives way to the whole panel, LP3), and Safari on an iPhone would go on sending the pointer's
      // events to that part, out of the page, where the lift is lost and the sheet stays stuck (Ane, 4 Dec: a short
      // quick flick). Not before it moves, so that a tap stays a click on the handle or the line.
      try {
        element.current?.setPointerCapture(d.id);
      } catch {
        // A pointer that is already gone: the window's listeners still end the drag.
      }
    }
    d.moved = true;
    d.speed.add(y, t);
    // Up to the large height it grows, and past it gives less and less (never more than RUBBER_SHARE of it, and it
    // springs back when let go); below the default height it moves down, keeping its size.
    const wanted = d.start - dy;
    const height = wanted > placement.large ? placement.large + rubberBand(wanted - placement.large, RUBBER_SHARE * placement.large) : wanted;
    const placed = height >= d.rest ? { height, shift: 0 } : { height: d.rest, shift: d.rest - height };
    // Pulled up from the low line, the line stays until the finger lifts, and the whole panel shows then. Safari on an
    // iPhone sends the rest of a touch to the part it went down on, even once that part has left the page: the line
    // taken away mid-drag lost the lift, and the sheet stayed stuck (Ane, 4 Dec: a short quick flick). A drag of the
    // handle, which stays, uncovers the whole panel as it grows (LP3).
    d.pose = d.onLine ? { ...placed, keepLow: true } : placed;
    // Drawn once by Preact, which marks the sheet as under the finger; after that each move is written straight
    // to the sheet's style, so that a move costs a style change and not a render of the whole panel. Drawn again
    // when the pose crosses the low height, where the one line gives way to the whole panel or comes back (LP3).
    const low = d.low !== undefined && (d.onLine || d.pose.height <= d.low + 0.5);
    if (!drawnPose.current || low !== d.lowDrawn) {
      d.lowDrawn = low;
      setPose(d.pose);
    }
    else if (element.current) writeStyle(element.current, sheetStyle(placement, sheetHeight, d.pose));
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag.current?.id === event.pointerId) moveDrag(event.clientY, event.timeStamp);
  };

  /** Put back the pose Preact last drew, so that its next render starts from the style it believes is there. */
  const restoreDrawnPose = () => {
    if (element.current && placement && drawnPose.current) writeStyle(element.current, sheetStyle(placement, sheetHeight, drawnPose.current));
  };

  /** The finger lifted at (x, y), or the drag was cancelled: the sheet settles at a height or leaves. */
  const endDrag = (cancelled: boolean, x: number, y: number, t: number) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (!d.moved) {
      // A swipe along the handle, not up or down: to the next word (leftwards) or the previous one, mirrored in right-to-left text.
      const dx = x - d.startX;
      const dy = y - d.startY;
      if (!cancelled && d.onHandle && (popup || onPhraseSheet()) && !noting && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) {
        dragged.current = performance.now();
        const leftwards = dx < 0;
        stepWord(leftwards !== (reader.rtl.value === true) ? 1 : -1);
      }
      return;
    }
    dragged.current = performance.now();
    restoreDrawnPose();
    revealAfterDrag();
    const shownPose = d.pose ?? { height: d.start, shift: 0 };
    if (cancelled || placement?.large === undefined) return settleSheet(d.from, shownPose);
    const velocity = d.speed.at(y, t);
    // The whole panel's height as last placed, or measured; when neither is known yet (pulled from the low line, the
    // whole panel has not been drawn), the share of the screen a whole panel keeps to (placeSheet).
    const rest = d.low === undefined ? d.rest : Math.max(d.low, placement.rest ?? (restHeight.current || Math.min(SHEET_SHARE * window.innerHeight, placement.large)));
    settleSheet(sheetRelease({ from: d.from, shown: shownPose.height - shownPose.shift, velocity, low: d.low, rest, large: placement.large }), shownPose, velocity);
  };

  /**
   * Once the sheet has settled after a drag, the word is shown again if it went under the book's bar: Safari on an
   * iPhone can scroll the page under a quick flick of the sheet (walk of 6 Dec: hermana under the bar after a flick
   * up from the low line). Run when the page's scroll ends, or after the settle at the latest.
   */
  const revealAfterDrag = () => {
    const scroller = liveScroller();
    if (!scroller || !asSheet()) return;
    let done = false;
    const check = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      scroller.removeEventListener('scrollend', check);
      const word = liveRect();
      const room = roomBetweenBars(visibleArea());
      if (word && word.top < room.top + END_DOT_ROOM_PX) reveal();
    };
    const timer = setTimeout(check, REVEAL_AFTER_DRAG_MS);
    scroller.addEventListener('scrollend', check, { passive: true });
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (drag.current?.id === event.pointerId) endDrag(event.type === 'pointercancel', event.clientX, event.clientY, event.timeStamp);
  };

  /**
   * Follow the dragging pointer on the window and on the part it went down on. That part may be gone mid-drag (the
   * low line gives way to the whole panel as the sheet grows, LP3). Chrome then sends the pointer's events to the
   * window; Safari on an iPhone keeps sending them to the part that is gone, where only a listener on that part itself
   * hears them. Missed, the lift would never reach the sheet, and it would stay where the finger left it (Ane, 4 Dec:
   * a quick swipe up, even a short one).
   */
  const latestPointer = useRef({ move: onPointerMove, end: onPointerEnd });
  latestPointer.current = { move: onPointerMove, end: onPointerEnd };
  const unfollow = useRef<(() => void) | null>(null);
  const followPointer = (id: number, part: EventTarget | null) => {
    unfollow.current?.();
    // An event heard on the part and again on the window is handled once.
    let last: Event | null = null;
    const move = (event: PointerEvent) => {
      if (event === last) return;
      last = event;
      latestPointer.current.move(event);
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== id || event === last) return;
      last = event;
      latestPointer.current.end(event);
      unfollow.current?.();
    };
    const targets = part && part !== window ? [window, part] : [window];
    // Its moves are the sheet's alone, also once the part is gone from the sheet (see the touchmove listener below).
    const hold = (event: Event) => void (event.cancelable && drag.current?.id === id && event.preventDefault());
    part?.addEventListener('touchmove', hold, { passive: false });
    for (const target of targets) {
      target.addEventListener('pointermove', move as EventListener, true);
      target.addEventListener('pointerup', end as EventListener, true);
      target.addEventListener('pointercancel', end as EventListener, true);
    }
    unfollow.current = () => {
      part?.removeEventListener('touchmove', hold);
      for (const target of targets) {
        target.removeEventListener('pointermove', move as EventListener, true);
        target.removeEventListener('pointerup', end as EventListener, true);
        target.removeEventListener('pointercancel', end as EventListener, true);
      }
      unfollow.current = null;
    };
  };
  useEffect(() => () => unfollow.current?.(), []);
  // Another word or phrase never opens in the pose of a drag that is over: a pose left behind by a lost lift goes.
  useEffect(() => {
    if (!drag.current) setPose(null);
  }, [surface?.anchor]);

  // A finger pulling down on the definition when it is already at its top pulls the sheet down, as on an iPhone. Only
  // a pull that starts there does: a scroll that runs into the top, or one that starts upwards, stays a scroll.
  useEffect(() => {
    const box = body.current;
    if (!box || !placement?.sheet || noting || placement.overKeyboard) return;
    let pending: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const field = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]');
      pending = event.touches.length === 1 && touch && !field && box.scrollTop <= 0 && !drag.current ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      if (drag.current?.id === BODY_PULL) {
        event.preventDefault();
        return moveDrag(touch.clientY, event.timeStamp);
      }
      if (!pending) return;
      const dx = touch.clientX - pending.x;
      const dy = touch.clientY - pending.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_SLOP) return;
      const from = pending;
      pending = null;
      // Down and mostly straight, with the definition still at its top, and before the browser has begun a scroll.
      if (dy <= 0 || dy < 2 * Math.abs(dx) || box.scrollTop > 0 || !event.cancelable) return;
      event.preventDefault();
      if (beginDrag(BODY_PULL, from.x, from.y, event.timeStamp, false)) moveDrag(touch.clientY, event.timeStamp);
    };
    const onTouchEnd = (event: TouchEvent) => {
      pending = null;
      const touch = event.changedTouches[0];
      if (drag.current?.id === BODY_PULL && touch) endDrag(event.type === 'touchcancel', touch.clientX, touch.clientY, event.timeStamp);
    };
    box.addEventListener('touchstart', onTouchStart, { passive: true });
    // Not passive: once the pull is the sheet's, the definition must not also bounce.
    box.addEventListener('touchmove', onTouchMove, { passive: false });
    box.addEventListener('touchend', onTouchEnd);
    box.addEventListener('touchcancel', onTouchEnd);
    return () => {
      box.removeEventListener('touchstart', onTouchStart);
      box.removeEventListener('touchmove', onTouchMove);
      box.removeEventListener('touchend', onTouchEnd);
      box.removeEventListener('touchcancel', onTouchEnd);
    };
  });

  // While a finger drags the sheet by its handle or header, its moves are the sheet's alone. With the keyboard up,
  // Safari would otherwise also pan the page under the keyboard, and the book moved with the sheet (4 Dec).
  useEffect(() => {
    const el = element.current;
    if (!el || !placement?.sheet) return;
    const onTouchMove = (event: TouchEvent) => {
      if (drag.current && drag.current.id !== BODY_PULL && event.cancelable) event.preventDefault();
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [placement?.sheet === true, surface !== null]);

  // On a phone, the back gesture closes the sheet, as in an installed app (back-closes.ts).
  useBackCloses(surface !== null && asSheet(), close);

  // An entry this session has already read or stored shows in the first frame, without placeholders.
  const result = popup ? (popup.result ?? peekedResult(popup)) : null;

  /** The popup whose lookup has run past SLOW_MS. */
  const [slowFor, setSlowFor] = useState<DefinitionPopupState | null>(null);
  /** The word for which the reader chose Keep waiting, and whether its one automatic retry has been used. */
  const kept = useRef<{ anchor: DOMRect; retried: boolean } | null>(null);
  useEffect(() => {
    if (!popup || result) return;
    const timer = setTimeout(() => setSlowFor(popup), SLOW_MS);
    return () => clearTimeout(timer);
  }, [popup, result !== null]);
  // Keep waiting: the request's own time limit (fetch-json.ts) ends in "taking too long"; that is retried once by itself.
  useEffect(() => {
    const keep = kept.current;
    if (!popup || !keep || keep.anchor !== popup.anchor || keep.retried) return;
    if (result && !result.ok && result.reason === 'timeout') {
      keep.retried = true;
      retryDefinition();
    }
  }, [result]);
  const slow = popup !== null && result === null && slowFor === popup && kept.current?.anchor !== popup.anchor;
  const keepWaiting = () => {
    if (!popup) return;
    kept.current = { anchor: popup.anchor, retried: false };
    setSlowFor(null);
  };

  // Leaving the note view: focus goes back to the note's link (a word's) or the menu's button (a phrase's).
  const wasNoting = useRef(false);
  useLayoutEffect(() => {
    const left = wasNoting.current && !noting;
    wasNoting.current = noting;
    settle();
    if (left && focusInside.current) element.current?.querySelector<HTMLElement>('.hl-note-edit, .hl-note-add, .hl-popup-menu-btn')?.focus({ preventScroll: true });
  }, [noting]);
  // Fix picked (its tab, or F; story FX1): a phone's low sheet opens to the whole panel, which fits the Fix rows (up to
  // the grow share, then they scroll). Not to the large height: that left an empty band above the tabs (Ane, 6 Dec).
  const fixPicked = wordTab.value === 'fix';
  useEffect(() => {
    if (fixPicked && popup && placement?.sheet && sheetHeight === 'low') settleSheet('default');
  }, [fixPicked]);
  // Each tab's sheet fits its own content (Ane, 6 Dec: a height grown on one tab stayed on the others). The tabs, the
  // levels and Close sit at the sheet's foot on the bottom of the screen, so they stay under the finger either way.
  const floorTab = useRef(wordTab.value);
  useLayoutEffect(() => {
    if (floorTab.current === wordTab.value) return;
    floorTab.current = wordTab.value;
    if (!placement?.sheet) return;
    restFloor.current = 0;
    place();
  }, [wordTab.value]);
  // Escape while the note view is open goes back; captured before the shortcuts (shortcuts.ts), which would close the popup.
  useEffect(() => {
    if (!noting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      openNote(false, true);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [noting]);

  // The scrolling part starts at the top for every word and phrase, when the definition arrives after its
  // placeholder, and when the note view closes; staying on the word (marking it) keeps its place.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [surface?.anchor, result === null, noting, phrase?.viewing]);
  // The parts that do not scroll change size (a state line comes, "Save as" goes, the header wraps): placed again,
  // so that the sheet grows for them and the scrolling part keeps its three lines.
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const parts = [...el.querySelectorAll<HTMLElement>(':scope > .hl-popup-head, :scope > .hl-popup-lead, :scope > .hl-popup-controls')];
    const observer = new ResizeObserver(() => {
      const height = parts.reduce((sum, part) => sum + part.getBoundingClientRect().height, 0);
      if (Math.abs(height - fixedSeen.current) < 0.5) return;
      fixedSeen.current = height;
      latestPlace.current();
    });
    for (const part of parts) observer.observe(part);
    return () => observer.disconnect();
  });
  // A cue at the scrolling part's lower edge while more is below it (a fade, and a hairline over the controls).
  useLayoutEffect(() => {
    const inner = body.current;
    if (!inner) return;
    const mark = () => inner.classList.toggle('hl-popup-body-more', inner.scrollTop + inner.clientHeight < inner.scrollHeight - 2);
    const resized = () => {
      mark();
      // A card grows for its Fix tab (fixGrowth): placed again when what the tab shows changes (a tool opens).
      if (wordTab.peek() === 'fix' && !asSheet()) latestPlace.current();
    };
    inner.addEventListener('scroll', mark, { passive: true });
    // The observer's first call, after the frame's layout, marks it: read here, the sizes would force a layout of the
    // whole page at every render (a drag of the sheet renders at every move).
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resized) : null;
    if (!observer) mark();
    observer?.observe(inner);
    for (const child of inner.children) observer?.observe(child);
    return () => {
      inner.removeEventListener('scroll', mark);
      observer?.disconnect();
    };
  });

  useOfflineNotice();
  // Definitions of the words on screen looked up ahead, so that a long press finds them cached (fetch-ahead.ts).
  useEffect(
    () =>
      startFetchAhead({
        language: () => language.value,
        scroller: () => document.querySelector<HTMLElement>('.epub-scroller'),
        vertical: () => reader.vertical?.value === true,
        onChapter: (listener) =>
          effect(() => {
            void reader.book?.value;
            void reader.sectionIndex?.value;
            untracked(listener);
          }),
      }),
    [],
  );

  if (!surface) return null;
  // Placed before it is drawn; until then, under the word. A bottom edge is measured from the bottom of the layout viewport.
  const style = !placement
    ? { left: `${surface.anchor.left}px`, top: `${surface.anchor.bottom + GAP}px` }
    : {
        left: `${placement.left}px`,
        width: `${placement.width}px`,
        maxHeight: `${placement.maxHeight}px`,
        ...(placement.minHeight !== undefined && { minHeight: `${placement.minHeight}px` }),
        ...('top' in placement ? { top: `${placement.top}px` } : { bottom: `${layoutHeight() - placement.bottom}px` }),
        ...sheetStyle(placement, sheetHeight, pose),
      };

  // The handle and the close button sit in the corner (style.css places them); in the accessibility tree and
  // the Tab order they follow the header, so that the word or the phrase is the first thing read.
  const handle = (
    <>
      {placement?.sheet && placement.large !== undefined && (
        // A tap, Enter or Space switches between the two heights; the arrow keys choose one.
        <button
          type="button"
          class="hl-popup-handle"
          aria-label={popup ? 'Expand definition' : 'Expand phrase'}
          aria-expanded={lowFits ? sheetHeight !== 'low' : sheetHeight === 'large'}
          onPointerDown={() => (handlePressed.current = true)}
          onClick={(event) => {
            // A finger lifted over the handle after a long press that opened the sheet under it is no tap on the handle:
            // only a press that began on it (or Enter or Space, a click with no pointer) switches the height.
            const pressedHere = handlePressed.current || event.detail === 0;
            handlePressed.current = false;
            if (pressedHere && performance.now() - dragged.current > CLICK_AFTER_DRAG_MS) settleSheet(handleTap(sheetHeight, lowFits));
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            // Not passed on to the shortcuts, which close the popup on any other key.
            event.preventDefault();
            event.stopPropagation();
            const to = heightBeside(sheetHeight, event.key === 'ArrowUp' ? 1 : -1, lowFits);
            if (to !== sheetHeight) settleSheet(to);
          }}
        />
      )}
    </>
  );
  const corner = (
    <>
      {handle}
      <button type="button" class="hl-popup-icon hl-popup-close" aria-label={popup ? 'Close definition' : 'Close phrase'} onClick={close}>
        <Icon name="close" />
      </button>
    </>
  );
  // A word's panel has Close in its bottom band (story R5): only the handle stays in the corner.
  // The dialog is named by the word or the phrase as shown (in the book's language), after a fixed part in English.
  return (
    <div
      ref={element}
      class={['hl-popup', placement?.sheet && 'hl-popup-sheet', placement?.sheet && sheetHeight === 'large' && 'hl-popup-sheet-large', placement?.side && 'hl-popup-side', placement?.side && sideOnLeft.current === surface.anchor && 'hl-popup-side-left', placement?.sheet && 'top' in placement && 'hl-popup-sheet-top', placement?.cramped && 'hl-popup-cramped', messageBelow && 'word-panel-message-below', noting && 'hl-popup-noting', placement?.overKeyboard && 'word-panel-over-keyboard', lowShown && 'word-panel-low-sheet', fixPicked && 'word-panel-fixing', pose && 'hl-popup-dragged', !noting && 'word-panel'].filter(Boolean).join(' ')}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={`${POPUP_KIND_ID} ${POPUP_NAME_ID}`}
      style={style}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
    >
      <span id={POPUP_KIND_ID} hidden>
        {popup ? 'Definition of' : 'Phrase:'}
      </span>
      {!noting && <PanelMessage />}
      {!noting && <PanelTopRow edge={wordModeNote.value ? edgeText(wordModeNote.value) : null} />}
      {noting ? (
        <NoteView
          corner={corner}
          title={popup ? (popup.printed ?? popup.context?.printed.trim() ?? popup.word) : (phrase?.saved?.text ?? phrase?.text ?? '')}
          note={popup ? wordNote(popup.word) : phrase ? phraseNote(phrase) : null}
          bodyRef={body}
          onResize={settle}
          discard={discardNote}
          onBack={() => openNote(false, true)}
          onDone={() => openNote(false)}
        />
      ) : !popup ? (
        <PhraseSheet
          corner={handle}
          phrase={phrase!}
          onResize={settle}
          bodyRef={body}
          low={lowShown ? { onOpen: () => performance.now() - dragged.current > CLICK_AFTER_DRAG_MS && settleSheet('default') } : null}
        />
      ) : lowShown ? (
        // The low sheet (LP1): the one line, the state line, the levels and ‹ Close ›; the whole panel is a pull away.
        <PopupLayout
          head={null}
          corner={handle}
          bodyRef={body}
          controls={<PanelControls word={popup.word} marks={wordMarks(popup.word)} firstTab="Context" low />}
        >
          <WordPanelBody
            popup={popup}
            result={result}
            waiting={{ slow, keep: keepWaiting, stop: () => stopWaiting(popup) }}
            onResize={settle}
            low={{
              covered: (recall.value?.word === popup.word && recall.value.anchor === popup.anchor && !recall.value.shown) || (definitionShown.value === 'tap' && tappedFor !== popup.anchor),
              onShow: () => {
                setTappedFor(popup.anchor);
                if (recall.value?.anchor === popup.anchor) showRecalled();
              },
              onOpen: () => {
                if (performance.now() - dragged.current > CLICK_AFTER_DRAG_MS) settleSheet('default');
              },
            }}
          />
        </PopupLayout>
      ) : (
        <PopupLayout
          head={
            <PanelHead
              heading={
                <>
                  <PhraseBack />
                  <Heading popup={popup} phonetic={headPhonetic(popup, result)} />
                </>
              }
              say={popup.printed ?? popup.context?.printed.trim() ?? popup.word}
              lang={language.value}
              wordClass={headClass(popup, result)}
            />
          }
          corner={handle}
          bodyRef={body}
          controls={<PanelControls word={popup.word} marks={wordMarks(popup.word)} firstTab={recall.value?.word === popup.word && recall.value.anchor === popup.anchor ? 'Test' : 'Context'} />}
        >
          <WordPanelBody popup={popup} result={result} waiting={{ slow, keep: keepWaiting, stop: () => stopWaiting(popup) }} onResize={settle} card={!placement?.sheet} />
        </PopupLayout>
      )}
      {/* The sheet's own live region, there while the sheet is: the state line, and for a word when its lookup has
          finished (empty while it runs, so that opening says nothing extra); for a phrase, its translation's progress. */}
      <LiveRegion text={noting ? null : popup ? wordSaid(result, slow) : phraseSaid(phrase!)} />
    </div>
  );
}

/** The header's word class and dictionary form, for the meaning Here shows. */
function headClass(popup: DefinitionPopupState, result: LookupResult | null): string {
  const span = pressedWordSpan();
  const { senses, here } = panelSenses(popup, result, span ? (sentenceWindow(span, language.value)?.sentence ?? null) : null);
  const shown = wordClass(entryOf(result), popup.lookup ?? popup.word, senses[here] ?? null);
  return popup.printed === undefined ? shown : shown.split(' · ')[0]!;
}

/**
 * Another sentence on the page with the same word, for Recall when the word was not met before elsewhere: the
 * nearest one before it, else the nearest after; null when the word is only in its own sentence.
 */
function otherSentenceOnPage(span: HTMLElement, lang: string): SentenceWindow | null {
  const root = span.getRootNode() as ParentNode;
  const own = new Set(sentenceAround(span, lang)?.spans ?? [span]);
  const same = [...root.querySelectorAll<HTMLElement>('.hl-word')].filter((s) => s.dataset.word === span.dataset.word && !own.has(s));
  const before = same.filter((s) => s.compareDocumentPosition(span) & Node.DOCUMENT_POSITION_FOLLOWING);
  const other = before.at(-1) ?? same[0];
  return other ? sentenceWindow(other, lang) : null;
}

/** "Another form of your phrase …?" for a word in a near match of a saved phrase, else nothing. */
function likeAround(span: HTMLElement | null) {
  const match = span ? partialAround(span) : null;
  return match ? <LikePhrase match={match} /> : null;
}

/** Whether the word in focus takes a level: not a name or a grammar word, and still on the page. */
function wordMarks(word: string): boolean {
  const span = pressedWordSpan();
  return span !== null && span.dataset.word === word && isVocabularySpan(span);
}

/**
 * The word's meanings and the one Here shows (F1): the reader's own pick; else the one the sentence's translation
 * fits, once the sentence is translated on this device; else the dictionary's first.
 */
function panelSenses(popup: DefinitionPopupState, result: LookupResult | null, sentence: string | null): { senses: Sense[]; here: number } {
  const lang = language.value;
  const entry = entryOf(result);
  const senses = [...wordSenses(entry, popup.gloss), ...(entry ? [] : partSenses(popup.partEntries ?? []))];
  const picked = pickedSense(lang, popup.word);
  if (picked === null && sentence && senses.length > 1) {
    const to = targetLanguage(lang);
    const translation = knownTranslation(sentence, lang, to);
    const fitted = translation === null ? -1 : senseFittingTranslation(senses.map((sense) => sense.text), translation, to);
    if (fitted >= 0) return { senses, here: fitted };
  }
  return { senses, here: hereIndex(senses, picked) };
}

/**
 * Translate the word's sentence in the background where this device can without a download or a question, so that
 * Here can show the meaning that fits it (F1).
 */
function useTranslationAhead(sentence: string | null, from: string): void {
  useEffect(() => {
    if (!sentence) return;
    const to = targetLanguage(from);
    if (knownTranslation(sentence, from, to) !== null) return;
    let live = true;
    void translationSupport(from, to)
      .then((support) => (live && support === 'ready' ? translate(sentence, from, to) : null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sentence, from]);
}

/**
 * A word with no dictionary entry, read off the on-device translation of its sentence with the word and without it
 * (F1); only where this device translates without a download or a question. Null until then, or when it cannot.
 */
function useWordByTranslation(span: HTMLElement | null, from: string): string | null {
  const parts = span ? sentenceParts(span, from) : null;
  const key = parts ? `${from}\n${parts.sentence}\n${parts.word}` : null;
  const [found, setFound] = useState<{ key: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!parts || !key) return;
    let live = true;
    const to = targetLanguage(from);
    void (async () => {
      if ((await translationSupport(from, to)) !== 'ready') return;
      const [whole, without] = await Promise.all([translate(parts.sentence, from, to), translate(sentenceWithout(parts.before, parts.after), from, to)]);
      if (live) setFound({ key, text: wordFromTranslations(whole, without) });
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return found && found.key === key ? found.text : null;
}

/**
 * What the word's line offers about names (NM2, NM3, NM5), and the dashed outline on the page around a guessed name of
 * several words while it is offered. Null while `result` is null: the line is not shown.
 */
function useLineName(popup: DefinitionPopupState, span: HTMLElement | null, result: LookupResult | null, hasSenses: boolean): LowName | null {
  const lang = language.value;
  const context = popup.context;
  const shown = result !== null && context !== undefined;
  const taken = shown && (storedName(lang, context.printed, popup.word) !== null || isNotForMe(lang, popup.word));
  const guess = shown && !taken ? guessName(span, lang, hasSenses || definitionFound(result)) : null;
  const run = guess?.kind === 'run' ? guess : null;
  useEffect(() => {
    if (!run) return;
    drawGuessOutline(run.first, run.last);
    return clearGuessOutline;
  }, [run?.first, run?.last]);
  if (taken) return { kind: 'name', onTakeBack: toggleName };
  if (run) return { kind: 'run', text: run.text, onName: () => nameWholeRun(run.text) };
  return guess ? { kind: 'word', onName: toggleName } : null;
}

/** The panel's body: the view of the tab picked (stories R6 and R8). */
function WordPanelBody(props: {
  popup: DefinitionPopupState;
  result: LookupResult | null;
  waiting: Waiting;
  onResize(): void;
  /** The low sheet's one line in place of a tab (LP2): whether its definition is covered, and what its taps do. */
  low?: { covered: boolean; onShow(): void; onOpen(): void };
  /** The card at the word, wider than a phone (NM6): Here starts with the name its line offers. */
  card?: boolean;
}) {
  const { popup, result, waiting, onResize, low, card = false } = props;
  const lang = language.value;
  const entry = entryOf(result);
  const span = pressedWordSpan();
  const shownWindow = span ? sentenceWindow(span, lang) : null;
  useTranslationAhead(shownWindow?.sentence ?? null, lang);
  const { senses, here } = panelSenses(popup, result, shownWindow?.sentence ?? null);
  const machine = useWordByTranslation(result !== null && !result.ok && result.reason === 'not-found' && senses.length === 0 ? span : null, lang);
  const printed = popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  const name = useLineName(popup, span, low || card ? result : null, senses.length > 0);
  if (low) {
    const sense = senses[here] ?? null;
    // A word with a capital that looks like a name keeps Name in the line, even with two dictionary forms (Rosa
    // mid-sentence: rosa, roso): its capital says more (Ane, 6 Dec); its forms stay in the Fix tab. A word in lower
    // case keeps its forms there instead.
    // A single guessed name's Ignore is beside the levels now (R18 Q7): it leaves the line to the forms.
    const nameFirst = name !== null && name.kind !== 'word';
    const forms = nameFirst ? null : lineForms(popup, entry);
    return (
      <LowLine
        word={printed}
        lang={lang}
        facts={lowFacts(popup, result, sense)}
        result={result}
        sense={sense}
        machine={machine}
        covered={low.covered}
        onShow={low.onShow}
        onOpen={low.onOpen}
        name={forms ? null : name}
        forms={forms}
      />
    );
  }
  switch (wordTab.value) {
    case 'meanings':
      return (
        <MeaningsView
          word={popup.word}
          entry={entry}
          senses={senses}
          here={here}
          glossSource={popup.glossSource}
          note={!entry && popup.partEntries?.length ? `No dictionary entry for “${printed}” as a whole. Here are its parts:` : undefined}
        />
      );
    case 'forms':
      return (
        <FormsView word={popup.word} printed={printed} entry={entry} />
      );
    case 'fix':
      return <FixTab key={`${popup.anchor.left},${popup.anchor.top}`} popup={popup} entry={entry} senseCount={senses.length} />;
    case 'note':
      return <NoteTab key={popup.word} word={popup.word} printed={printed} />;
    default: {
      const covered = recall.value;
      if (covered && covered.word === popup.word && covered.anchor === popup.anchor && !covered.shown) {
        return <RecallView word={popup.word} printed={printed} lastSeen={popup.lastSeen ?? null} onPage={span ? otherSentenceOnPage(span, lang) : null} book={reader.book.value?.title ?? ''} />;
      }
      // The card's name line (NM6), for a whole name of several words: a single word's Ignore is beside the levels.
      const offer = card && name?.kind === 'run' ? name : null;
      return (
        <>
          {offer && <CardNameLine name={offer} lang={lang} />}
          <HereView
            key={`${popup.anchor.left},${popup.anchor.top}`}
            word={printed}
            result={result}
            sense={senses[here] ?? null}
            index={here}
            window={shownWindow}
            waiting={waiting}
            like={likeAround(span)}
            machine={machine}
            marked={markedLine(lang, popup.word)}
            onResize={onResize}
          />
        </>
      );
    }
  }
}

/**
 * The line's choice of dictionary form (story FX5): when the app knows exactly two for the word, each short enough to
 * sit at the line's end. Picking one applies it here only, between the word's two neighbours.
 */
function lineForms(popup: DefinitionPopupState, entry: DictionaryEntry | null): LowForms | null {
  const context = popup.context;
  if (!context) return null;
  const lang = language.value;
  const printed = context.printed.trim();
  const choices = formChoices(lang, popup.word, printed, entry);
  if (!choices || choices.offered.length !== 2 || choices.offered.some((form) => Array.from(form).length > LINE_FORM_CHARS)) return null;
  const plain = normalizeWord(printed, lang);
  const at = [context.previous?.printed ?? '', context.next?.printed ?? ''] as const;
  return { ...choices, onPick: (form) => keepWordAfter(() => setDictionaryForm(lang, printed, form, { itself: form === plain, at })) };
}

/** The room above a word or phrase for its start dot (a 12 px knob above the outline, end-handles.ts). */
const END_DOT_ROOM_PX = 14;

/** How long after a drag of the sheet the word is checked to be clear of the book's bar, when no scroll ends before. */
const REVEAL_AFTER_DRAG_MS = 700;

/** The longest dictionary form the low line offers at its end (FX5), in characters. */
const LINE_FORM_CHARS = 9;

/** The card's line about a word that looks like a name (NM6): the whole name when it has several words, and its button with key I. */
function CardNameLine({ name, lang }: { name: Exclude<LowName, { kind: 'name' }>; lang: string }) {
  return (
    <div class="word-panel-name-line">
      {name.kind === 'run' && (
        <span class="word-panel-name-line-run book-lang" lang={lang} dir="auto">
          {name.text}
        </span>
      )}
      {/* Worded as the phone's line says it. */}
      <span class="word-panel-name-line-says">a name?</span>
      <button type="button" class="panel-button word-panel-name-line-button" aria-keyshortcuts="I" onClick={name.onName}>
        {name.kind === 'run' ? 'Ignore all of it' : 'Ignore'}
        <kbd class="key-chip" aria-hidden="true">
          I
        </kbd>
      </button>
    </div>
  );
}

/**
 * What the low line says about the word before its definition (LP2): the reading of a Japanese or Chinese word, and
 * the dictionary form when it is not the word as printed (Spanish vivía: vivir), with that form's reading.
 */
function lowFacts(popup: DefinitionPopupState, result: LookupResult | null, sense: Sense | null): string[] {
  const inflected = popup.printed !== undefined;
  const base = inflected ? popup.word : shownLemma(entryOf(result), popup.lookup ?? popup.word, sense);
  return [popup.reading, base, inflected ? popup.wordReading : undefined].filter((fact): fact is string => !!fact);
}

/** What the header says at a chapter's edge (story Q11): "End of chapter II". Placeholder text, for the writer. */
function edgeText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  const label = reader.partLabel.value;
  // A short label is a number ("II", "3"); a chapter's title is too long for the header's end.
  const which = label && label.length <= 6 ? `${noun} ${label}` : `this ${noun}`;
  switch (note) {
    case 'last':
      return `End of ${which}`;
    case 'first':
      return `Start of ${which}`;
    case 'book-end':
      return 'End of the book';
    case 'book-start':
      return 'Start of the book';
  }
}

/** What a word's sheet says: the step at a chapter's edge, the undo offer, else how the lookup ended. */
function wordSaid(result: LookupResult | null, slow: boolean): string | null {
  const offer = popupUndo.value;
  return wordModeNote.value ? stepText(wordModeNote.value) : offer && !offer.quiet ? offer.message : result ? lookupOutcome(result) : slow ? SLOW_MESSAGE : null;
}

/** What a phrase's sheet says: the step at a chapter's edge, the undo offer (unless the level it follows was said already), the translation's progress, why the phrase was cut short. */
function phraseSaid(phrase: Phrase): string | null {
  const offer = popupUndo.value;
  const step = !phrase.saved && wordModeNote.value ? stepText(wordModeNote.value) : null;
  return step ?? (offer && !offer.quiet ? offer.message : null) ?? (sheetSaid.value || null) ?? (phrase.limit ? limitText(phrase.limit) : null);
}

/** The entry's pronunciation, shown in the heading when the entry is the heading's word. */
function headPhonetic(popup: DefinitionPopupState, result: LookupResult | null): string {
  if (!result?.ok) return '';
  return result.entry.word === (popup.lookup ?? popup.word) ? result.entry.phonetic : '';
}

/** After this long without an answer the popup says the dictionary is slow, and offers to keep waiting or stop. */
const SLOW_MS = 5000;
/** Placeholder text, for the writer. */
const SLOW_MESSAGE = 'The dictionary is taking a while to answer.';
/** Said once per offline period, as a notice. Placeholder text, for the writer. */
export const OFFLINE_MESSAGE =
  'You are offline. You can still read, mark words, see definitions you already looked up, and practise saved words.';

/** A word's note and how to store a new one; a note removed (saved empty) offers its undo in the state line. */
function wordNote(word: string): { text: string | null; save(text: string): void } {
  const lang = language.value;
  notesVersion.value;
  return {
    text: notes.get(lang, word),
    save: (text) =>
      void notes.set(lang, word, text).then((before) => {
        if (before && !text.trim()) offerUndo('Note removed', () => notes.set(lang, word, before));
      }),
  };
}

/**
 * The note view, in place of the popup's body and controls: a header with the
 * way back and the word or phrase, then the field with Save and Cancel
 * (NoteEditor). Back and Cancel throw the draft away; Save keeps it.
 */
function NoteView({
  corner,
  title,
  note,
  bodyRef,
  onResize,
  discard,
  onBack,
  onDone,
}: {
  corner: ComponentChildren;
  title: string;
  note: { text: string | null; save(text: string): void } | null;
  bodyRef: Ref<HTMLDivElement>;
  onResize(): void;
  discard: { current: boolean };
  onBack(): void;
  onDone(): void;
}) {
  // Writing a note is one step in: the phone's back goes back to the word (round E, CF8).
  useBackCloses(true, onBack);
  return (
    <>
      <div class="hl-popup-head">
        <div id={POPUP_NAME_ID} class="hl-popup-title hl-note-title" lang={language.value} dir="auto">
          {title}
        </div>
      </div>
      {corner}
      <div ref={bodyRef} class="hl-popup-body">
        {note && <NoteEditor text={note.text} onSave={note.save} onDone={onDone} onResize={onResize} discard={discard} />}
      </div>
      {/* "‹ casa" back to the word, beside Close, where ‹ Close › was (round E, CF3); no ‹ at the top left. */}
      <div class="hl-popup-controls">
        <div class="hl-popup-moves panel-nav panel-nav-step" role="group" aria-label="Back or close">
          <button type="button" class="panel-nav-back" aria-label={`Back to ${title}`} onClick={onBack}>
            <Icon name="chevron-left" size={18} />
            <span class="panel-nav-back-label" lang={language.value} dir="auto">
              {title}
            </span>
          </button>
          <button type="button" class="panel-nav-close" onClick={closePopup}>
            Close
          </button>
        </div>
      </div>
    </>
  );
}

/** The cached entry of the popup's word, if this session has it in memory (see peekDefinition). */
function peekedResult(popup: DefinitionPopupState): LookupResult | null {
  const entry = peekDefinition(language.value, popup.lookup ?? popup.word);
  return entry ? { ok: true, entry } : null;
}

/** Stop waiting for a slow lookup: the popup says it took too long and offers Try again; a late answer is still cached. */
function stopWaiting(popup: DefinitionPopupState): void {
  if (definition.value === popup) definition.value = { ...popup, result: { ok: false, reason: 'timeout' } };
}

/**
 * One notice when the dictionary cannot be reached, saying what still works;
 * not again until the connection has come back, and taken away when it does.
 * Each failed lookup still says so in its own popup.
 */
function useOfflineNotice(): void {
  useEffect(() => {
    let said = false;
    return onNetworkChange((online) => {
      if (!online) {
        if (!said) showNotice(OFFLINE_MESSAGE);
        said = true;
        return;
      }
      said = false;
      for (const toast of toasts.value) if (toast.message === OFFLINE_MESSAGE) dismissToast(toast);
    });
  }, []);
}

/**
 * The sheet's height: low, as tall as its content; at the default height a word's sheet's own height
 * (rest), and a phrase's as tall as its content (up to the placement's
 * maxHeight); at the large height that height; under the finger
 * the dragged height, pushed down by `shift` below the default height.
 */
function sheetStyle(
  placement: Placement & { sheet: boolean; large?: number; rest?: number },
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

/** Whether two flat records hold the same values under the same keys. */
function sameFields(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => Object.is(left[key], right[key]));
}

/** Write a style object as sheetStyle gives it (camel-case properties) onto an element. */
function writeStyle(element: HTMLElement, style: Record<string, string>): void {
  for (const [property, value] of Object.entries(style)) element.style[property as 'height' | 'maxHeight' | 'transform'] = value;
}

/** What the popup says at the end of a chapter or of the book (word-mode.ts). Placeholder text, for the writer. */
function stepText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  switch (note) {
    case 'last':
      return `End of this ${noun}. Press Next again to go to the next ${noun}.`;
    case 'first':
      return `Start of this ${noun}. Press again to go back to the previous ${noun}.`;
    case 'book-end':
      return 'This is the last word in this book.';
    case 'book-start':
      return 'This is the first word in this book.';
  }
}

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  return result.ok ? 'Definition loaded.' : 'No definition found.';
}

/**
 * The popup's heading, the word as printed: "casa", with the entry's
 * pronunciation when the entry is this word; or
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà"; one that is the same as the word is not repeated.
 */
function Heading({ popup, phonetic }: { popup: DefinitionPopupState; phonetic: string }) {
  // As printed: "Tomás", not the saved "tomás".
  const shown = popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  // Read so a level just set shows on the heading at once.
  void vocabularyVersion.value;
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    // Aligned and run by the word's language (right to left for Arabic); in the book's face, wearing its level's mark,
    // as on the page, a practice card and the word list.
    <div class="hl-popup-word book-lang" lang={language.value} dir="auto">
      <LevelMark level={vocabulary.level(language.value, popup.word)}>
        <span id={POPUP_NAME_ID}>{shown}</span>
      </LevelMark>
      {phonetic && popup.printed === undefined && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
      {popup.lookup && popup.lookup !== shown && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· <Reading text={popup.reading} /></span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">{formArrow(language.value)} {popup.word}</span>
          {popup.wordReading && <> <span class="hl-popup-phonetic">· <Reading text={popup.wordReading} /></span></>}
          {phonetic && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
        </>
      )}
    </div>
  );
}
