import { effect, untracked } from '@preact/signals';
import { Reading } from './Reading';
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { startFetchAhead } from '../../dictionary/fetch-ahead-page';
import { onNetworkChange } from '../../dictionary/network';
import { getDictionarySetting } from '../../dictionary/settings';
import { partOfSpeechLabel, wiktionaryPageUrl } from '../../dictionary/wiktionary';
import { UNKNOWN, type Definition, type DictionaryEntry, type LookupResult } from '../../types';
import { isVocabularySpan } from '../../reader/highlighter';
import { vocabulary } from '../../vocab/vocabulary';
import { entryForms, forms } from '../../phrases/forms';
import { normalizeWord } from '../../text/tokenizer';
import { formArrow } from '../../text/script';
import { setDictionaryForm } from '../corrections';
import { pressedWordRect, pressedWordScroller, pressedWordSpan, reader, retryDefinition, scrollerOf } from '../actions';
import { lastInput } from '../input-modality';
import type { Encounter } from '../encounters';
import { definition, dismissToast, language, showLastSeen, showNotice, toasts, type DefinitionPopup as DefinitionPopupState } from '../state';
import { keepWordAfter, markWith, moveAfterMark, onPhraseSheet, stepWord, stopAtKnown, takeSentence, toggleName, wordModeNote, type WordModeNote } from '../word-mode';
import { offerUndo, popupUndo } from '../popup-undo';
import { sectionNoun } from '../../reader/reader';
import { Icon } from './Icon';
import { FixView, NameLink, nameLabel, offersNameOnMiss } from './WordFix';
import { PopupMenu, type PopupMenuItem } from './PopupMenu';
import { StateLine } from './StateLine';
import { LiveRegion } from './LiveRegion';
import { sheetSaid } from '../announce';
import { POPUP_KIND_ID, POPUP_NAME_ID } from './popup-ids';
import { StatusChoice } from './StatusChoice';
import { LevelMark } from './LevelMark';
import { limitText, PhraseBack, PhraseSheet, phraseNote } from './PhraseSheet';
import { PopupLayout } from './PopupLayout';
import { endHandleAt } from '../../phrases/end-handles';
import { NoteEditor, NoteShown } from './NoteField';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { LikePhrase } from './LikePhrase';
import { partialAround } from '../../phrases/chunks';
import { chunksDrawn } from '../../phrases/recognise';
import { closePopup, phraseRect, shownPhrase, type Phrase } from '../../phrases/selection';

/** The space between the popup and the word, the bars and the screen's edges. */
const GAP = 8;
/** Below this window width the popup is a sheet at the bottom of the screen. */
const SHEET_BELOW_WIDTH = 600;
/** The sheet's share of the visible height, and the least it keeps when it must stay clear of a word it cannot move. */
const SHEET_SHARE = 0.5;
const SHEET_LEAST_SHARE = 0.3;
/** The sheet's large height, as a share of the visible height. */
const SHEET_LARGE_SHARE = 0.9;
/** A release faster than this, in px per ms, is a flick. */
const FLICK_SPEED = 0.5;
/** A press on the handle that moves less than this is a tap. */
const DRAG_SLOP = 6;
/** How long the sheet takes to settle at a height, or to leave. */
const SETTLE_MS = 200;
/** A sideways swipe on the handle longer than this, and mostly sideways, steps to the next or previous word. */
const SWIPE_PX = 48;
/** A click on the handle this soon after a drag ended is the drag's own click. */
const CLICK_AFTER_DRAG_MS = 400;
const CARD_WIDTH = 360;
/** The card's share of the visible height. */
const CARD_SHARE = 0.6;
/** How far the pressed word's outline reaches beyond the word (2 px away, 2 px wide; book-words.css): the card's gap is measured from it. */
const OUTLINE_REACH = 4;
/** How long after a press of the card's Previous, Next or a level the step it leads to keeps the card's place (a level waits for the word to be saved). */
const KEEP_CARD_MS = 2000;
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
const SHEET_BODY = 96;
/** How many definitions of each part of a compound are shown. */
const PART_DEFINITIONS = 3;
/** How many form-of lines ("plural of casa") are shown before "N more forms". */
const SHOWN_FORMS = 2;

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

/** The sheet's large height: up to 90 % of the visible height, below the top bar, and never less than the default height `rest`. */
export function largeSheetHeight(room: Box, area: Box, rest: number): number {
  return Math.max(rest, Math.min(SHEET_LARGE_SHARE * (area.bottom - area.top), room.bottom - room.top - GAP));
}

/** The sheet's two heights: as tall as its content up to half the visible height, or large. */
export type SheetHeight = 'default' | 'large';

/**
 * Where the sheet goes when the finger dragging it lifts. `from`: the height
 * the drag started at; `shown`: how much of the sheet is on screen at the
 * release; `velocity`: in px per ms, downwards positive; `rest` and `large`:
 * the two heights. A flick up goes to the large height. Shown less than two
 * thirds of the default height, the sheet closes. A flick down goes one height
 * down: from the large height to the default, from the default to closed.
 * Otherwise the nearer height wins, with the middle between them as the border.
 */
