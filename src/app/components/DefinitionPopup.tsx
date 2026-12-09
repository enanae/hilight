import { effect, untracked } from '@preact/signals';
import { pageTurns } from '../../reader/page-turns';
import { shownForm } from '../../vocab/shown-forms';
import { cardBeside } from '../side-panel';
import { lowPanelDrawn } from '../foot-margin';
import { Reading } from './Reading';
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { peekLookup, printedForLookup } from '../../dictionary/cached-lookup';
import { startFetchAhead } from '../../dictionary/fetch-ahead-page';
import { onNetworkChange } from '../../dictionary/network';
import type { DictionaryEntry, LookupResult } from '../../types';
import { KNOWN } from '../../types';
import { normalizeWord } from '../../text/tokenizer';
import { isVocabularySpan } from '../../reader/highlighter';
import { vocabulary } from '../../vocab/vocabulary';
import { formArrow } from '../../text/script';
import { joinParticleVerbAhead } from '../particle-ahead';
import { closeLeavingRing, openCardInVocabulary, pressedSentenceRect, pressedWordRect, pressedWordScroller, pressedWordSpan, reader, retryDefinition, scrollerOf } from '../actions';
import { lastInput } from '../input-modality';
import { definition, dismissToast, language, showNotice, toasts, vocabularyVersion, type DefinitionPopup as DefinitionPopupState } from '../state';
import { keepWordAfter, nameWholeRun, toggleName, wordModeNote, type WordModeNote } from '../word-mode';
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
import { hasForms, PanelControls } from './word-panel/PanelControls';
import { cardBetweenColumns, columnGapsOnScreen } from '../../reader/vertical-pages';
import { HereView, lookupFailedText, type Waiting } from './word-panel/HereView';
import { markedLine } from '../marked-line';
import { MeaningsView } from './word-panel/MeaningsView';
import { RecallView } from './word-panel/RecallView';
import { FormsView } from './word-panel/FormsView';
import { NoteTab } from './word-panel/NoteTab';
import { entryOf, hereIndex, lemmaOf, partSenses, shownLemma, wordClass, wordSenses, type Sense } from './word-panel/senses';
import { sentenceParts, sentenceWindow, type SentenceWindow } from './word-panel/sentence-window';
import { sentenceAround } from '../sentence';
import { keepSheetSizeOnce, recall, showRecalled, wordTab } from '../panel-state';
import { pickedSense } from '../sense-picks';
import { fittingSense, grammarWordSense } from '../sense-fit';
import { grammarWords } from '../../phrases/grammar-words';
import { knownSentenceTranslations, useSentenceTranslations, wordFromSentence, type WordInSentence } from '../sentence-help';
import { NoteEditor } from './NoteField';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { closePopup, phrase as phraseSignal, phraseRect, shownPhrase, type Phrase } from '../../phrases/selection';
import { springFrames } from '../drag-motion';
import { leaveAfterRemoval, stopLeaving } from '../../motion';
import { definitionShown, readingHand } from '../word-sheet';
import { LowLine, type LowFacts, type LowForms, type LowName } from './word-panel/LowLine';
import { useHeadFacts } from './word-panel/use-head-facts';
import { FamilyPointer } from './word-panel/FamilyPointer';
import { PageFamily, PageHistory, PageSentences, usePageExtras, type PageExtras } from './word-panel/PageExtras';
import { useFamilyHanja, useWordParts } from './word-panel/use-word-parts';
import { formChoices } from './word-panel/form-choices';
import { setDictionaryForm, storedName } from '../corrections';
import { isNotForMe } from '../../vocab/not-for-me';
import { useBackCloses } from '../back-closes';
import { sheetOverSlip } from '../offers';
import { useSheetDrag } from './use-sheet-drag';
import { CARD_LEAST_WIDTH, CLICK_AFTER_DRAG_MS, GAP, KEEP_CARD_MS, MESSAGE_GAP, OUTLINE_REACH, SHEET_WHOLE_TO_ROOM, TAP_SLOP, asSheet, cardCap, cardSide, fixGrowth, keptCardGrowth, fixedHeight, growShare, handleTap, heightBeside, largeSheetHeight, layoutHeight, pageSheetHeight, fullPageHeight, isPage, leastBody, noteRoom, pinnedCard, pinsCard, placeCard, placeSheet, reducedMotion, revealScroll, roomBetweenBars, sheetBody, stateHeight, lowDefinitionGrowth, visibleArea, wholeHeight, type CardSide, type SheetHeight, END_DOT_ROOM_PX, sheetStyle, type SheetPlacement } from './popup-place';

