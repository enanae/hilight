import { senseOutsideItsPhrase } from '../phrase-senses';
import { opensSentence } from '../../dictionary/casing';
import { isBookName } from '../../text/book-names';
import { tableForm } from '../../forms/registry';
import { cardBeside } from '../side-panel';
import { lowPanelDrawn } from '../foot-margin';
import { Reading } from './Reading';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { peekLookup, printedForLookup } from '../../dictionary/cached-lookup';
import { onNetworkChange } from '../../dictionary/network';
import type { LookupResult } from '../../types';
import { KNOWN } from '../../types';
import { isVocabularySpan } from '../../reader/highlighter';
import { vocabulary } from '../../vocab/vocabulary';
import { formArrow } from '../../text/script';
import { openCardInVocabulary } from '../word-in-vocabulary';
import { pressedExpressionRect, pressedSentenceRect, pressedWordRect, showExpressionOfPressed, pressedWordScroller, pressedWordSpan, scrollerOf } from '../pressed-word';
import { reader } from '../book-reader';
import { cardUsed, definition, dismissToast, fontSize, justify, language, lineSpacing, showNotice, showsHanja, toasts, vocabularyVersion, type DefinitionPopup as DefinitionPopupState } from '../state';
import { nameWholeRun, stopAtKnown, toggleName, wordModeNote, type WordModeNote } from '../word-mode';
import { definitionFound, guessName } from '../name-guess';
import { clearGuessOutline, drawGuessOutline, redrawOutlines } from '../../phrases/outline';
import { popupUndo } from '../popup-undo';
import { sectionNoun } from '../../reader/reader';
import { FixTab, Row as FixRow } from './word-panel/FixTab';
import { BookWord } from './BookPieces';
import { LiveRegion } from './LiveRegion';
import { sheetSaid } from '../announce';
import { POPUP_KIND_ID, POPUP_NAME_ID } from './popup-ids';
import { LevelMark } from './LevelMark';
import { limitText, PhraseSheet } from './PhraseSheet';
import { PopupLayout } from './PopupLayout';
import { PanelHead, PanelMessage, PanelTopRow, panelMessageShown } from './word-panel/PanelHead';
import { PanelControls } from './word-panel/PanelControls';
import { cardBetweenColumns, columnGapsOnScreen } from '../../reader/vertical-pages';
import { lookupFailedText, NO_DEFINITION } from './word-panel/LookupFailed';
import { MeaningsView } from './word-panel/MeaningsView';
import { useSlowLookup } from './word-panel/use-slow-lookup';
import { useTapOutside } from './word-panel/use-tap-outside';
import { useMessageBelow } from './word-panel/use-message-below';
import { useViewportChange } from './word-panel/use-viewport-change';
import { focusedElement, usePopupFocus } from './word-panel/use-popup-focus';
import { useFetchAhead } from './word-panel/use-fetch-ahead';
import { useMoreBelow } from './word-panel/use-more-below';
import { entryOf, hereIndex, isOwnMeaning, partSenses, shownLemma, wordClass, wordSenses, type Sense } from './word-panel/senses';
import { followHere, levelHere } from '../context-word';
import { sentenceParts, sentenceWindow } from './word-panel/sentence-window';
import { definitionsFromFix, fixOpensOn, fixStep, recall, showRecalled, wordTab, type WordTab } from '../panel-state';
import { pickedSense } from '../sense-picks';
import { fittingSense, grammarWordSense, onlyRareSenses, translationFitsNoSense, translationKeepsName } from '../../dictionary/sense-fit';
import { isPersonSense, senseByVerb } from '../pronoun-person';
import { expressionHere, expressionWords, patternEndHere, patternPiecesHere, slotWordsHere, type ExpressionOnPage } from '../expression-here';
import { phraseId, phraseStore, phrasesVersion } from '../../phrases/store';
import { patternNamed, patternWords } from '../../phrases/grammar-patterns';
import type { ShownPattern } from './word-panel/LowLine';
import { useExpressionForSentence } from '../expression-meaning';
import { lemmaByFrame } from '../frame-lemma';
import { isPreposition, prepositionRange } from '../preposition-senses';
import type { ExpressionAt } from '../../phrases/expressions';
import { grammarWords } from '../../phrases/grammar-words';
import { knownSentenceTranslations, useSentenceTranslations, wordFromSentence, type WordInSentence } from '../sentence-help';
import { classAfterPronoun, entryWithPronominal, knownPronominal, usePronominalLookup } from '../pronominal-senses';
import { closePopup, openPhrase, phraseRect, shownPhrase, type Phrase } from '../phrase-selection';
import { springFrames } from '../drag-motion';
import { WORD_PANEL, leaveAfterRemoval, scrollBySmoothly, stopLeaving } from '../../motion';
import { definitionShown, readingHand } from '../word-sheet';
import { LowLine, type LowFacts, type LowName } from './word-panel/LowLine';
import { useHeadFacts } from './word-panel/use-head-facts';
import { lowRow, useFamilyHanja, useWordParts } from './word-panel/use-word-parts';
import { joinedRow, joinedSplit } from './word-panel/joined-row';
import { useFormRow } from './word-panel/use-form-row';
import { storedName } from '../corrections';
import { isNotForMe } from '../../vocab/not-for-me';
import { useBackCloses } from '../back-closes';
import { sheetOverSlip } from '../offers';
import { wordLookedUp } from '../translation-invite';
import { useSheetDrag } from './use-sheet-drag';
import { lastInput } from '../input-modality';
import { contentHeight, CARD_LEAST_WIDTH, GAP, KEEP_CARD_MS, OUTLINE_REACH, SHEET_WHOLE_TO_ROOM, asSheet, cardCap, cardSide, tabGrowth, keptCardGrowth, fixedHeight, growShare, largeSheetHeight, layoutHeight, pageSheetHeight, leastBody, noteRoom, pinnedCard, pinsCard, placeCard, placeSheet, reducedMotion, revealScroll, roomBetweenBars, sheetBody, stateHeight, lowDefinitionGrowth, neededHeight, fitted, keptCardFit, visibleArea, wholeHeight, type CardSide, type SheetHeight, END_DOT_ROOM_PX, sheetStyle, type SheetPlacement } from './popup-place';
import { primaryLanguage } from '../../text/word-key';

/** Closes the definition, or the phrase's sheet shown in its place. */
const close = closePopup;

/** What the sheet keeps clear: the whole expression the word is read inside, when it fits between `top` and the sheet; else the word. */
function wordOrExpression(word: DOMRect, top: number, sheetTop: number): DOMRect {
  const whole = pressedExpressionRect();
  return whole !== null && whole.bottom - whole.top + 2 * GAP <= sheetTop - top ? whole : word;
}

/**
 * A vertical page's columns end above the low panel (VR1): a new height for it lays the columns out again, and the
 * words before the pressed one take more of them. The pressed word is kept where it was across the page, so that it
 * stays on screen (red team 21 Dec, S-1: the first tap in a Japanese vertical book moved the word off the left edge).
 */