export function sheetRelease(drag: { from: SheetHeight; shown: number; velocity: number; rest: number; large: number }): SheetHeight | 'closed' {
  const { from, shown, velocity, rest, large } = drag;
  if (velocity < -FLICK_SPEED) return 'large';
  if (shown < (2 / 3) * rest) return 'closed';
  if (velocity > FLICK_SPEED) return from === 'large' ? 'default' : 'closed';
  return shown > (rest + large) / 2 ? 'large' : 'default';
}

/**
 * The card on a wider screen, inside `room` (the visible area less the bars)
 * and never over the word, 8 px from the word's outline. The side follows
 * from the room around the word, not the content's height, so the card stays
 * put while its content arrives: below, if the room there takes the card at
 * its largest or is more than above; else above. Below, its top
 * edge stays under the word; above, its bottom edge stays over it, so that
 * growing ("Fix this word") takes it away from the word. Beside a column of
 * vertical text, on the right if it fits there (the text already read), else
 * on the left. At most 60 % of the visible height; the body scrolls.
 *
 * `least` is the height of the parts that do not scroll with a little of the
 * body (the word, its levels). Where neither above nor below the word has that
 * much room (a phone on its side), the card goes beside the word, as for
 * vertical text, and may take the room's whole height, so that the levels
 * show without scrolling the card.
 */
export function placeCard(pressed: Box, room: Box, area: Box, height: number, vertical = false, least = 0): Placement {
  const word = { left: pressed.left - OUTLINE_REACH, top: pressed.top - OUTLINE_REACH, right: pressed.right + OUTLINE_REACH, bottom: pressed.bottom + OUTLINE_REACH };
  const cap = CARD_SHARE * (area.bottom - area.top);
  const width = Math.max(0, Math.min(CARD_WIDTH, room.right - room.left - 2 * GAP));
  const roomBelow = room.bottom - GAP - (word.bottom + GAP);
  const roomAbove = word.top - GAP - (room.top + GAP);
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
      return { left: right ? word.right + GAP : word.left - GAP - sideWidth, top, width: sideWidth, maxHeight };
    }
  }
  // Lined up with the word itself, not its outline.
  const left = Math.max(room.left + GAP, Math.min(pressed.left, room.right - GAP - width));
  const below = roomBelow >= cap || roomBelow >= roomAbove;
  const maxHeight = Math.max(0, Math.min(cap, below ? roomBelow : roomAbove));
  return below ? { left, width, maxHeight, top: word.bottom + GAP } : { left, width, maxHeight, bottom: word.top - GAP };
}

/** Closes the definition, or the phrase's sheet shown in its place. */
const close = closePopup;

/** The part of the page on screen: smaller than the window while a phone's keyboard is open, or zoomed in. */
function visibleArea(): Box {
  const view = window.visualViewport;
  if (view) return { left: view.offsetLeft, top: view.offsetTop, right: view.offsetLeft + view.width, bottom: view.offsetTop + view.height };
  return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
}

/**
 * The visible area less the book's name above the page and the footline below it. A phone's sheet lies over the
 * footline (the locked mockups), so only the name counts for it; a card keeps clear of both.
 */