/** Closes the definition, or the phrase's sheet shown in its place. */
const close = closePopup;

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
  /** The card moved so that its edges are in the gaps between the columns of vertical text (story VR11). */
  const betweenColumns = (card: { left: number; width: number }, word: { right: number; left: number }) => {
    const scroller = liveScroller();
    const root = scroller?.querySelector('.book-host')?.shadowRoot;
    if (!scroller || !root || card.left < word.left) return card;
    return cardBetweenColumns(card, word.right, columnGapsOnScreen(scroller, root), CARD_LEAST_WIDTH);
  };
  const liveScroller = () => (popup ? pressedWordScroller() : phrase?.anchor.isConnected ? scrollerOf(phrase.anchor) : null);
  const element = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** `large`: the sheet's large height. */
  /** `cramped`: too low for the parts that do not scroll, so the whole popup scrolls. */
  /** `rest`: a word's sheet's height at the default height (SHEET_BODY). */
  /** `minHeight`: a card kept where it was (see keepCard). */
  const [placement, setPlacementState] = useState<SheetPlacement | null>(null);
  /** Placed again (place runs after every change of size): a placement like the one drawn draws nothing again. */
  const setPlacement = (next: NonNullable<typeof placement>) => setPlacementState((drawn) => (drawn && sameFields(drawn, next) ? drawn : next));
  /** The sheet's height, for the word it was chosen for: back to the default for another word. */
  const [sized, setSized] = useState<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  /** The note view (NoteField.tsx), open for the word or phrase whose box this is, in place of the body. */
  const [noteFor, setNoteFor] = useState<DOMRect | null>(null);
  const noting = surface !== null && noteFor === surface.anchor;
  /**
   * A word's or a phrase's sheet on a phone may be low (stories LP1 to LP3; phrases too, Ane 4 Dec). Each word or
   * phrase tapped opens low; a size the reader picks goes on with the steps from it (Previous, Next, a level that
   * moves on: keepSheetSizeOnce), so that a sheet taken back low stays low (Ane, 4 Dec: Next should not leave the panel
   * covering half the screen) and one pulled up for focus stays up; in vertical text too, where the page's foot margin
   * holds it (VR1). Not while writing its note.
   */
  const lowFits = surface !== null && asSheet() && !noting;
  // The same word or phrase opened again keeps its size: a word after following its dictionary form, an undo, or a
  // join or split made on the Fix tab (which comes back at the whole panel); a phrase
  // with an end moved, or back from one of its words. So does a word stepped to (keepSheetSizeOnce). Another word or
  // phrase opens low.
  const lastSurface = useRef<{ anchor: DOMRect; spot: Spot | null; height: SheetHeight | null } | null>(null);
  const keptFor = useRef<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  /** The phrase open while one of its words is looked at, and its size, for "Back to the phrase". */
  const phraseLeft = useRef<{ spot: Spot; height: SheetHeight } | null>(null);
  if (phraseSignal.value === null) phraseLeft.current = null;
  const last = lastSurface.current;
  const spot = popup ? spotOf(popup) : phrase ? phraseSpot(phrase) : null;
  if (!surface) keepSheetSizeOnce.next = false;
  if (surface && last && last.anchor !== surface.anchor && keptFor.current?.anchor !== surface.anchor) {
    // Told for this word only: a phrase opened in its place takes the flag away too.
    const stepped = keepSheetSizeOnce.next && popup !== null;
    keepSheetSizeOnce.next = false;
    const back = phrase && phraseLeft.current && sameSpot(phraseLeft.current.spot, spot) ? phraseLeft.current.height : null;
    keptFor.current =
      last.height && (stepped || sameSpot(last.spot, spot))
        ? { anchor: surface.anchor, height: last.height }
        : back
          ? { anchor: surface.anchor, height: back }
          : null;
  }
  const chosenHere = !surface ? null : sized?.anchor === surface.anchor ? sized.height : keptFor.current?.anchor === surface.anchor ? keptFor.current.height : null;
  if (phrase && spot) phraseLeft.current = chosenHere ? { spot, height: chosenHere } : null;
  lastSurface.current = surface ? { anchor: surface.anchor, spot, height: chosenHere } : null;
  // A word's sheet on a phone is low or the page it grows into (WP7): a size kept from before as the whole panel is the page.
  const sheetHeight: SheetHeight = chosenHere === 'full' && popup ? 'full' : chosenHere === 'large' ? 'large' : !lowFits ? 'default' : chosenHere === 'default' && popup ? 'large' : (chosenHere ?? 'low');
  /** The sheet under the finger: its height, and how far it is pushed down below the default height. */
  /**
   * `keepLow`: the drag began on the low line, which stays drawn until the finger lifts (see moveDrag).
   */
  const [pose, setPose] = useState<{ height: number; shift: number; keepLow?: boolean } | null>(null);
  /**
   * The page's height for the word it grew for (WP8), worked out once when it opens: the book scrolls the word into
   * sight once, and a message line or a grown entry afterwards neither grows the page nor scrolls the book again.
   */
  const pageFor = useRef<{ anchor: DOMRect; height: number; revealed: boolean } | null>(null);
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

  /** The page's height (WP8), kept for the word while it is open there; worked out again when the sheet went low. */
  const keptPage = (room: Parameters<typeof pageSheetHeight>[0], area: Parameters<typeof pageSheetHeight>[1], word: Parameters<typeof pageSheetHeight>[2], need = 0) => {
    // `need`: the page's parts that do not scroll and LEAST_BODY_LINES of its body, known once the page is drawn. On a
    // small phone the stop under the word's line left one line of definition (fit check, 8 Dec: 47 px at 320 × 568):
    // the page then grows to give the body its lines, and the book scrolls the word up above it once more.
    const most = room.bottom - room.top - GAP;
    const kept = pageFor.current;
    if (kept && surface && kept.anchor === surface.anchor && isPage(sheetHeight)) {
      const grown = Math.min(most, need);
      if (grown > kept.height + 0.5) pageFor.current = { ...kept, height: grown, revealed: false };
      return pageFor.current!.height;
    }
    const height = Math.max(pageSheetHeight(room, area, word), Math.min(most, need));
    if (surface) pageFor.current = { anchor: surface.anchor, height, revealed: false };
    return height;
  };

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
      // A card under its word has no room to grow upwards: the book scrolls up by what the card still lacks, as
      // far as the word can go below the book's name, so that the word stays clear above the taller card and the
      // button just pressed stays under the pointer.
      let shown = word;
      const lacks = needed - (box.bottom - box.top) - Math.max(0, keptCardGrowth(box, needed, word, room, area));
      const scroller = liveScroller();
      if (asPanel && lacks >= 1 && box.top >= word.bottom && scroller) {
        const shift = Math.floor(Math.min(lacks, word.top - (room.top + GAP + END_DOT_ROOM_PX), scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
        if (shift >= 1) {
          scroller.scrollBy({ top: shift, behavior: 'auto' });
          shown = new DOMRect(word.left, word.top - shift, word.right - word.left, word.bottom - word.top);
        }
      }
      const grown = asPanel ? keptCardGrowth(box, needed, shown, room, area) : 0;
      return setPlacement({ left: box.left, width: box.width, top: box.top - grown, maxHeight: box.height + grown, minHeight: box.height + grown, sheet, cramped });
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
    if (sheet && lowShown) {
      // The low sheet (LP1): as tall as its line, its state line and its band, on the bottom of the room, so that a
      // state line coming makes it grow upwards only (LP5).
      const maxHeight = Math.max(0, room.bottom - room.top - GAP);
      const large = keptPage(room, area, word);
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight, sheet, cramped: false, large, full: popup ? fullPageHeight(room, large) : undefined, ...(restFloor.current > 0 && { rest: restFloor.current }) });
    }
    if (sheet) {
      const placed = placeSheet(room, area, ownScroll.current ? null : word, surface.vertical);
      // The most the sheet may take: the room between the bars, or in vertical text the room below the word, which a
      // column cannot be scrolled clear of (VR2: nothing covers the word).
      const ceiling = surface.vertical ? placed.maxHeight : room.bottom - room.top - GAP;
      // The sheet grows beyond its usual height for the parts that do not scroll and three lines of the body, up to SHEET_GROW_SHARE.
      const grow = Math.min(least, growShare() * (area.bottom - area.top), ceiling);
      let maxHeight = Math.min(ceiling, Math.max(placed.maxHeight, grow));
      // A part of the body that must be whole at the default height (the phrase sheet's download question, with its
      // buttons): the sheet grows down to its lower edge, up to the room there is.
      maxHeight = Math.max(maxHeight, Math.min(wholeHeight(inner, fixed), ceiling));
      // While a word's sheet stays open it keeps its height from tab to tab: Here grew it, and Meanings or Note keep it.
      if (asPanel) maxHeight = Math.max(maxHeight, Math.min(restFloor.current, ceiling));
      // A word's or a phrase's sheet has one height at the default height, not its content's: see SHEET_BODY.
      // Nor the header's, which can take a second line once the entry names the word's pronunciation. While the sheet stays open it does not
      // shrink either (a name has no level row): what is under the finger stays there from word to word.
      const head = el.querySelector<HTMLElement>(':scope > .hl-popup-head');
      const headExtra = head ? Math.max(0, head.getBoundingClientRect().height - (parseFloat(getComputedStyle(head).minHeight) || 0)) : 0;
      let usual = fixed - stateHeight(el) - headExtra + sheetBody();
      // Here is shown whole (a word not found, with its actions and the sentence): the sheet grows to it, up to SHEET_GROW_SHARE.
      if (asPanel) usual = Math.max(usual, Math.min(wholeHeight(inner, fixed), growShare() * (area.bottom - area.top), ceiling));
      // A question with buttons that must not be cut grows the sheet past SHEET_GROW_SHARE, up to the room there is.
      if (asPanel) usual = Math.max(usual, Math.min(wholeHeight(inner, fixed, SHEET_WHOLE_TO_ROOM), ceiling));
      // A saved note: the sheet grows by what the note's first NOTE_LINES lines need, so that its text shows without
      // scrolling under a usual entry (within SHEET_GROW_SHARE; a longer note shows those lines, then the fade).
      const note = popup ? noteRoom(inner) : null;
      if (note) {
        const grown = Math.min(usual + note.need, fixed + note.bottom, growShare() * (area.bottom - area.top), ceiling);
        usual = Math.max(usual, grown);
        maxHeight = Math.max(maxHeight, grown);
      }
      const rest = asPanel ? Math.min(maxHeight, Math.max(restFloor.current, usual, least)) : undefined;
      if (rest !== undefined) restFloor.current = rest;
      // A word's sheet on a phone grows into the page that stops under the word's line (WP8).
      const large = surface.vertical ? maxHeight : lowFits && popup ? keptPage(room, area, word, least) : largeSheetHeight(room, area, maxHeight);
      const full = !surface.vertical && lowFits && popup ? fullPageHeight(room, large) : undefined;
      setPlacement({ ...placed, maxHeight, sheet, cramped: maxHeight < least, large, full, ...(rest !== undefined && { rest }) });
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
      const beside = placeCard(word, room, area, height, surface.vertical, cardLeast, sentence, sentence ? sideOf.current!.side : undefined);
      // Beside a column of vertical text, the card's edges stand in the gaps between columns (story VR11).
      const placed = surface.vertical ? { ...beside, ...betweenColumns(beside, word) } : beside;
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
    // Columns of vertical text do not scroll up: the foot margin keeps the low sheet clear of them (VR1), and a taller
    // sheet stops below the word (placeSheet).
    if (surface.vertical) return;
    const room = roomBetweenBars(area);
    // The sheet's real height (story RT1): as drawn for this word, else its usual share until it is drawn. Once drawn,
    // and whenever it grows (the entry arrives), this runs again and scrolls by the extra height only if the word would
    // then be hidden.
    const drawn = drawnFor.current === surface.anchor ? element.current?.getBoundingClientRect() : undefined;
    // The low sheet's height as last drawn (LP1); until it has been drawn once, it is placed clear once drawn.
    const guess = lowShown ? lowHeight.current : placeSheet(room, area).maxHeight;
    if (!drawn && guess <= 0) return;
    // The message line just above the sheet ("fin: Known", Undo) covers the page too: the word is kept clear of it.
    // On the page (WP8) its own height counts, which the sheet may not be drawn at yet (it grows for its body's lines).
    const page = isPage(sheetHeight) && pageFor.current?.anchor === surface.anchor ? room.bottom - pageFor.current.height : Infinity;
    const sheetTop = Math.min(page, drawn ? drawn.top : room.bottom - guess) - messageLineHeight();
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
        // Back from the page (WP9): reading on past the word closes the panel, as a page turn does.
        if (cameBack.current !== null && wordOutOfSight()) return closeLeavingRing();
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
    // The page a word's low panel grew into (WP8): a word lower than its top is scrolled up once, by the least.
    const page = pageFor.current;
    if (sheetHeight === 'large' && lowFits && popup && !pose && !noting && drawnFor.current === surface?.anchor && page?.anchor === surface?.anchor && !page.revealed) {
      page.revealed = true;
      reveal();
    }
    if (isPage(sheetHeight) || pose || noting || placement.overKeyboard) return;
    const height = el.getBoundingClientRect().height;
    const changed = drawnFor.current !== surface?.anchor || Math.abs(height - shownHeight.current) > 0.5;
    shownHeight.current = height;
    if (lowShown) lowHeight.current = height;
    else restHeight.current = height;
    // The foot margin of a vertical page keeps room for the low panel without its state line, with a definition of
    // the most lines it shows (VR1): a longer definition than this word's then covers no text and moves none.
    const growth = lowShown && surface?.vertical ? lowDefinitionGrowth(el) : null;
    if (growth !== null) lowPanelDrawn(height - stateHeight(el) + growth);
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

  const { onPointerDown, onClickCapture, handlePressed, dragged } = useSheetDrag({
    element,
    body,
    placement,
    surface,
    popup: popup !== null,
    noting,
    sheetHeight,
    lowFits,
    lowShown,
    lowHeight,
    restHeight,
    drawnPose,
    setPose,
    settleSheet,
    pressedControl,
    liveRect,
    liveScroller,
    reveal,
  });

  // On a phone, the back gesture closes the sheet, as in an installed app (back-closes.ts).
  const overSlip = surface !== null && asSheet();
  useBackCloses(overSlip, close);
  // The sheet lies over the page's slip: a message with a button shows above the sheet instead (offers.ts).
  useEffect(() => {
    sheetOverSlip.value = overSlip;
  }, [overSlip]);
  useEffect(() => () => void (sheetOverSlip.value = false), []);
  // On the page a word's low panel grew into, the back gesture shrinks it back to the low panel first (WP9).
  useBackCloses(lowFits && popup !== null && isPage(sheetHeight), () => settleSheet('low'));
  // From the whole page, a step back first brings it to the stop under the word's line, where the book shows again.
  useBackCloses(lowFits && popup !== null && sheetHeight === 'full', () => settleSheet('large'));

  /** The word is above the screen's top or under the sheet's top. */
  const wordOutOfSight = () => {
    const word = liveRect();
    const top = element.current?.getBoundingClientRect().top ?? visibleArea().bottom;
    return word !== null && (word.bottom < roomBetweenBars(visibleArea()).top || word.top > top);
  };

  // Back from the page to the low panel (WP9): the first page turn after that closes the panel and leaves a thin ring
  // on the word, as does a scroll that takes the word out of sight.
  const wasHeight = useRef<{ anchor: unknown; height: SheetHeight } | null>(null);
  const cameBack = useRef<unknown>(null);
  useEffect(() => {
    const anchor = surface?.anchor ?? null;
    const before = wasHeight.current;
    if (!anchor || !popup || !lowFits) cameBack.current = null;
    else if (before?.anchor !== anchor) cameBack.current = null;
    else if (isPage(before.height) && sheetHeight === 'low') cameBack.current = anchor;
    wasHeight.current = anchor ? { anchor, height: sheetHeight } : null;
  }, [surface?.anchor, sheetHeight, popup !== null, lowFits]);
  useEffect(() => {
    let turns = pageTurns.peek();
    return pageTurns.subscribe((now) => {
      if (now === turns) return;
      turns = now;
      if (cameBack.current !== null) closeLeavingRing();
    });
  }, [surface?.anchor]);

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
    if (fixPicked && popup && placement?.sheet && sheetHeight === 'low') settleSheet('large');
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
        onEntry: joinParticleVerbAhead,
      }),
    [],
  );

  // The Vocabulary word page that grew from the low word panel (WP7): its Family and History tabs, asked for only once
  // the page is open, so that a word looked up in passing costs no fetch.
  const pageWord = popup !== null && lowFits && placement?.sheet && isPage(sheetHeight) && result !== null ? (entryOf(result)?.word ?? popup.word) : null;
  const extras = usePageExtras(language.value, pageWord, null, pageWord !== null ? lemmaOf(entryOf(result), pageWord) : null);
  const page = pageWord !== null ? { word: pageWord, extras } : null;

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
            if (pressedHere && performance.now() - dragged.current > CLICK_AFTER_DRAG_MS) settleSheet(handleTap(sheetHeight, lowFits, popup !== null));
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            // Not passed on to the shortcuts, which close the popup on any other key.
            event.preventDefault();
            event.stopPropagation();
            const to = heightBeside(sheetHeight, event.key === 'ArrowUp' ? 1 : -1, lowFits, popup !== null, placement.full !== undefined);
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
      class={['hl-popup', placement?.sheet && 'hl-popup-sheet', placement?.sheet && isPage(sheetHeight) && 'hl-popup-sheet-large', placement?.sheet && sheetHeight === 'full' && 'hl-popup-sheet-full', placement?.cramped && 'hl-popup-cramped', messageBelow && 'word-panel-message-below', noting && 'hl-popup-noting', placement?.overKeyboard && 'word-panel-over-keyboard', lowShown && 'word-panel-low-sheet', fixPicked && 'word-panel-fixing', pose && 'hl-popup-dragged', !noting && 'word-panel'].filter(Boolean).join(' ')}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={`${POPUP_KIND_ID} ${POPUP_NAME_ID}`}
      style={style}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
    >
      <SinksWhenClosed element={element} />
      <span id={POPUP_KIND_ID} hidden>
        {popup ? 'Definition of' : 'Phrase:'}
      </span>
      {!noting && <PanelMessage />}
      {!noting && <PanelTopRow edge={wordModeNote.value ? edgeText(wordModeNote.value) : null} />}
      {noting ? (
        <NoteView
          corner={corner}
          title={popup ? (popup.printed ?? popup.context?.printed.trim() ?? shownForm(language.value, popup.word)) : (phrase?.saved?.text ?? phrase?.text ?? '')}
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
          controls={<PanelControls word={popup.word} marks={wordMarks(popup.word)} noLevel={whyNoLevel(popup.word)} firstTab="Context" low />}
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
                if (performance.now() - dragged.current > CLICK_AFTER_DRAG_MS) settleSheet('large');
              },
              onFix: () => {
                wordTab.value = 'fix';
                settleSheet('large');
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
              onOpenVocabulary={placement && !placement.sheet ? openCardInVocabulary : undefined}
            />
          }
          corner={handle}
          bodyRef={body}
          controls={
            <PanelControls
              word={popup.word}
              marks={wordMarks(popup.word)}
              noLevel={whyNoLevel(popup.word)}
              firstTab={recall.value?.word === popup.word && recall.value.anchor === popup.anchor ? 'Test' : 'Context'}
              onBackToBook={placement?.sheet && lowFits ? () => settleSheet('low') : undefined}
              page={placement?.sheet && lowFits ? { family: extras.families !== null, history: extras.history !== null } : null}
            />
          }
        >
          <WordPanelBody popup={popup} result={result} waiting={{ slow, keep: keepWaiting, stop: () => stopWaiting(popup) }} onResize={settle} card={!placement?.sheet} page={page} />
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
  const { senses, here } = panelSenses(popup, result, span ? sentenceParts(span, language.value) : null);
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
 * Why the word in focus takes no level, said in the level row's place so the row is not an empty gap: a name, or a
 * grammar word such as Japanese を. Null when it takes one, or is no longer on the page.
 */
function whyNoLevel(word: string): string | null {
  const span = pressedWordSpan();
  if (span === null || span.dataset.word !== word) return null;
  if (span.dataset.name !== undefined) return 'Names don’t get a level.';
  if (span.dataset.grammar !== undefined) return 'Grammar words like this don’t get a level, so they never count as new words.';
  if (span.dataset.skip !== undefined) return 'This doesn’t get a level, so it never counts as a new word.';
  return null;
}

/**
 * The word's meanings and the one Here shows (F1): the reader's own pick; else the one that fits the word in its
 * sentence, by the class the analyser gave it and the sentence's translation once this device has made it
 * (sense-fit.ts); else the dictionary's first.
 */
function panelSenses(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null): { senses: Sense[]; here: number } {
  const lang = language.value;
  const entry = entryOf(result);
  const senses = [...wordSenses(entry, popup.gloss, popup.senses), ...(entry ? [] : partSenses(popup.partEntries ?? []))];
  const picked = pickedSense(lang, popup.word);
  const fitted = picked === null && senses.length > 1 ? fittingSense(senses, knownSentenceTranslations(around, lang), around?.wordClass) : -1;
  if (fitted >= 0) return { senses, here: fitted };
  const grammar = picked === null && grammarWords(lang)(popup.word) ? grammarWordSense(senses) : -1;
  if (grammar >= 0) return { senses, here: grammar };
  return { senses, here: hereIndex(senses, picked) };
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
  low?: { covered: boolean; onShow(): void; onOpen(): void; onFix(): void };
  /** The card at the word, wider than a phone (NM6): Here starts with the name its line offers. */
  card?: boolean;
  /** The Vocabulary word page that grew from the low word panel (WP7): its word and what its extra tabs show. */
  page?: { word: string; extras: PageExtras } | null;
}) {
  const { popup, result, waiting, onResize, low, card = false, page = null } = props;
  const lang = language.value;
  const entry = entryOf(result);
  const span = pressedWordSpan();
  const shownWindow = span ? sentenceWindow(span, lang) : null;
  // The sentence, translated where this device can without asking, picks the sense and stands in for a missing entry.
  const around = span ? sentenceParts(span, lang) : null;
  const translations = useSentenceTranslations(around, lang);
  const { senses, here } = panelSenses(popup, result, around);
  const machine = result !== null && !result.ok && result.reason === 'not-found' && senses.length === 0 ? wordFromSentence(translations) : null;
  const printed = popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  const name = useLineName(popup, span, low || card ? result : null, senses.length > 0);
  // The low line's head facts (WP4), from the page of the dictionary form as the dictionary spells it (German nouns keep
  // their capital). Asked for here, before the branches, so that the hooks run in the same order every time.
  const lowSense = low ? (senses[here] ?? null) : null;
  const lowBase = low ? lowFacts(popup, result, lowSense).base : undefined;
  const head = useHeadFacts(lang, low && result?.ok ? (lowBase ?? entry?.word ?? null) : null, lowSense?.partOfSpeech || null);
  // The parts row (WP1): not for a word the reader knows, whose parts they need no help with.
  // Neither waits for the dictionary: the family file is on the device (walkthrough, root cause 2).
  const parts = useWordParts(lang, low && vocabulary.level(lang, popup.word) !== KNOWN ? (lowBase ?? entry?.word ?? popup.word) : null);
  // A word's hanja from the Korean family file when its dictionary page gave none, so that every word shows them alike (root cause 6).
  const fileHanja = useFamilyHanja(lang, low ? (lowBase ?? entry?.word ?? popup.word) : null);
  // On the page that grew from the low panel, the way to the same parts on its Family tab (root cause 5).
  const pageParts = useWordParts(lang, page?.extras.families ? page.word : null);
  if (low) {
    const sense = senses[here] ?? null;
    // A word with a capital that looks like a name keeps Name in the line, even with two dictionary forms (Rosa
    // mid-sentence: rosa, roso): its capital says more (Ane, 6 Dec); its forms stay in the Fix tab. A word in lower
    // case keeps its forms there instead.
    // A single guessed name's Ignore is beside the levels now (R18 Q7): it leaves the line to the forms.
    const nameFirst = name !== null && name.kind !== 'word';
    const forms = nameFirst ? null : lineForms(popup, entry);
    const facts = lowFacts(popup, result, sense);
    return (
      <LowLine
        word={popup.joined ?? printed}
        lang={lang}
        facts={{ ...facts, ...head, hanja: head.hanja ?? fileHanja }}
        result={result}
        sense={sense}
        machine={machine}
        covered={low.covered}
        onShow={low.onShow}
        onOpen={low.onOpen}
        name={forms ? null : name}
        forms={forms}
        actions={{ say: printed, sentence: shownWindow?.sentence ?? null, levelOf: wordMarks(popup.word) ? popup.word : null, onFix: low.onFix, onResize }}
        parts={parts}
      />
    );
  }
  // A Chinese word has no Forms tab (hasForms): Forms picked for another book's word shows Here.
  switch (wordTab.value === 'forms' && !hasForms(language.value) ? 'here' : wordTab.value) {
    case 'meanings':
      return (
        <MeaningsView
          word={popup.word}
          entry={entry}
          result={result}
          senses={senses}
          here={here}
          glossSource={popup.glossSource}
          note={!entry && popup.partEntries?.length ? `No dictionary entry for “${printed}” as a whole. Here are its parts:` : undefined}
        />
      );
    case 'forms':
      return (
        <FormsView word={popup.word} printed={printed} entry={entry} shown={senses[here] ?? null} />
      );
    case 'fix':
      return <FixTab key={`${popup.anchor.left},${popup.anchor.top}`} popup={popup} entry={entry} senseCount={senses.length} />;
    case 'note':
      return <NoteTab key={popup.word} word={popup.word} printed={printed} />;
    case 'family':
      if (page?.extras.families) return <PageFamily data={page.extras.families} word={page.word} language={lang} />;
      break;
    case 'history':
      if (page?.extras.history) return <PageHistory history={page.extras.history} word={page.word} language={lang} />;
      break;
  }
  // Context, and a Family or History tab picked for a word that has none.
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
      {/* Not under a test card the reader uncovered: Translate the sentence stays where Show definition was (press in place). */}
      {page && <FamilyPointer parts={pageParts} lang={lang} word={page.word} onOpen={() => (wordTab.value = 'family')} />}
      {page && !(covered && covered.word === popup.word && covered.anchor === popup.anchor) && <PageSentences word={popup.word} language={lang} />}
    </>
  );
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
  return { ...choices, onPick: (form) => keepWordAfter(() => setDictionaryForm(lang, printed, form, { itself: normalizeWord(form, lang) === plain, at })) };
}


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
function lowFacts(popup: DefinitionPopupState, result: LookupResult | null, sense: Sense | null): LowFacts {
  const inflected = popup.printed !== undefined;
  const base = inflected ? popup.word : shownLemma(entryOf(result), popup.lookup ?? popup.word, sense);
  return { reading: popup.reading || undefined, base: base || undefined, baseReading: (inflected && popup.wordReading) || undefined };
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

/** The cached entry of the popup's word, if this session has it in memory (see peekLookup). */
function peekedResult(popup: DefinitionPopupState): LookupResult | null {
  const entry = peekLookup(language.value, popup.lookup ?? popup.word, printedForLookup(popup));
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

/** Whether two flat records hold the same values under the same keys. */
function sameFields(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => Object.is(left[key], right[key]));
}

/** What the popup says at the end of a chapter or of the book (word-mode.ts). Placeholder text, for the writer. */
function stepText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  switch (note) {
    case 'last':
      return `End of this ${noun}. Press Next again to go to the next ${noun}.`;
    case 'first':
      return `Start of this ${noun}. Press Previous again to go back to the previous ${noun}.`;
    case 'book-end':
      return 'This is the last word in this book.';
    case 'book-start':
      return 'This is the first word in this book.';
  }
}

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  if (result.ok) return 'Definition loaded.';
  return result.reason === 'not-found' ? 'No definition found.' : lookupFailedText(result.reason);
}