function keepWordInColumns(word: () => DOMRect | null, scroller: () => HTMLElement | null, relayout: () => void): void {
  const before = word();
  relayout();
  const after = word();
  const box = scroller();
  if (before && after && box && Math.abs(after.left - before.left) >= 1) box.scrollBy({ left: after.left - before.left, behavior: 'instant' });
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
  /**
   * A word's or a phrase's sheet on a phone is low (stories LP1 to LP3), and so is the card at the word on a laptop: the
   * word's line, its buttons, the levels and the moves. The tall panel with its tabs is gone (Ane, 10 Dec): the word's page
   * in Vocabulary holds the rest, a press of the line's Vocabulary button away.
   */
  const lowFits = surface !== null && asSheet();
  /** Fix, opened from the low panel's Fix button or the F key: a step of its own, the one view besides the low one. */
  const fixing = popup !== null && fixStep.value;
  // A word's sheet on a phone is low, or as tall as the Fix step it opened needs.
  const sheetHeight: SheetHeight = !lowFits ? 'default' : fixing ? 'large' : 'low';
  /** The sheet under the finger: its height, and how far it is pushed down below the default height. */
  /**
   * `keepLow`: the drag began on the low line, which stays drawn until the finger lifts (see moveDrag).
   */
  const [pose, setPose] = useState<{ height: number; shift: number; keepLow?: boolean } | null>(null);
  /**
   * The page's height for the word it grew for (WP8), worked out once when it opens: the book scrolls the word into
   * sight once, and a message line or a grown entry afterwards neither grows the page nor scrolls the book again.
   */
  const pageFor = useRef<{ anchor: DOMRect; height: number; revealed: boolean; stop: number; tab: WordTab | null } | null>(null);
  /** The low sheet's height, measured when last drawn there (0 until then). */
  const lowHeight = useRef(0);
  /**
   * The low sheet's one line shows (LP1): at the low height, and under the finger at it or below it (the Fix step pulled
   * down on its way back to the word).
   */
  const lowShown = lowFits && (pose ? pose.keepLow === true || (lowHeight.current > 0 && pose.height <= lowHeight.current + 0.5) : sheetHeight === 'low');
  /** The low view, in a phone's sheet or a laptop's card: everything but the Fix step. */
  const lowView = lowFits ? lowShown : surface !== null && !fixing;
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
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = usePopupFocus(element, surface?.anchor);
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);

  /** The sheet's height as last drawn at its default height, for scrolling the next word clear of it. */
  const shownHeight = useRef(0);
  /** The word the sheet's height in shownHeight was drawn for (story RT1). */
  const drawnFor = useRef<DOMRect | null>(null);
  /** The height of the parts that do not scroll when last seen, to place the sheet again when it changes. */
  const fixedSeen = useRef(0);

  /**
   * A control under the card's body just pressed with a pointer (Previous, Next, a level that moves on): the
   * card's box then, the word's or the phrase's, and when. The next word's card takes the same box (`kept`),
   * so that the control is still under the pointer, and the page scrolls the next word onto the line of the
   * last one, which the card did not cover (see keepCard). On a phone the sheet keeps its place by itself.
   */
  const pressedControl = useRef<{ box: DOMRect; cramped: boolean; from: DOMRect; word: DOMRect; at: number } | null>(null);
  // `opened`: kept for a step opened in the card, which may grow it downwards (keptCardFit); after Next, never.
  const keptCard = useRef<{ anchor: DOMRect; box: DOMRect; cramped: boolean; opened?: boolean } | null>(null);
  /** A word's card height once its entry has shown, kept from tab to tab while the same word is open. */
  const heldHeight = useRef<{ anchor: DOMRect; height: number; fromWord: number } | null>(null);
  /** The side of the word's sentence the card took, kept while the same word is open. */
  const sideOf = useRef<{ anchor: DOMRect; side: CardSide | null } | null>(null);

  /** The reader's scroller while it scrolls the word clear of the sheet; its scroll events do not close the popup. */
  const ownScroll = useRef<HTMLElement | null>(null);
  /** Stops the book's own scroll on its way (reveal), where it has got to. */
  const stopScrolling = useRef<() => void>(() => {});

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
  const keptPage = (room: Parameters<typeof pageSheetHeight>[0], area: Parameters<typeof pageSheetHeight>[1], word: Parameters<typeof pageSheetHeight>[2], need = 0, content?: number) => {
    const most = room.bottom - room.top - GAP;
    const kept = pageFor.current;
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
      if (Math.abs(height - kept.height) > 0.5 || tab !== kept.tab) pageFor.current = { ...kept, height, tab, revealed: height > kept.height + 0.5 && (keepsWord || height <= kept.stop) ? false : kept.revealed };
      return pageFor.current!.height;
    }
    const stop = Math.max(pageSheetHeight(room, area, word), Math.min(most, need));
    if (surface) pageFor.current = { anchor: surface.anchor, height: stop, revealed: false, stop, tab: null };
    return stop;
  };

  const place = () => {
    const el = element.current;
    const inner = body.current;
    if (!surface || !el || !inner) return;
    // The height the content needs, also while the body scrolls (or the whole popup, when cramped).
    const needed = neededHeight(el, inner, placement?.cramped ?? false);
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
      // As tall as what it holds, up to the room's height, standing on the room's foot: the levels and ‹ Close › stay
      // under the thumb from word to word, and no empty band opens between the buttons and the levels (10 Dec).
      return setPlacement({ left: pin.left, width: pin.width, bottom: pin.top + pin.height, maxHeight: pin.height, sheet, cramped: pin.height < fixed });
    }
    if (cardBeside.value) cardBeside.value = null;
    const keep = keptCard.current;
    if (!sheet && keep?.anchor === surface.anchor) {
      const { box, cramped, opened } = keep;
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
      return setPlacement({ left: box.left, width: box.width, ...(asPanel ? keptCardFit(box, needed, shown, room, area, opened) : fitted(box.bottom, box.height, needed)), sheet, cramped });
    }
    // Writing in the Fix step's field with a phone's keyboard up (the visible area is shorter than the page): the sheet
    // stands on the keyboard and leaves the levels and the moves out (CSS) so that the field shows.
    if (sheet && asPanel && wordTab.value === 'fix' && area.bottom < layoutHeight() - 1) {
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, room.bottom - room.top - GAP), sheet, cramped: false, overKeyboard: true });
    }
    if (sheet && lowShown) {
      // The low sheet (LP1): as tall as its line, its state line and its band, on the bottom of the room, so that a
      // state line coming makes it grow upwards only (LP5).
      const maxHeight = Math.max(0, room.bottom - room.top - GAP);
      const large = keptPage(room, area, word);
      return setPlacement({ left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight, sheet, cramped: false, large, ...(restFloor.current > 0 && { rest: restFloor.current }) });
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
      // The Fix step a word's low sheet opened stops under the word's line, as tall as what it holds once drawn there.
      const large = surface.vertical ? maxHeight : lowFits && popup ? keptPage(room, area, word, least, sheetHeight === 'large' && !pose && fixed > 0 ? contentHeight(inner, fixed) : undefined) : largeSheetHeight(room, area, maxHeight);
      setPlacement({ ...placed, maxHeight, sheet, cramped: maxHeight < least, large, ...(rest !== undefined && { rest }) });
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
      // A right-to-left book's card lines up with the word's right edge, where its lines start.
      const rtl = !surface.vertical && reader.rtl?.value === true;
      const fits = kept !== undefined && kept !== null && sentence !== null && placeCard(word, room, area, height, false, cardLeast, sentence, kept, rtl).maxHeight >= Math.min(height, cardCap(area, height));
      if (sentence && !fits) sideOf.current = { anchor: surface.anchor, side: cardSide(word, room, area, height, sentence, least) };
      const beside = placeCard(word, room, area, height, surface.vertical, cardLeast, sentence, sentence ? sideOf.current!.side : undefined, rtl);
      // Beside a column of vertical text, the card's edges stand in the gaps between columns (story VR11).
      const placed = surface.vertical ? { ...beside, ...betweenColumns(beside, word) } : beside;
      // A word's card keeps its controls in view while they fit, however little of the body is left (a phone on its
      // side); only where they do not fit does the whole card scroll.
      // Held where it was, too: its top as far from the word as it was when the height was held.
      if (locked !== null && placed.maxHeight >= locked) {
        const top = word.top + heldHeight.current!.fromWord;
        const { up: grown, down } = tabGrowth(top, locked, needed, word, room, area, placed.left, placed.width);
        return setPlacement({ left: placed.left, width: placed.width, ...fitted(top + locked + down, locked + grown + down, needed), sheet, cramped: false });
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
    // In the Fix step its own height counts, which the sheet may not be drawn at yet (it grows for its body's lines).
    // A view grown past the stop under the word's line covers the word on purpose: the word is kept clear of the stop only.
    const kept = pageFor.current;
    const page = sheetHeight === 'large' && kept?.anchor === surface.anchor ? room.bottom - (kept.tab === 'fix' || kept.tab === null ? kept.height : Math.min(kept.height, kept.stop)) : Infinity;
    const sheetTop = Math.min(page, drawn ? drawn.top : room.bottom - guess) - messageLineHeight();
    // The start dot stands above the word's line (end-handles.ts): it is kept clear of the book's bar too (walk of 6 Dec).
    const wanted = revealScroll(popup ? wordOrExpression(word, room.top + END_DOT_ROOM_PX, sheetTop) : word, { ...room, top: room.top + END_DOT_ROOM_PX }, sheetTop);
    if (wanted === 0) return;
    const delta = Math.max(-scroller.scrollTop, Math.min(wanted, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (Math.abs(delta) < 1) return;
    ownScroll.current = scroller;
    stopScrolling.current();
    let stop = () => {};
    // The reader's own wheel or finger takes over from the scroll.
    const cancel = () => {
      stop();
      for (const name of ['wheel', 'touchstart'] as const) scroller.removeEventListener(name, done);
    };
    const done = () => {
      cancel();
      if (ownScroll.current !== scroller) return;
      ownScroll.current = null;
      latestPlace.current();
    };
    for (const name of ['wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
    stopScrolling.current = cancel;
    // Smoothly, so that the reader sees the text move up out from under the panel, or on to the next word, and where
    // it went (Ane, 10 Dec). It starts in the next frame and moves most at first, so stepping still answers at once.
    stop = scrollBySmoothly(scroller, delta, done);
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
    stopScrolling.current();
    // Smoothly, as the phone's book moves for its sheet (reveal).
    stopScrolling.current = scrollBySmoothly(scroller, word.top + word.height / 2 - (room.top + room.bottom) / 2, () => {
      if (ownScroll.current === scroller) ownScroll.current = null;
    });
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
  /**
   * Translate the sentence pressed on a laptop card: the card keeps its box, as after Next, so that it grows upwards
   * for the translation (the book scrolling the word up when the card is under it) and the button stays under the
   * pointer (press in place).
   */
  const holdCard = () => {
    const el = element.current;
    if (!surface || !el || asSheet() || surface.vertical || !placement || placement.sheet) return;
    keptCard.current = { anchor: surface.anchor, box: el.getBoundingClientRect(), cramped: placement.cramped ?? false, opened: true };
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
  useEffect(() => () => stopScrolling.current(), []);
  useLayoutEffect(keepCard, [surface?.anchor]);
  useLayoutEffect(reveal, [surface?.anchor]);
  // A message appearing above the sheet (a level just set, with its Undo) must not cover the word: the text moves
  // once, by the least that shows it, only when it would (Ane, 7 Dec).
  const messageShown = panelMessageShown();
  useLayoutEffect(() => {
    if (messageShown) reveal();
  }, [messageShown]);
  const messageBelow = useMessageBelow(element, liveRect, messageShown, placement, surface?.anchor);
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

  // The visible area changed (a turned phone, an on-screen keyboard): placed again, and a focused field shown again.
  useViewportChange(surface !== null, () => {
    revealFocus.current = true;
    keptCard.current = null;
    latestPlace.current();
  });

  // The text laid out again (its size, line spacing or justification changed): the word moves without a scroll when
  // the page stays at its chapter's start (reader holdPlace), so the card and the outline follow it here, once the
  // new layout is drawn (edge-wordmode:changingTextSizeAndThemeWithAPopupOpen).
  const textLayout = `${fontSize.value}|${lineSpacing.value}|${justify.value}`;
  const laidOutAt = useRef(textLayout);
  useEffect(() => {
    if (laidOutAt.current === textLayout) return;
    laidOutAt.current = textLayout;
    if (surface === null) return;
    const frame = requestAnimationFrame(() => {
      redrawOutlines();
      keptCard.current = null;
      latestPlace.current();
    });
    return () => cancelAnimationFrame(frame);
  }, [textLayout]);

  useTapOutside(surface !== null, {
    element,
    scroller: liveScroller,
    close,
    // The reader scrolling the word clear of the sheet (see reveal) places the sheet when it ends.
    ownScroll: (event) => ownScroll.current !== null && event.target === ownScroll.current,
    // A scroll does not end the mode: the card follows its word while the word is in the room between the bars.
    onPageScroll: () => {
      if (asSheet()) return;
      // A kept card stays where it is while its word is clear of it; once the word is under it, it follows the word again.
      if (keptCard.current && !clearOfCard(keptCard.current.box)) keptCard.current = null;
      const word = liveRect();
      const room = roomBetweenBars(visibleArea());
      if (word && word.bottom > room.top && word.top < room.bottom) latestPlace.current();
    },
  });

  /**
   * The sheet's height as drawn, low or the whole panel, measured for drags that start at another height and for
   * scrolling the next word clear of it. Not while it settles, when it is drawn at a height on the way: once it has.
   */
  const measureDrawn = () => {
    const el = element.current;
    if (!el || !placement?.sheet || 'settling' in el.dataset) return;
    // The Fix step a word's low panel opened: a word lower than its top is scrolled up once, by the least.
    const page = pageFor.current;
    if (sheetHeight === 'large' && lowFits && popup && !pose && drawnFor.current === surface?.anchor && page?.anchor === surface?.anchor && !page.revealed) {
      page.revealed = true;
      reveal();
    }
    if (sheetHeight === 'large' || pose || placement.overKeyboard) return;
    const height = el.getBoundingClientRect().height;
    const changed = drawnFor.current !== surface?.anchor || Math.abs(height - shownHeight.current) > 0.5;
    shownHeight.current = height;
    if (lowShown) lowHeight.current = height;
    else restHeight.current = height;
    // The foot margin of a vertical page keeps room for the low panel without its state line, with a definition of
    // the most lines it shows (VR1): a longer definition than this word's then covers no text and moves none.
    const growth = lowShown && surface?.vertical ? lowDefinitionGrowth(el) : null;
    if (growth !== null) keepWordInColumns(liveRect, liveScroller, () => lowPanelDrawn(height - stateHeight(el) + growth));
    drawnFor.current = surface?.anchor ?? null;
    // Drawn for a new word, or grown for a longer definition: the word is kept clear of the sheet as drawn, by the
    // least scroll (story RT1); reveal does nothing when it is clear.
    if (changed) reveal();
  };
  const latestMeasure = useRef(measureDrawn);
  latestMeasure.current = measureDrawn;
  /** The sheet at rest, drawn for this word, grew by itself: the word is kept clear of it as drawn now. */
  const keepWordClear = () => {
    const el = element.current;
    if (!el || !placement?.sheet || 'settling' in el.dataset || sheetHeight === 'large' || pose || placement.overKeyboard) return;
    if (drawnFor.current !== surface?.anchor) return;
    reveal();
  };
  const latestKeepClear = useRef(keepWordClear);
  latestKeepClear.current = keepWordClear;
  // Whatever grows the sheet (a sentence's translation, a longer definition arriving, a note), it is measured again
  // and the word kept clear above it: the word and its line stay in view while the panel is open (Ane, 10 Dec). Not
  // every growth renders this component (Translate the sentence grows the line inside it), so its size is watched.
  /** The sheet's spring to a new height while it runs, and the placement it was going to. */
  const running = useRef<{ animation: Animation; placed: string } | null>(null);
  // Placed again while the spring runs (Fix opened: its list, once drawn, sizes the page anew), the spring goes on
  // from where it has got to towards the new height. Before, it ran to the old height and the sheet then jumped by the
  // difference (frame by frame, 10 Dec: Fix rose to 487 px, then dropped to 406 px).
  useLayoutEffect(() => {
    const run = running.current;
    const el = element.current;
    if (!run || !el || !placement?.sheet) return;
    if (JSON.stringify(placement) === run.placed) return;
    const box = el.getBoundingClientRect();
    const shift = new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).m42;
    run.animation.onfinish = run.animation.oncancel = null;
    run.animation.cancel();
    running.current = null;
    delete el.dataset.settling;
    settleFrom.current = { height: box.height, shift, speed: 0 };
  });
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
    running.current = { animation: settling, placed: JSON.stringify(placement) };
    settling.onfinish = settling.oncancel = () => {
      if (running.current?.animation === settling) running.current = null;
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
    // Low ends the Fix step (Back, the back gesture, a pull down); large opens it.
    if (to === 'low' && fixStep.peek()) {
      fixStep.value = false;
      wordTab.value = 'here';
    } else if (to === 'large') {
      fixStep.value = true;
      if (wordTab.peek() === 'here') wordTab.value = 'fix';
    }
  };

  const { onPointerDown, onClickCapture } = useSheetDrag({
    element,
    body,
    placement,
    surface,
    popup: popup !== null,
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
  // In the Fix step, the back gesture goes back to the word's low panel first.
  useBackCloses(fixing, () => settleSheet('low'));

  // An entry this session has already read or stored shows in the first frame, without placeholders.
  const result = popup ? (popup.result ?? peekedResult(popup)) : null;
  const slow = useSlowLookup(popup, result);
  useFootKeptAsTheAnswerArrives({ element, surface, placement, answerPending: popup !== null && result === null, liveRect, liveScroller, place: () => latestPlace.current() });

  // Fix picked (the F key, story FX1): the panel opens the Fix step, on a phone as tall as its rows need.
  const fixPicked = wordTab.value === 'fix';
  useEffect(() => {
    if (!fixPicked || !popup || fixStep.peek()) return;
    settleSheet('large');
  }, [fixPicked]);
  // Fix is a step of its own (Ane, 10 Dec): no levels, "‹ Back" to the word's low panel, and from the definitions its
  // "does not fit" row opens, "‹ Fix" back to the list. Back, the back gesture or a pull down ends the step.
  const panelStep = !fixing
    ? null
    : wordTab.value === 'fix'
      ? { label: 'Back', name: 'Back to the word', onBack: () => settleSheet('low') }
      : { label: 'Fix', name: 'Back to the Fix list', onBack: () => (wordTab.value = 'fix') };
  // From the definitions Fix opened, the back gesture goes back to the Fix list first.
  useBackCloses(fixing && wordTab.value !== 'fix', () => (wordTab.value = 'fix'));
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

  // The scrolling part starts at the top for every word and phrase, when the definition arrives after its
  // placeholder; staying on the word (marking it) keeps its place.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [surface?.anchor, result === null]);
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
  // A card grows for its Fix and Forms tabs (fixGrowth): placed again when what the tab shows changes (a tool opens). So does the
  // page a phone's low word panel grew into, which is as tall as what its tab holds (keptPage): a family or a
  // definition that arrives after the tab opened grows it.
  // And the low panel, grown by what came into its line (a sentence's translation) with no render here: the word and its
  // line are kept in view above it (Ane, 10 Dec).
  useMoreBelow(body, () => {
    if (asSheet() ? lowFits && sheetHeight === 'large' && !lowShown : fixing) latestPlace.current();
    else if (asSheet() && lowShown) latestKeepClear.current();
  });

  useOfflineNotice();
  useFetchAhead();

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

  // The dialog is named by the word or the phrase as shown (in the book's language), after a fixed part in English.
  return (
    <div
      ref={element}
      class={['hl-popup', placement?.sheet && 'hl-popup-sheet', placement?.sheet && sheetHeight === 'large' && 'hl-popup-sheet-large', fixing && !lowView && 'word-panel-fix-step', placement?.cramped && 'hl-popup-cramped', messageBelow && 'word-panel-message-below', placement?.overKeyboard && 'word-panel-over-keyboard', lowShown && 'word-panel-low-sheet', lowView && !placement?.sheet && 'word-panel-low-card', fixPicked && 'word-panel-fixing', pose && 'hl-popup-dragged', 'word-panel'].filter(Boolean).join(' ')}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={`${POPUP_KIND_ID} ${POPUP_NAME_ID}`}
      style={style}
      {...pressesNoted(onPointerDown)}
      onClickCapture={onClickCapture}
    >
      <SinksWhenClosed element={element} />
      <span id={POPUP_KIND_ID} hidden>
        {popup ? 'Definition of' : 'Phrase:'}
      </span>
      <PanelMessage />
      <PanelTopRow edge={wordModeNote.value ? edgeText(wordModeNote.value) : null} />
      {!popup ? (
        // Low, as a word's low panel (Ane, 10 Dec: the phrase's looked like another panel), in a sheet or a card.
        <PhraseSheet phrase={phrase!} onResize={settle} onHold={holdCard} bodyRef={body} />
      ) : lowView ? (
        // The low panel (LP1): the one line, its buttons, the levels and the moves. Its Vocabulary button opens the word's
        // page, which holds everything else (Ane, 10 Dec).
        <PopupLayout
          head={null}
          corner={null}
          bodyRef={body}
          controls={<PanelControls word={popup.word} marks={wordMarks(popup.word)} noLevel={whyNoLevel(popup.word)} onStopIgnoring={ignoredHere(popup.word) ? toggleName : null} />}
        >
          <WordPanelBody
            popup={popup}
            result={result}
            onResize={settle}
            onHold={holdCard}
            low={{
              covered: (recall.value?.word === popup.word && recall.value.anchor === popup.anchor && !recall.value.shown) || (definitionShown.value === 'tap' && tappedFor !== popup.anchor),
              onShow: () => {
                setTappedFor(popup.anchor);
                if (recall.value?.anchor === popup.anchor) showRecalled();
              },
              // Fix picked: the effect on fixPicked opens the Fix step.
              onFix: () => (wordTab.value = 'fix'),
            }}
          />
        </PopupLayout>
      ) : (
        // The Fix step: the word, the Fix list (or the definitions or the note it opened), "‹ Back" and Close.
        <PopupLayout
          head={
            <PanelHead
              heading={<Heading popup={popup} phonetic={headPhonetic(popup, result)} />}
              say={popup.printed ?? popup.context?.printed.trim() ?? popup.word}
              lang={language.value}
              wordClass={headClass(popup, result)}
            />
          }
          corner={null}
          bodyRef={body}
          controls={<PanelControls word={popup.word} marks={wordMarks(popup.word)} noLevel={whyNoLevel(popup.word)} onStopIgnoring={ignoredHere(popup.word) ? toggleName : null} step={panelStep} />}
        >
          <WordPanelBody popup={popup} result={result} onResize={settle} />
        </PopupLayout>
      )}
      {/* The sheet's own live region, there while the sheet is: the state line, and for a word when its lookup has
          finished (empty while it runs, so that opening says nothing extra); for a phrase, its translation's progress. */}
      <LiveRegion text={popup ? wordSaid(result, slow) : phraseSaid(phrase!)} />
    </div>
  );
}

/** The header's word class and dictionary form, for the meaning Here shows. */

/**
 * A laptop card under its word, opened with a pointer before its definition arrived, keeps its levels where they were
 * drawn: as the answer grows the card, the book scrolls up by as much, so that the word, its sentence and the card move
 * up together and the card's foot stays under the pointer (Ane's rule: a control never moves under the pointer). Full
 * browser run, 21 Dec 2026: the levels moved 28 px down as the answer and the verb form's line arrived.
 */
function useFootKeptAsTheAnswerArrives({ element, surface, placement, answerPending, liveRect, liveScroller, place }: {
  element: RefObject<HTMLDivElement | null>;
  surface: { anchor: DOMRect; vertical?: boolean } | null;
  placement: SheetPlacement | null;
  answerPending: boolean;
  liveRect: () => DOMRect | null;
  liveScroller: () => HTMLElement | null;
  place: () => void;
}): void {
  const footHeld = useRef<{ anchor: DOMRect; bottom: number } | null>(null);
  useLayoutEffect(() => {
    const el = element.current;
    if (!surface || !el || !placement || placement.sheet || surface.vertical) return;
    const held = footHeld.current;
    if (held?.anchor !== surface.anchor) {
      footHeld.current = null;
      // Only once drawn where this word's placement put it, under the word, not where the last word's card stood.
      if (answerPending && lastInput() === 'pointer' && 'top' in placement && Math.abs(el.getBoundingClientRect().top - placement.top) < 1) {
        footHeld.current = { anchor: surface.anchor, bottom: el.getBoundingClientRect().bottom };
      }
      return;
    }
    if (answerPending) return;
    // Once, as the answer is drawn: after that the card follows its word as the reader scrolls.
    footHeld.current = { anchor: surface.anchor, bottom: Number.POSITIVE_INFINITY };
    const grown = el.getBoundingClientRect().bottom - held.bottom;
    const word = liveRect();
    const scroller = liveScroller();
    if (!(grown >= 1) || !word || !scroller) return;
    const room = roomBetweenBars(visibleArea());
    const shift = Math.floor(Math.min(grown, word.top - (room.top + GAP + END_DOT_ROOM_PX), scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (shift < 1) return;
    scroller.scrollBy({ top: shift, behavior: 'auto' });
    place();
  });
}

function headClass(popup: DefinitionPopupState, result: LookupResult | null): string {
  const span = pressedWordSpan();
  const { senses, here } = panelSenses(popup, result, span ? sentenceParts(span, language.value) : null);
  const shown = wordClass(entryOf(result), popup.lookup ?? popup.word, senses[here] ?? null);
  return popup.printed === undefined ? shown : shown.split(' · ')[0]!;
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
  // A word the reader ignored is kept as a name (corrections.ts) or set aside (not-for-me.ts): Stop ignoring stands beside this.
  if (ignoredHere(word)) return 'You ignored this word, so it has no level.';
  if (span.dataset.name !== undefined) return 'Names don’t get a level.';
  if (span.dataset.grammar !== undefined) return 'Grammar words like this don’t get a level, so they never count as new words.';
  if (span.dataset.skip !== undefined) return 'This doesn’t get a level, so it never counts as a new word.';
  return null;
}

/** Whether the reader ignored the word pressed (a name they set aside, or a word from another language). */
function ignoredHere(word: string): boolean {
  const span = pressedWordSpan();
  if (span === null || span.dataset.word !== word) return false;
  return storedName(language.value, span.textContent ?? word, word) !== null || isNotForMe(language.value, word);
}

/** The word's own sense here, as the line shows it outside an expression: what the expression's card leaves the line. */
function ownSenseHere(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null): Sense | null {
  const { senses, here } = panelSenses(popup, result, around, null);
  return senses[here] ?? null;
}

/**
 * The word's meanings and the one Here shows (F1): the reader's own pick; else the one that fits the word in its
 * sentence, by the class the analyser gave it and the sentence's translation once this device has made it
 * (sense-fit.ts); else the dictionary's first.
 */
function panelSenses(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null, expression: ExpressionAt | null = null): { senses: Sense[]; here: number; chosen: boolean } {
  const lang = language.value;
  const found = entryOf(result);
  const translations = knownSentenceTranslations(around, lang);
  // A pronoun of the verb's own person before it offers the pronominal verb's senses first ("me acuerdo": to remember).
  const entry = found && entryWithPronominal(found, knownPronominal(around, lang, found), translations);
  const own = [...wordSenses(entry, popup.gloss, popup.senses, vocabulary.levelWord(lang, popup.word)), ...(entry ? [] : partSenses(popup.partEntries ?? []))];
  // A word read inside a fixed expression means the expression's meaning there, first ("a través de": through).
  const phrase: Sense[] = expression && !own.some((sense) => sense.text === expression.definition) ? [{ text: expression.definition, partOfSpeech: '', of: expression.text, expression: true }] : [];
  // An idiom that may be meant word by word comes after the word's own meanings and is not chosen for it
  // (expression-meaning.ts: "bajó la cabeza" may be lowered her head).
  const senses = expression?.uncertain ? [...own, ...phrase] : [...phrase, ...own];
  const picked = pickedSense(lang, popup.word);
  // Inside an expression the expression's meaning comes first, whatever sense was picked for the word alone (Ane, 11
  // Dec: "om" picked as "about" stayed "about" in "det du ba meg om").
  if (phrase.length > 0 && !expression?.uncertain) return { senses, here: 0, chosen: true };
  // A compound with no entry of its own is shown by its parts side by side: the sentence fitting one part's meaning
  // made that part's look like the word's (Norwegian utslag "outcome" showed "slag: a hit", round 15 check, 14 Dec 2026).
  if (picked === null && !entry && (popup.partEntries?.length ?? 0) > 1) return { senses, here: 0, chosen: false };
  const fitted = picked === null && senses.length > 1 ? fittingSense(senses, translations, classAfterPronoun(around, lang, found)) : -1;
  // The verb beside "sie" says whether it is she, they or the polite you, more surely than the translation's
  // reading of a word it may leave unmarked (pronoun-person.ts); an object's sense the translation chose stays.
  const byVerb = picked === null && (fitted < 0 || isPersonSense(senses[fitted])) ? senseByVerb(senses, around, lang) : -1;
  if (byVerb >= 0) return { senses, here: byVerb, chosen: true };
  if (fitted >= 0) return { senses, here: fitted, chosen: true };
  // Which of the spelling's dictionary words it is, by what follows it ("de la en plan": legge, not la).
  const framed = picked === null && around ? lemmaByFrame(lang, around.word, around.after) : null;
  const ofFramed = framed === null ? -1 : senses.findIndex((sense) => (sense.of ?? entry?.word)?.toLowerCase() === framed && !sense.expression);
  if (ofFramed >= 0) return { senses, here: ofFramed, chosen: true };
  // HiLight's own short definition, first in the list, already is the grammar word's (round 8).
  const grammar = picked === null && !senses[0]?.ownSense && grammarWords(lang)(popup.word) ? grammarWordSense(senses, knownLevelWord(lang, popup.word)) : -1;
  if (grammar >= 0) return { senses, here: grammar, chosen: true };
  // A sense the dictionary gives only inside a phrase that does not stand here is not the first guess: Danish bakket
  // in "bakket ud" (backed out) is no "bakke op" (to back up), round 13 (phrase-senses.ts).
  const outside = (sense: Sense) => !!around && senseOutsideItsPhrase(sense.text, around.sentence, around.word);
  const free = picked === null && senses[0] && outside(senses[0]) ? senses.findIndex((sense) => !outside(sense)) : -1;
  if (free > 0) return { senses, here: free, chosen: false };
  // Only the reader's own pick says which sense is meant; the dictionary's first is a guess.
  return { senses, here: hereIndex(senses, picked), chosen: picked !== null };
}

/**
 * The word whose level the word shows, where the language's table of forms knows the word; undefined where it does not
 * (Hindi has no table, so दे's level word is दे itself, which says nothing about whether it is देना's form).
 */
function knownLevelWord(lang: string, word: string): string | undefined {
  return tableForm(lang, word) === null ? undefined : vocabulary.levelWord(lang, word);
}

/**
 * What the word's line offers about names (NM2, NM3, NM5), and the dashed outline on the page around a guessed name of
 * several words while it is offered. Null while `result` is null: the line is not shown.
 */
/**
 * The hanja beside a Korean word: those of the sense the analyser picked (면 面 "side"), where the dictionary page
 * puts a look-alike first (綿 "cotton"); else the page's. Only for a reader who reads hanja (WP2).
 */
function shownHanja(picked: string | undefined, page: string | null): string | null {
  return picked && showsHanja.value === true ? picked : page;
}

function useLineName(popup: DefinitionPopupState, span: HTMLElement | null, result: LookupResult | null, hasDefinition: boolean | null): LowName | null {
  const lang = language.value;
  const context = popup.context;
  const shown = result !== null && context !== undefined;
  const taken = shown && (storedName(lang, context.printed, popup.word) !== null || isNotForMe(lang, popup.word));
  const guess = shown && !taken ? guessName(span, lang, hasDefinition) : null;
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

/**
 * The panel's body: the low line (LP2), or in the Fix step the Fix list and the definitions or the note it opened.
 */
function WordPanelBody(props: {
  popup: DefinitionPopupState;
  result: LookupResult | null;
  onResize(): void;
  /** Just before the sentence's translation opens (see LowActions). */
  onHold?: () => void;
  /** The low line: whether its definition is covered, and what its buttons do. Not given in the Fix step. */
  low?: { covered: boolean; onShow(): void; onFix(): void };
}) {
  const { popup, result, onResize, onHold, low } = props;
  const lang = language.value;
  const entry = entryOf(result);
  const span = pressedWordSpan();
  const shownWindow = span ? sentenceWindow(span, lang) : null;
  // The sentence, translated where this device can without asking, picks the sense and stands in for a missing entry.
  const around = span ? sentenceParts(span, lang) : null;
  const translations = useSentenceTranslations(around, lang);
  // Without the translation on this device, the next chapter end offers it once (translation-invite.ts).
  useEffect(() => void wordLookedUp(lang), [lang, popup.word]);
  usePronominalLookup(around, lang, entry);
  // A machine-translated expression definition gives way to how the sentence's translation reads the expression.
  // Also for a word printed in another form than it is saved under (ならない, saved as なる): a grammar pattern's own
  // words are often such forms.
  const expression = useExpressionForSentence(expressionHere(span, lang), around?.sentence ?? null, lang);
  const { senses, here, chosen: senseChosen } = panelSenses(popup, result, around, expression);
  // The word in focus wears the level of the word whose meaning the panel shows here (context-word.ts): its dictionary
  // form's, or its own when the meaning is its own ("una mata", a shrub, not a form of matar). An expression's meaning
  // leaves it its usual word's: an expression's level is a phrase's, kept when it is saved as one.
  const shown = senses[here] ?? null;
  const inExpression = shown?.expression === true && expression !== null;
  const chosen = popup.printed === undefined && !inExpression ? (shownLemma(entry, popup.lookup ?? popup.word, shown) ?? (isOwnMeaning(entry, shown) ? popup.word : null)) : null;
  // The expression's words wear a dashed outline on the page while its meaning shows, as a guessed name's do.
  // Before the sheet is measured, which keeps the whole expression clear above it (see pressedExpressionRect).
  useLayoutEffect(() => {
    if (!inExpression) return;
    showExpressionOfPressed(expressionWords(expression));
    return () => showExpressionOfPressed(null);
  }, [inExpression, expression?.firstSpan, expression?.lastSpan]);
  useEffect(() => {
    if (!inExpression || !low) return;
    drawGuessOutline(expression.firstSpan, expression.lastSpan);
    return clearGuessOutline;
  }, [inExpression, expression?.firstSpan, expression?.lastSpan, low !== undefined]);
  const vocabularyNow = vocabularyVersion.value;
  // Before the panel is painted: in an effect, the level row showed the spelling's own level for a frame or two after
  // Next word, then the word's it follows here (Ane's recording, 13 Dec 2026: "redonda" flashed New, then Learning).
  useLayoutEffect(() => {
    void vocabularyNow;
    followHere(lang, span, chosen);
  }, [lang, span, chosen, vocabularyNow]);
  useEffect(() => () => followHere(lang, null, null), [lang]);
  // Whatever kept the dictionary from giving a definition, the sentence translation stands in where there is one.
  // So does it where every definition is one hardly used now and the translation's word for it fits none (través
  // outside "a través de": "(uncommon) bend, turn").
  // A preposition outside an expression means what the words around it make it mean ("venter på": waiting for), so
  // the translation's word for it stands in whenever it fits none of its senses, and with no translation to choose,
  // its usual senses show side by side instead of one as if it were certain (preposition-senses.ts).
  const preposition = !inExpression && pickedSense(lang, popup.word) === null && entry !== null && isPreposition(lang, popup.word, senses);
  const fitsNone = !inExpression && pickedSense(lang, popup.word) === null && entry !== null && (preposition || onlyRareSenses([...entry.definitions, ...(entry.lemmaDefinitions ?? [])])) && translationFitsNoSense(senses, translations);
  const range = preposition && !senseChosen ? prepositionRange(senses) : null;
  const printed = popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  // The translation keeps the word as printed and none of its senses fits there: a name, which the line offers as one
  // in place of a dictionary sense that cannot be meant (round 9: Baba is not "drool"). The senses stay on the Meanings tab.
  // Only where the dictionary answered with the word in lower case (a capitalised page such as Marco's says more), and
  // inside a sentence unless the book shows it is a name (Spanish "Hala," opening a sentence is come on). Never a
  // grammar word, which at most opens a name of several words (Dutch "De Post": De is still "the").
  const lowerPage = entry !== null && entry.word.charAt(0) === entry.word.charAt(0).toLowerCase() && !grammarWords(lang)(popup.word);
  const inside = isBookName(lang, printed) || (popup.context !== undefined && !opensSentence(popup.context.before));
  const keptName = lowerPage && inside && !inExpression && pickedSense(lang, popup.word) === null && translationKeepsName(printed, senses, translations);
  // Never for a name: the translation's words around a name are not its definition ("Thuli has short", round 9).
  const machine = result !== null && (senses.length === 0 || fitsNone) && !keptName && !looksLikeName(lang, popup, printed) ? wordFromSentence(translations) : null;
  const name = useLineName(popup, span, low ? result : null, keptName ? false : senses.length > 0 || definitionFound(result));
  // The low line's head facts (WP4), from the page of the dictionary form as the dictionary spells it (German nouns keep
  // their capital). Asked for here, before the branches, so that the hooks run in the same order every time.
  const lowSense = low ? (senses[here] ?? null) : null;
  const lowBase = low ? lowFacts(popup, result, lowSense).base : undefined;
  // Until the dictionary answers, the word as shown stands in, so that the tables on the device can give its article at once.
  const lowGuess = low && !result?.ok ? (lowBase ?? popup.lookup ?? popup.word) : null;
  // A word shown as a name takes no article (17 Dec 2026: "la Ximena"), whatever class the dictionary gives its page.
  const shownAsName = name?.kind === 'name' || keptName || popup.properNoun === true;
  const head = useHeadFacts(lang, low && result?.ok ? (lowBase ?? entry?.word ?? null) : null, lowSense?.partOfSpeech || null, lowGuess, shownAsName);
  // The parts row (WP1): not for a word the reader knows, whose parts they need no help with.
  // Neither waits for the dictionary: the family file is on the device (walkthrough, root cause 2).
  const wordParts = useWordParts(lang, low && vocabulary.level(lang, popup.word) !== KNOWN ? (lowBase ?? entry?.word ?? popup.word) : null);
  // A verb in another form says what the form adds, as Japanese and Korean endings do (word panel family round, 17 Dec):
  // only where the word has no row of its own, and only on the word's own line, not an expression's.
  // A word with other words written onto it names them (joined-row.ts); its own form is read without them.
  const split = low && !inExpression ? joinedSplit(lang, printed, entry?.word ?? null, lowBase ?? entry?.word ?? null, lowSense?.partOfSpeech ?? null) : null;
  const formRow = useFormRow(lang, low && !inExpression ? (split?.core ?? printed) : null, low && !inExpression ? (lowBase ?? null) : null, entry);
  // A Japanese verb whose end is a pattern's names the pattern in that row: 変えなければ, "must", not 〜ない + 〜ば.
  const parts = split ? joinedRow(split, formRow) : (lowRow(wordParts, span, inExpression ? null : patternEndHere(span, lang), lowSense?.partOfSpeech || null) ?? formRow);
  // A word's hanja from the Korean family file when its dictionary page gave none, so that every word shows them alike (root cause 6).
  const fileHanja = useFamilyHanja(lang, low ? (lowBase ?? entry?.word ?? popup.word) : null);
  if (low) {
    const sense = keptName ? null : range !== null ? { text: range, partOfSpeech: senses[here]?.partOfSpeech ?? '' } : (senses[here] ?? null);
    // A word's two dictionary forms are chosen on the Fix screen only, never on the line (Ane, 10 Dec).
    const facts = lowFacts(popup, result, sense);
    return (
      <LowLine
        word={popup.joined ?? printed}
        lang={lang}
        facts={{ ...facts, ...head, hanja: shownHanja(popup.hanja, head.hanja ?? fileHanja) }}
        result={result}
        sense={machine ? null : sense}
        ownSense={inExpression ? ownSenseHere(popup, result, around) : null}
        machine={machine}
        expression={inExpression ? { text: expression.text, printed: expression.printed, definition: expression.definition, slots: slotWordsHere(expression, lang), pattern: shownPattern(expression, lang), onShow: () => showWholePhrase(expression) } : null}
        covered={low.covered}
        onShow={low.onShow}
        onVocabulary={openCardInVocabulary}
        name={name}
        actions={{ say: printed, sentence: shownWindow?.sentence ?? null, onFix: low.onFix, onResize, onHold, lists: { lang, item: vocabulary.levelWord(lang, popup.word) } }}
        parts={parts}
      />
    );
  }
  switch (wordTab.value) {
    case 'meanings':
      return (
        <MeaningsView
          word={popup.word}
          entry={entry}
          result={result}
          senses={senses}
          here={here}
          glossSource={popup.glossSource}
          note={
            !entry && popup.partEntries?.length ? (
              <>
                There is no dictionary entry for “<BookWord word={printed} lang={language.value} />” as a whole. Here are its parts:
              </>
            ) : undefined
          }
          after={definitionsFromFix.value ? <LookUpAnother lemma={entry?.lemma ?? popup.word} /> : undefined}
        />
      );
    default:
      return <FixTab key={`${popup.anchor.left},${popup.anchor.top}`} popup={popup} entry={entry} />;
  }
}

/**
 * What the low line says about the word before its definition (LP2): the reading of a Japanese or Chinese word, and
 * the dictionary form when it is not the word as printed (Spanish vivía: vivir), with that form's reading.
 */
function lowFacts(popup: DefinitionPopupState, result: LookupResult | null, sense: Sense | null): LowFacts {
  // Inside an expression or grammar pattern, the line names what its meaning is of: 〜なければならない, not なる.
  if (sense?.expression && sense.of) return { reading: popup.reading || undefined, base: sense.of };
  const inflected = popup.printed !== undefined;
  const base = inflected ? popup.word : shownLemma(entryOf(result), popup.lookup ?? popup.word, sense);
  return { reading: popup.reading || undefined, base: base || undefined, baseReading: (inflected && popup.wordReading) || undefined };
}

/** What the header says at a chapter's edge (story Q11): "End of chapter II". */
function edgeText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  const label = reader.partLabel.value;
  // A short label is a number ("II", "3"); a chapter's title is too long for the header's end.
  const which = label && label.length <= 6 ? `${noun} ${label}` : `this ${noun}`;
  switch (note) {
    case 'first':
      return `Start of ${which}`;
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

const SLOW_MESSAGE = 'HiLight is still waiting for the dictionary.';
/** Said once per offline period, as a notice. */
export const OFFLINE_MESSAGE =
  'You are offline. You can still read, mark words, see definitions you already looked up, and practise saved words.';

/** The cached entry of the popup's word, if this session has it in memory (see peekLookup). */
function peekedResult(popup: DefinitionPopupState): LookupResult | null {
  const entry = peekLookup(language.value, popup.lookup ?? popup.word, printedForLookup(popup));
  return entry ? { ok: true, entry } : null;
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

/** What the popup says at the end of a chapter or of the book (word-mode.ts). */
function stepText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  switch (note) {
    case 'first':
      return `Start of this ${noun}. Press Previous again to go back to the previous ${noun}.`;
    case 'book-start':
      return stopAtKnown.value ? 'This is the first word in this book.' : 'There are no more words to mark before this one in this book.';
  }
}

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  if (result.ok) return 'Definition loaded.';
  return result.reason === 'not-found' ? NO_DEFINITION : lookupFailedText(result.reason);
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
      <LevelMark level={levelHere(language.value, popup.word)}>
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
const LEAVING_PANEL = WORD_PANEL;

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

/**
 * Under the definitions Fix opened: when none fits, the word may be looked up as the wrong dictionary word (contaba as
 * something other than contar). One way in to correcting a definition (Ane, 10 Dec).
 */
function LookUpAnother({ lemma }: { lemma: string }) {
  return (
    <FixRow
      icon="search"
      title="If no definition fits, look it up as another word"
      line={`Now looked up as ${lemma}`}
      lineWords={[lemma]}
      onClick={() => {
        fixOpensOn.value = 'form';
        wordTab.value = 'fix';
      }}
    />
  );
}

/**
 * Whether the word in the panel reads as a name, so that the sentence's translation must not stand in for its
 * definition: one of the book's names (text/book-names.ts), or a word printed with a capital inside a sentence in a
 * language that keeps capitals for names (German gives every noun one).
 */
function looksLikeName(lang: string, popup: DefinitionPopupState, printed: string): boolean {
  if (isBookName(lang, printed)) return true;
  const context = popup.context;
  if (!context || primaryLanguage(lang) === 'de') return false;
  const first = printed.charAt(0);
  return first !== first.toLowerCase() && first === first.toUpperCase() && !opensSentence(context.before);
}

/**
 * A grammar pattern the word is read inside, for its card (pattern panel round, 17 Dec 2026): its pieces on the page,
 * its definition and the level it is saved with, which its own words wear. Null for a fixed expression, or where the
 * pattern is not found in its words.
 */
/** Show the whole phrase the open word is part of, in its sheet; W pressed there goes back to the word (popup-keys.ts). */
function showWholePhrase(expression: ExpressionOnPage): void {
  const from = pressedWordSpan();
  openPhrase(expression.firstSpan, expression.lastSpan, { ...(expression.pattern && { grammar: expression.pattern }), ...(from && { shownFrom: from }) });
}

function shownPattern(expression: ExpressionOnPage, lang: string): ShownPattern | null {
  const pattern = expression.pattern ? patternNamed(lang, expression.pattern) : null;
  if (!pattern) return null;
  const pieces = patternPiecesHere(expression, lang);
  if (pieces.length === 0) return null;
  void phrasesVersion.value;
  const saved = phraseStore.get(lang, phraseId(patternWords(pattern)));
  return { name: pattern.shown, pieces, definition: expression.definition, level: saved?.level ?? null };
}

/**
 * A press on the card that looks at the word, so that a card opened unasked counts as looked at (state.ts, cardUsed).
 * A level pressed, by its button or its number key, only marks the word, as the click that opened the card did.
 */
function pressesNoted(onPointerDown: (event: PointerEvent) => void) {
  return { onPointerDown: (event: PointerEvent) => (noteLookingAt(event), onPointerDown(event)), onKeyDown: noteLookingAt };
}

function noteLookingAt(event: Event): void {
  if (event.target instanceof Element && event.target.closest('.level-band')) return;
  if (event instanceof KeyboardEvent && /^(Digit|Numpad)\d$/.test(event.code)) return;
  cardUsed();
}