function roomBetweenBars(area: Box): Box {
  let { top, bottom } = area;
  const middle = (area.top + area.bottom) / 2;
  for (const bar of document.querySelectorAll(asSheet() ? '.running-head-title' : '.running-head-title, #footline .footline-row')) {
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
 * The sheet's height that shows the body down to the lower edge of its part
 * marked SHEET_WHOLE_ATTRIBUTE, given the height of the parts that do not
 * scroll (`fixed`, the body's padding included); 0 when nothing is marked.
 */
function wholeHeight(inner: HTMLElement, fixed: number): number {
  const part = inner.querySelector<HTMLElement>(`[${SHEET_WHOLE_ATTRIBUTE}]`);
  if (!part) return 0;
  const style = getComputedStyle(inner);
  const top = inner.getBoundingClientRect().top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0);
  const below = part.getBoundingClientRect().bottom + parseFloat(getComputedStyle(part).marginBottom || '0') - top + inner.scrollTop;
  return Math.ceil(fixed + below);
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
  const [placement, setPlacement] = useState<(Placement & { sheet: boolean; large?: number; rest?: number; cramped?: boolean; minHeight?: number }) | null>(null);
  /** The sheet's height, for the word it was chosen for: back to the default for another word. */
  const [sized, setSized] = useState<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  const sheetHeight: SheetHeight = surface && sized?.anchor === surface.anchor ? sized.height : 'default';
  /** The sheet under the finger: its height, and how far it is pushed down below the default height. */
  const [pose, setPose] = useState<{ height: number; shift: number } | null>(null);
  /** The pose a change of height starts from, animated to the new height once drawn. */
  const settleFrom = useRef<{ height: number; shift: number } | null>(null);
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
  /** The height of the parts that do not scroll when last seen, to place the sheet again when it changes. */
  const fixedSeen = useRef(0);
  /** The note view (NoteField.tsx), open for the word or phrase whose box this is, in place of the body. */
  const [noteFor, setNoteFor] = useState<DOMRect | null>(null);
  const noting = surface !== null && noteFor === surface.anchor;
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
    const keep = keptCard.current;
    if (!sheet && keep?.anchor === surface.anchor) {
      const { box, cramped } = keep;
      return setPlacement({ left: box.left, width: box.width, top: box.top, maxHeight: box.height, minHeight: box.height, sheet, cramped });
    }
    if (sheet && noting) {
      // Writing a note: the sheet stands on the bottom of the visible area (on a phone's keyboard, when it is open),
      // as tall as the note view, up to the whole room; no handle, no second height.
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, room.bottom - room.top - GAP), sheet, cramped: false });
    }
    if (sheet) {
      const placed = placeSheet(room, area, ownScroll.current ? null : word, surface.vertical);
      // The sheet grows beyond its usual height for the parts that do not scroll and three lines of the body, up to SHEET_GROW_SHARE.
      const grow = Math.min(least, growShare() * (area.bottom - area.top), room.bottom - room.top - GAP);
      let maxHeight = 'top' in placed ? placed.maxHeight : Math.max(placed.maxHeight, grow);
      // A part of the body that must be whole at the default height (the phrase sheet's download question, with its
      // buttons): the sheet grows down to its lower edge, up to the room there is.
      if (!('top' in placed)) maxHeight = Math.max(maxHeight, Math.min(wholeHeight(inner, fixed), room.bottom - room.top - GAP));
      // At the top of the room (a word low in a column of vertical text) the sheet has one height, its content's, and no handle.
      if ('top' in placed) return setPlacement({ ...placed, sheet, cramped: maxHeight < least });
      // A word's sheet has one height at the default height, not its content's: see SHEET_BODY. A phrase's follows its words.
      // Nor the header's, which can take a second line once the entry names the word's pronunciation. While the sheet stays open it does not
      // shrink either (a name has no level row): what is under the finger stays there from word to word.
      const head = el.querySelector<HTMLElement>(':scope > .hl-popup-head');
      const headExtra = head ? Math.max(0, head.getBoundingClientRect().height - (parseFloat(getComputedStyle(head).minHeight) || 0)) : 0;
      let usual = fixed - stateHeight(el) - headExtra + sheetBody();
      // A saved note: the sheet grows by what the note's first NOTE_LINES lines need, so that its text shows without
      // scrolling under a usual entry (within SHEET_GROW_SHARE; a longer note shows those lines, then the fade).
      const note = popup ? noteRoom(inner) : null;
      if (note) {
        const grown = Math.min(usual + note.need, fixed + note.bottom, growShare() * (area.bottom - area.top), room.bottom - room.top - GAP);
        usual = Math.max(usual, grown);
        maxHeight = Math.max(maxHeight, grown);
      }
      const rest = popup ? Math.min(maxHeight, Math.max(restFloor.current, usual, least)) : undefined;
      if (rest !== undefined) restFloor.current = rest;
      setPlacement({ ...placed, maxHeight, sheet, cramped: maxHeight < least, large: largeSheetHeight(room, area, maxHeight), ...(rest !== undefined && { rest }) });
    } else {
      const placed = placeCard(word, room, area, needed, surface.vertical, least);
      setPlacement({ ...placed, sheet, cramped: placed.maxHeight < least });
    }
  };

  /** On a phone, scroll the word into the visible part above the sheet, if the sheet would cover it. */
  const reveal = () => {
    const scroller = liveScroller();
    const word = liveRect();
    if (!surface || !asSheet() || !scroller || !word) return;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    // The sheet's height as last drawn, when it is taller than its usual share (it grows for its controls).
    const sheetTop = room.bottom - Math.max(placeSheet(room, area).maxHeight, Math.min(shownHeight.current, growShare() * (area.bottom - area.top)));
    if (word.top >= room.top && word.bottom + GAP <= sheetTop) return;
    // The least that shows the word (design rule 1): its lower edge to just above the sheet, or its upper edge
    // to just below the top of the room; as far as the scroller goes.
    const wanted = word.top < room.top ? word.top - room.top - GAP : word.bottom + GAP - sheetTop;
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
    // A smooth scroll ends with scrollend; a browser without it, or a scroll cut short, by the timer.
    const timer = setTimeout(done, 1000);
    for (const name of ['scrollend', 'wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' });
  };
  /** A control that had focus and was replaced (Try again, N more forms, Fix this word) hands focus to the popup. */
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
  useLayoutEffect(keepCard, [surface?.anchor]);
  useLayoutEffect(reveal, [surface?.anchor]);
  useLayoutEffect(settle, [popup ?? phrase]);
  // Measured again once drawn as a sheet: its padding is the sheet's, which the first measure, before placing, did not have.
  useLayoutEffect(() => {
    if (placement?.sheet) place();
  }, [placement?.sheet]);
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
      if (endHandleAt(event.clientX, event.clientY, event.pointerType)) return;
      close();
    };
    // A scroll does not end the mode: the card follows its word while the word is in the room between the bars.
    let frame = 0;
    const onScroll = (event: Event) => {
      // The reader scrolling the word clear of the sheet (see reveal) places the sheet when it ends.
      if (ownScroll.current !== null && event.target === ownScroll.current) return;
      if (inside(event)) return;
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
    window.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [surface !== null]);

  // The default height, measured for drags that start at the large height; a change of height animated from where it started.
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !placement?.sheet) return;
    if (sheetHeight === 'default' && !pose && !noting) restHeight.current = shownHeight.current = el.getBoundingClientRect().height;
    const from = settleFrom.current;
    settleFrom.current = null;
    if (!from || reducedMotion() || typeof el.animate !== 'function') return;
    const to = el.getBoundingClientRect().height;
    el.animate(
      [
        { height: `${from.height}px`, maxHeight: `${from.height}px`, transform: `translateY(${from.shift}px)` },
        { height: `${to}px`, maxHeight: `${to}px`, transform: 'translateY(0)' },
      ],
      { duration: SETTLE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  });

  /** Take the sheet to a height, or close it, from how it stands now (`from`, or as drawn). */
  const settleSheet = (to: SheetHeight | 'closed', from?: { height: number; shift: number }) => {
    const el = element.current;
    if (!surface || !el) return;
    const start = from ?? { height: el.getBoundingClientRect().height, shift: 0 };
    setPose(null);
    if (to === 'closed') {
      if (reducedMotion() || typeof el.animate !== 'function') return close();
      // It slides out of the screen, then closes.
      el.animate([{ transform: `translateY(${start.shift}px)` }, { transform: `translateY(${start.height + GAP}px)` }], {
        duration: SETTLE_MS,
        easing: 'ease-in',
        fill: 'forwards',
      }).onfinish = close;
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
    /** The sheet's height when the drag started, and its default height. */
    start: number;
    rest: number;
    moved: boolean;
    /** The pointer's recent positions, for its speed at the release. */
    samples: { y: number; t: number }[];
    /** The pose last set (the state may not be drawn yet). */
    pose: { height: number; shift: number } | null;
  } | null>(null);
  /** When the last drag ended, so that the click that follows a drag on the handle does not change the height again. */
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

  const onPointerDown = (event: PointerEvent) => {
    pressedInside.current = true;
    const el = element.current;
    const target = event.target instanceof Element ? event.target : null;
    if (!el || !placement?.sheet || placement.large === undefined || !event.isPrimary || event.button !== 0) return;
    // The handle, and the header above the body or a phrase at the top of it, but not the buttons in the header.
    const handle = target?.closest('.hl-popup-handle, .hl-popup-head, .hl-popup-body > .phrase-text:first-child');
    if (!handle || (!handle.classList.contains('hl-popup-handle') && target?.closest('button, a'))) return;
    const start = el.getBoundingClientRect().height;
    const rest = sheetHeight === 'default' ? start : Math.min(restHeight.current || placement.maxHeight, placement.maxHeight);
    drag.current = { id: event.pointerId, from: sheetHeight, startX: event.clientX, startY: event.clientY, onHandle: handle.classList.contains('hl-popup-handle'), start, rest, moved: false, samples: [{ y: event.clientY, t: event.timeStamp }], pose: null };
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the drag ends with pointercancel or not at all.
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || placement?.large === undefined) return;
    const dy = event.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < DRAG_SLOP) return;
    d.moved = true;
    d.samples.push({ y: event.clientY, t: event.timeStamp });
    // The speed at the release is measured over the last tenth of a second.
    while (d.samples.length > 2 && event.timeStamp - d.samples[0]!.t > 100) d.samples.shift();
    // Up to the large height it grows; below the default height it moves down, keeping its size.
    const height = Math.min(placement.large, d.start - dy);
    d.pose = height >= d.rest ? { height, shift: 0 } : { height: d.rest, shift: d.rest - height };
    setPose(d.pose);
  };

  const onPointerEnd = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (!d.moved) {
      // A swipe along the handle, not up or down: to the next word (leftwards) or the previous one, mirrored in right-to-left text.
      const dx = event.clientX - d.startX;
      const dy = event.clientY - d.startY;
      if (event.type === 'pointerup' && d.onHandle && (popup || onPhraseSheet()) && !noting && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) {
        dragged.current = performance.now();
        const leftwards = dx < 0;
        stepWord(leftwards !== (reader.rtl.value === true) ? 1 : -1);
      }
      return;
    }
    dragged.current = performance.now();
    const shownPose = d.pose ?? { height: d.start, shift: 0 };
    if (event.type === 'pointercancel' || placement?.large === undefined) return settleSheet(d.from, shownPose);
    const first = d.samples[0]!;
    const time = event.timeStamp - first.t;
    const velocity = time > 0 ? (event.clientY - first.y) / time : 0;
    settleSheet(sheetRelease({ from: d.from, shown: shownPose.height - shownPose.shift, velocity, rest: d.rest, large: placement.large }), shownPose);
  };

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

  /** The word whose "Fix this word" is open in place of the body. */
  const [fixFor, setFixFor] = useState<DOMRect | null>(null);
  const fixing = popup !== null && fixFor === popup.anchor;
  /** Open or close "Fix this word": on a phone at the sheet's large height, and back to the default height after. */
  const openFix = (on: boolean) => {
    if (!popup) return;
    setFixFor(on ? popup.anchor : null);
    if (placement?.sheet) settleSheet(on ? 'large' : 'default');
  };
  // Focus inside the popup goes to the way back, or back to the menu's button.
  useLayoutEffect(() => {
    settle();
    if (focusInside.current) element.current?.querySelector<HTMLElement>(fixing ? '.hl-popup-back' : '.hl-popup-menu-btn')?.focus({ preventScroll: true });
  }, [fixing]);
  // Leaving the note view: focus goes back to the note's link (a word's) or the menu's button (a phrase's).
  const wasNoting = useRef(false);
  useLayoutEffect(() => {
    const left = wasNoting.current && !noting;
    wasNoting.current = noting;
    settle();
    if (left && focusInside.current) element.current?.querySelector<HTMLElement>('.hl-note-edit, .hl-note-add, .hl-popup-menu-btn')?.focus({ preventScroll: true });
  }, [noting]);
  // Escape while "Fix this word" or the note view is open goes back; captured before the shortcuts (shortcuts.ts), which would close the popup.
  useEffect(() => {
    if (!fixing && !noting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      if (fixing) openFix(false);
      else openNote(false, true);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [fixing, noting]);

  // The scrolling part starts at the top for every word and phrase, when the definition arrives after its
  // placeholder, and when "Fix this word" or the note view closes; staying on the word (marking it) keeps its place.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [surface?.anchor, result === null, fixing, noting, phrase?.viewing]);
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
    mark();
    inner.addEventListener('scroll', mark, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(mark) : null;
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
  const corner = (
    <>
      {placement?.sheet && placement.large !== undefined && (
        // A tap, Enter or Space switches between the two heights; the arrow keys choose one.
        <button
          type="button"
          class="hl-popup-handle"
          aria-label={popup ? 'Expand definition' : 'Expand phrase'}
          aria-expanded={sheetHeight === 'large'}
          onClick={() => {
            if (performance.now() - dragged.current > CLICK_AFTER_DRAG_MS) settleSheet(sheetHeight === 'large' ? 'default' : 'large');
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            // Not passed on to the shortcuts, which close the popup on any other key.
            event.preventDefault();
            event.stopPropagation();
            const to = event.key === 'ArrowUp' ? 'large' : 'default';
            if (to !== sheetHeight) settleSheet(to);
          }}
        />
      )}
      <button type="button" class="hl-popup-icon hl-popup-close" aria-label={popup ? 'Close definition' : 'Close phrase'} onClick={close}>
        <Icon name="close" />
      </button>
    </>
  );
  // The dialog is named by the word or the phrase as shown (in the book's language), after a fixed part in English.
  const named = !(popup && fixing);
  return (
    <div
      ref={element}
      class={['hl-popup', placement?.sheet && 'hl-popup-sheet', placement?.sheet && 'top' in placement && 'hl-popup-sheet-top', placement?.cramped && 'hl-popup-cramped', noting && 'hl-popup-noting'].filter(Boolean).join(' ')}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={named ? `${POPUP_KIND_ID} ${POPUP_NAME_ID}` : undefined}
      aria-label={named ? undefined : `Definition of ${popup?.printed ?? popup?.word ?? ''}`}
      style={style}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <span id={POPUP_KIND_ID} hidden>
        {popup ? 'Definition of' : 'Phrase:'}
      </span>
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
          corner={corner}
          phrase={phrase!}
          onResize={settle}
          bodyRef={body}
          // A phrase of the page: Previous and Next, as under a word, from its ends.
          moves={phrase && !phrase.saved && phrase.words.length > 0 ? <WordMoves /> : null}
          note={phrase && !phrase.saved && wordModeNote.value ? stepText(wordModeNote.value) : null}
          onNote={() => openNote(true)}
        />
      ) : (
        <PopupLayout
          head={
            <div class="hl-popup-head">
              {fixing ? (
                <>
                  <button type="button" class="hl-popup-icon hl-popup-back" aria-label="Back" title="Back" onClick={() => openFix(false)}>
                    <Icon name="chevron-left" />
                  </button>
                  <div class="hl-popup-title">Fix this word</div>
                </>
              ) : (
                <>
                  <div class="hl-popup-head-main">
                    <PhraseBack />
                    <Heading popup={popup} phonetic={headPhonetic(popup, result)} />
                  </div>
                  <PopupMenu resetKey={popup.anchor} items={menuItems(popup, () => openFix(true))} />
                </>
              )}
            </div>
          }
          corner={corner}
          bodyRef={body}
          controls={!fixing && <WordControls word={popup.word} entry={result?.ok ? result.entry : null} />}
        >
          {fixing ? (
            <FixView popup={popup} />
          ) : (
            <>
              {/* The source names the block under it. */}
              {popup.gloss && popup.glossSource && <div class="hl-popup-phonetic hl-popup-source">{popup.glossSource}</div>}
              {popup.gloss && (
                <ul class="hl-popup-defs">
                  {popup.gloss.split('\n').map((line, i) => {
                    const tab = line.indexOf('\t');
                    return (
                      <li key={i}>
                        {tab >= 0 && <><span class="hl-popup-phonetic"><Reading text={line.slice(0, tab)} /></span> </>}
                        {line.slice(tab + 1)}
                      </li>
                    );
                  })}
                </ul>
              )}
              {result ? (
                <Result
                  nameLink={offersNameOnMiss(popup) ? <NameLink /> : null}
                  result={result}
                  word={popup.lookup ?? popup.word}
                  printed={popup.context?.printed ?? popup.printed ?? popup.word}
                  gloss={popup.gloss === undefined ? null : glossSenses(popup.gloss)}
                  partEntries={popup.partEntries ?? []}
                  onResize={settle}
                />
              ) : (
                <>
                  <EntryPlaceholder headword={false} />
                  {slow && (
                    // Placeholder text, for the writer.
                    <div class="hl-popup-slow">
                      <p class="hl-popup-empty">The dictionary is taking a while to answer.</p>
                      <div class="hl-popup-slow-actions">
                        <button type="button" class="popup-link" onClick={keepWaiting}>
                          Keep waiting
                        </button>
                        <button type="button" class="popup-link" onClick={() => stopWaiting(popup)}>
                          Stop
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              <WordNote word={popup.word} onEdit={() => openNote(true)} />
              {popup.lastSeen && showLastSeen.value && <LastSeen seen={popup.lastSeen} />}
            </>
          )}
        </PopupLayout>
      )}
      {/* The sheet's own live region, there while the sheet is: the state line, and for a word when its lookup has
          finished (empty while it runs, so that opening says nothing extra); for a phrase, its translation's progress. */}
      <LiveRegion text={noting ? null : popup ? wordSaid(result, slow) : phraseSaid(phrase!)} />
    </div>
  );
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

/**
 * The menu's rows (PopupMenu.tsx): the whole sentence as a phrase, "This is a
 * name" (unless it is offered under "No definition found"), "Fix this word",
 * and whether the word-by-word mode stops on every word.
 */
function menuItems(popup: DefinitionPopupState, fix: () => void): PopupMenuItem[] {
  const items: PopupMenuItem[] = [{ id: 'hl-menu-sentence', label: 'Translate sentence', key: 'S', run: takeSentence }];
  const name = nameLabel(popup);
  if (name !== null && !offersNameOnMiss(popup)) items.push({ id: 'hl-menu-name', label: name, key: 'I', run: toggleName });
  if (popup.context) items.push({ id: 'hl-menu-fix', label: 'Fix this word', run: fix });
  items.push({ id: 'hl-menu-all', label: 'Stop at known words too', key: 'A', checked: stopAtKnown.value, run: () => (stopAtKnown.value = !stopAtKnown.value) });
  return items;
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

/**
 * The reader's note on the word, under its definition (NoteField.tsx): kept
 * under the word's dictionary form, so every form of the word shows it.
 * "Add a note" and "Edit note" open the note view.
 */
function WordNote({ word, onEdit }: { word: string; onEdit(): void }) {
  const lang = language.value;
  notesVersion.value;
  useEffect(() => {
    void notes.load(lang).then(() => notesVersion.value++);
  }, [lang]);
  return <NoteShown text={notes.get(lang, word)} onEdit={onEdit} />;
}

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
  return (
    <>
      <div class="hl-popup-head">
        <button type="button" class="hl-popup-icon hl-popup-back" aria-label="Back" title="Back" onClick={onBack}>
          <Icon name="chevron-left" />
        </button>
        <div id={POPUP_NAME_ID} class="hl-popup-title hl-note-title" lang={language.value} dir="auto">
          {title}
        </div>
      </div>
      {corner}
      <div ref={bodyRef} class="hl-popup-body">
        {note && <NoteEditor text={note.text} onSave={note.save} onDone={onDone} onResize={onResize} discard={discard} />}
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
 * The room a typical entry takes while it is looked up: the headword (when no
 * heading names the word) and three definition lines, in the entry's own
 * classes so that the room matches, drawn as grey bars. The bars show only
 * after a moment (style.css), so an entry that comes from the cache does not
 * flash them; a screen reader hears "Looking up".
 */
export function EntryPlaceholder({ headword }: { headword: boolean }) {
  return (
    <div class="hl-popup-loading hl-placeholder">
      <span class="visually-hidden">Looking up…</span>
      {headword && (
        <div class="hl-popup-word" aria-hidden="true">
          <span class="hl-ph-line" style={{ width: '35%' }} />
        </div>
      )}
      <ul class="hl-popup-defs hl-ph-list" aria-hidden="true">
        <li>
          <span class="hl-ph-line" style={{ width: '90%' }} />
        </li>
        <li>
          <span class="hl-ph-line" style={{ width: '75%' }} />
        </li>
        <li>
          <span class="hl-ph-line" style={{ width: '55%' }} />
        </li>
      </ul>
    </div>
  );
}

/**
 * The sheet's height: at the default height a word's sheet's own height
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
  if (pose) return { height: `${pose.height}px`, maxHeight: `${placement.large}px`, transform: pose.shift ? `translateY(${pose.shift}px)` : '' };
  if (height === 'large') return { height: `${placement.large}px`, maxHeight: `${placement.large}px` };
  return placement.rest === undefined ? {} : { height: `${placement.rest}px` };
}

/**
 * The part under the body that does not scroll: the word's status, Previous
 * and Next, and the one state line. The status (Unknown, Learning, Known and
 * the reader's other levels) marks the word; the popup stays open, or moves on
 * to the next word with the "move on after marking" setting. It is absent for
 * a name or a grammar word, which have no status, and when the word is not on
 * the page any more.
 */
function WordControls({ word, entry }: { word: string; entry: DictionaryEntry | null }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const span = pressedWordSpan();
  const marks = span !== null && span.dataset.word === word && isVocabularySpan(span);
  const note = wordModeNote.value;
  // Part of a saved phrase in another shape: said in the state line, above which word the status follows.
  chunksDrawn.value;
  const like = span ? partialAround(span) : null;
  const owner = marks ? statusOwner(word, entry) : null;
  return (
    <div class="hl-popup-controls">
      {/* First, so that the level row and Previous / Next keep their place at the bottom whether it is there or not. */}
      <StateLine
        first={note ? stepText(note) : null}
        text={
          like ? (
            <div class="hl-popup-state-stack">
              <LikePhrase match={like} />
              {owner}
            </div>
          ) : (
            owner
          )
        }
      />
      {marks && (
        <StatusChoice
          class="hl-popup-status"
          label="Word level"
          keys
          current={vocabulary.level(language.value, word)}
          // Unknown puts a word back as it was, a correction: the popup stays on it.
          onChoose={(level) => markWith(level, moveAfterMark.value && level !== UNKNOWN, 'button')}
        />
      )}
      <WordMoves />
    </div>
  );
}

/**
 * Which word the status belongs to, when it is not the word as printed: its
 * dictionary form, whose status every form of it shows ("Status of drage").
 * When the entry gives the word more than one dictionary form ("dragen": drage,
 * dra), the reader chooses which one the status follows; the choice is kept as a
 * correction (the word is then saved and looked up as that form). Null when
 * there is nothing to say. Placeholder text, for the writer.
 */
function statusOwner(word: string, entry: DictionaryEntry | null): ComponentChildren {
  const lang = language.value;
  const owner = vocabulary.levelWord(lang, word);
  // The word as printed: a word saved under a corrected dictionary form is corrected again from its printed form.
  const span = pressedWordSpan();
  const printed = (span && span.dataset.word === word && normalizeWord(span.textContent ?? '', lang)) || word;
  const fromEntry = entry ? entryForms(word, entry).map((form) => normalizeWord(form, lang)) : [];
  // The table of forms' candidates too (the printed word itself among them when the table lists it as a dictionary form).
  const offered = [...new Set([...fromEntry, ...forms.candidates(lang, printed)])];
  if (offered.length > 1) {
    const current = offered.includes(owner) ? owner : offered[0];
    return (
      // Placeholder text, for the writer's review (fix story S11): "Same level as" was not understood.
      <div class="hl-popup-owner" role="group" aria-label="Counts as" title="Which word this is a form of. It shares that word's level.">
        <span>Counts as</span>
        {offered.map((form) => (
          <button
            key={form}
            type="button"
            class="popup-link hl-popup-owner-form"
            lang={lang}
            aria-pressed={form === current}
            onClick={() => {
              // Kept as "Fix this word" is: the words are split again, and the popup opens anew on the same word.
              if (form !== current) keepWordAfter(() => setDictionaryForm(lang, printed, form, { itself: form === printed }));
            }}
          >
            {form}
          </button>
        ))}
      </div>
    );
  }
  return null;
}

/**
 * The word-by-word mode's moves, in the popup and the phone's sheet, under a
 * word and under a phrase alike: two buttons side by side, each reaching to
 * the middle, each with its key. Placeholder text, for the writer.
 */
function WordMoves() {
  return (
    <div class="hl-popup-moves" role="group" aria-label="Step through words">
      <button type="button" class="btn btn-secondary hl-popup-move" title="Previous word (P)" aria-keyshortcuts="P" onClick={() => stepWord(-1)}>
        <Icon name="chevron-left" size={16} />
        Previous
        <kbd class="key-chip" aria-hidden="true">
          P
        </kbd>
      </button>
      <button type="button" class="btn btn-secondary hl-popup-move" title="Next word (N)" aria-keyshortcuts="N" onClick={() => stepWord(1)}>
        Next
        <kbd class="key-chip" aria-hidden="true">
          N
        </kbd>
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  );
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

const FAILURE_MESSAGES = {
  offline: 'Could not reach the dictionary. Check your internet connection and try again.',
  timeout: 'The dictionary took too long to answer. Try again in a moment.',
};

/** Text as compared with the gloss: lower case, without punctuation or spaces at its ends. */
const plain = (text: string) => text.toLowerCase().replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '').replace(/\s+/g, ' ');
const SENSE_SEPARATOR = /[;；]/;

/** The senses of the analyser's gloss: each line without its reading, split at semicolons, as compared. */
export function glossSenses(gloss: string): Set<string> {
  const senses = gloss.split('\n').flatMap((line) => line.slice(line.indexOf('\t') + 1).split(SENSE_SEPARATOR));
  return new Set(senses.map(plain).filter(Boolean));
}

/** Whether a definition says nothing the gloss does not: every sense of it is one of the gloss's. */
export function repeatsGloss(text: string, gloss: Set<string>): boolean {
  const senses = text.split(SENSE_SEPARATOR).map(plain).filter(Boolean);
  return senses.length > 0 && senses.every((sense) => gloss.has(sense));
}

/**
 * `word`: the word looked up; `printed`: the word as the book prints it, named when nothing was found.
 * `gloss`: the senses of the analyser's gloss, already on screen: a miss says nothing, and a definition that repeats it is left out.
 * `partEntries`: the entries of a compound's parts, shown when the compound itself was not found.
 * `onResize`: re-places the popup when more form-of lines are shown.
 * `nameLink`: "This is a name", under "No definition found" (most names are not in a dictionary).
 */
function Result(props: {
  nameLink: ComponentChildren;
  result: LookupResult;
  word: string;
  printed: string;
  gloss: Set<string> | null;
  partEntries: DictionaryEntry[];
  onResize(): void;
}) {
  const { nameLink, result, word, printed, gloss, partEntries, onResize } = props;
  if (!result.ok) {
    if (result.reason === 'not-found') {
      if (gloss) return null;
      if (partEntries.length > 0) {
        return (
          <>
            <div class="hl-popup-empty">
              No dictionary entry for “<strong>{printed}</strong>” as a whole. Here are its parts:
            </div>
            {nameLink}
            {partEntries.map((entry) => (
              <Entry key={entry.word} headword={entry.word} phonetic={entry.phonetic} definitions={entry.definitions.slice(0, PART_DEFINITIONS)} />
            ))}
          </>
        );
      }
      return (
        <>
          <div class="hl-popup-empty">
            No definition found for “<strong>{printed}</strong>”
          </div>
          {nameLink}
        </>
      );
    }
    return (
      <>
        <div class="hl-popup-empty">{FAILURE_MESSAGES[result.reason]}</div>
        <button type="button" class="hl-popup-retry" onClick={retryDefinition}>
          Try again
        </button>
      </>
    );
  }
  // An inflected form: its own meanings, if any, then the dictionary form's meanings, then the forms it is.
  const { entry } = result;
  // What the gloss above already says is not said twice; an entry left with nothing to add is not named either.
  const fresh = (d: Definition) => !gloss || !repeatsGloss(d.text, gloss);
  const senses = entry.definitions.filter((d) => !d.formOf && fresh(d));
  // The heading names the word looked up; an entry for another word (found through a form of it) is named above its senses.
  const showHeadword = entry.word !== word && (senses.length > 0 || !gloss);
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemmaDefinitions = entry.lemma && entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []).filter(fresh) : [];
  return (
    <>
      {/* The printed form has no entry; this one was found through its inflection table and may be the wrong word. */}
      {entry.via === 'search' && <div class="hl-popup-phonetic hl-popup-source">Found under a related form of the word. Check that this is the right meaning.</div>}
      <Entry headword={showHeadword ? entry.word : null} phonetic={entry.phonetic} definitions={senses} />
      {entry.lemma && lemmaDefinitions.length > 0 && (
        <div class={senses.length > 0 ? 'hl-popup-related' : undefined}>
          <Entry headword={entry.lemma} phonetic="" definitions={lemmaDefinitions} />
        </div>
      )}
      {forms.length > 0 && <Forms key={entry.word} forms={forms} onResize={onResize} />}
      {getDictionarySetting(language.value) === null && <WiktionaryCredit word={entry.word} />}
    </>
  );
}

/**
 * Where the definitions come from, with a link to the full entry: the credit
 * Wiktionary's licence (CC BY-SA 4.0) asks for, next to the text it covers.
 */
function WiktionaryCredit({ word }: { word: string }) {
  return (
    <div class="hl-popup-credit">
      From{' '}
      <a href={wiktionaryPageUrl(word, language.value)} target="_blank" rel="noopener noreferrer">
        Wiktionary
      </a>
    </div>
  );
}

/** The form-of lines of an entry, the first two at once and the rest on request. */
function Forms({ forms, onResize }: { forms: Definition[]; onResize(): void }) {
  const [all, setAll] = useState(false);
  useLayoutEffect(onResize, [all]);
  const shown = all ? forms : forms.slice(0, SHOWN_FORMS);
  const hidden = forms.length - shown.length;
  return (
    <>
      <Definitions class="hl-popup-defs hl-popup-forms" definitions={shown} />
      {hidden > 0 && (
        <button type="button" class="popup-link" onClick={() => setAll(true)}>
          {hidden} more {hidden === 1 ? 'form' : 'forms'}
        </button>
      )}
    </>
  );
}

function Entry({ headword, phonetic, definitions }: { headword: string | null; phonetic: string; definitions: Definition[] }) {
  return (
    <>
      {headword !== null && (
        <div class="hl-popup-entry-word" lang={language.value} dir="auto">
          {headword}
          {phonetic && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
        </div>
      )}
      {definitions.length > 0 && <Definitions class="hl-popup-defs" definitions={definitions} />}
    </>
  );
}

function Definitions(props: { class: string; definitions: Definition[] }) {
  return (
    <ul class={props.class}>
      {props.definitions.map((d, i) => {
        // Entries cached before section titles such as "Definitions" were left out may still carry them.
        const label = partOfSpeechLabel(d.partOfSpeech);
        return (
          <li key={i}>
            {label && <><em>{label}</em> </>}
            {d.text}
          </li>
        );
      })}
    </ul>
  );
}

/** The sentence in which the word was looked up the time before, with its book and day. */
function LastSeen({ seen }: { seen: Encounter }) {
  const day = new Date(seen.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div class="hl-popup-last-seen">
      <div class="hl-popup-phonetic hl-popup-source">Last looked up</div>
      <p class="hl-popup-last-sentence" lang={language.value} dir="auto">
        {seen.sentence}
      </p>
      <div class="hl-popup-phonetic">
        {seen.book ? <><bdi>{seen.book}</bdi> · </> : null}
        {day}
      </div>
    </div>
  );
}