/**
 * The popup's heading, the word as printed: "casa", with the entry's
 * pronunciation when the entry is this word; or
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà"; one that is the same as the word is not repeated. A verb saved under
 * the verb it makes with its particle shows both as printed: "fängt … an → anfangen".
 */
function Heading({ popup, phonetic }: { popup: DefinitionPopupState; phonetic: string }) {
  // As printed: "Tomás", not the saved "tomás".
  const shown = popup.joined ?? popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  // Read so a level just set shows on the heading at once.
  void vocabularyVersion.value;
  // The hanja the low line showed stay with the word when its page grows (walkthrough, root cause 6).
  const hanja = useFamilyHanja(language.value, popup.word);
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    // Aligned and run by the word's language (right to left for Arabic); in the book's face, wearing its level's mark,
    // as on the page, a practice card and the word list.
    <div class="hl-popup-word book-lang" lang={language.value} dir="auto">
      <LevelMark level={vocabulary.level(language.value, popup.word)}>
        <span id={POPUP_NAME_ID}>{shown}</span>
      </LevelMark>
      {hanja && popup.printed === undefined && <span class="word-panel-low-hanja">({hanja})</span>}
      {phonetic && popup.printed === undefined && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
      {popup.lookup && popup.lookup !== shown && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· <Reading text={popup.reading} /></span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">
            {formArrow(language.value)} {popup.word}
            {hanja && <span class="word-panel-low-hanja">({hanja})</span>}
          </span>
          {popup.wordReading && <> <span class="hl-popup-phonetic">· <Reading text={popup.wordReading} /></span></>}
          {phonetic && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
        </>
      )}
    </div>
  );
}

/** The name the word panel's leaving copy is kept under (motion.ts). */
const LEAVING_PANEL = 'word-panel';

/**
 * The phone's word panel, closed by any way but a drag (which already sends it off, settleSheet), sinks away down
 * the screen as the Menu's places do, so the reader sees it go rather than wonder whether it was there (motion
 * round 2, study 1B). Rendered inside the panel: its clean-up runs only as the panel goes, while it is still in the page.
 */
function SinksWhenClosed({ element }: { element: { current: HTMLDivElement | null } }) {
  useLayoutEffect(() => {
    // Opened again while the last one is still sinking: only this one shows.
    stopLeaving(LEAVING_PANEL);
    const sheet = element.current;
    return () => {
      // Only the phone's sheet: the laptop's card goes at once, as it comes (style guide 2.13).
      if (sheet?.isConnected && sheet.classList.contains('hl-popup-sheet')) leaveAfterRemoval(sheet, 'down', LEAVING_PANEL);
    };
  }, []);
  return null;
}
