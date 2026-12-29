import { useEffect, useRef, useState } from 'preact/hooks';
import { pressedWordRect, pressedWordScroller, scrollerOf } from '../pressed-word';
import { cardUsed, definition, language } from '../state';
import { toggleName, wordModeNote } from '../word-mode';
import { LiveRegion } from './LiveRegion';
import { POPUP_KIND_ID, POPUP_NAME_ID } from './popup-ids';
import { PhraseSheet } from './PhraseSheet';
import { PopupLayout } from './PopupLayout';
import { PanelHead, PanelMessage, PanelTopRow } from './word-panel/PanelHead';
import { PanelControls } from './word-panel/PanelControls';
import { ChangePanel, useChangingEndsWith } from './word-panel/own/ChangePanel';
import { LowControls } from './word-panel/own/LowControls';
import { useSlowLookup } from './word-panel/use-slow-lookup';
import { usePopupFocus } from './word-panel/use-popup-focus';
import { useFetchAhead } from './word-panel/use-fetch-ahead';
import { fixStep, recall, showRecalled, wordTab } from '../panel-state';
import { closePopup, phraseRect, shownPhrase } from '../phrase-selection';
import { definitionWaits } from '../own-word-panel';
import { useBackCloses } from '../back-closes';
import { loadedParadigms, paradigmLanguage } from '../../forms/paradigms';
import { sheetOverSlip } from '../offers';
import { useSheetDrag, type SheetPose } from './use-sheet-drag';
import { GAP, asSheet, layoutHeight, type SheetHeight, sheetStyle, type SheetPlacement } from './popup-place';
import { peekedResult } from './word-panel/panel-senses';
import { useFootKept } from './word-panel/use-foot-kept';
import { useOfflineNotice } from './word-panel/use-offline-notice';
import { SinksWhenClosed } from './word-panel/SinksWhenClosed';
import { edgeText, phraseSaid, wordSaid } from './word-panel/panel-said';
import { ignoredHere, whyNoLevel, wordMarks } from './word-panel/word-level';
import { WordPanelBody } from './word-panel/WordPanelBody';
import { Heading, headClass, headPhonetic } from './word-panel/PanelHeading';
import { holdCard } from './word-panel/kept-card';
import { usePanelMemory, type OpenPanel } from './word-panel/open-panel';
import { usePanelPlace } from './word-panel/use-panel-place';
import { useTopEdge } from './word-panel/use-top-edge';
import { usePlaceForContent } from './word-panel/use-place-for-content';
import { useSheetSpring } from './word-panel/use-sheet-spring';

/** Closes the definition, or the phrase's sheet shown in its place. */
const close = closePopup;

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
  const element = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const memory = usePanelMemory();
  const [placement, setPlacementState] = useState<SheetPlacement | null>(null);
  /** Placed again (place runs after every change of size): a placement like the one drawn draws nothing again. */
  const setPlacement = (next: SheetPlacement) => {
    const made = { ...next, madeFor: surface?.anchor };
    setPlacementState((drawn) => (drawn && sameFields(drawn, made) ? drawn : made));
  };
  /**
   * A word's or a phrase's sheet on a phone is low (stories LP1 to LP3), and so is the card at the word on a laptop: the
   * word's line, its buttons, the levels and the moves. The tall panel with its tabs is gone (Ane, 10 Dec): the word's page
   * in Vocabulary holds the rest, a press of the line's Vocabulary button away.
   */
  const lowFits = surface !== null && asSheet();
  /** Fix, opened from the low panel's Fix button or the F key: a step of its own, the one view besides the low one. */
  const fixing = popup !== null && fixStep.value;
  // A word's sheet on a phone is low, or as tall as the Fix step it opened needs.
  const sheetHeight: SheetHeight = fixing ? 'large' : 'low';
  const [pose, setPose] = useState<SheetPose | null>(null);
  /**
   * The low sheet's one line shows (LP1): at the low height, and under the finger at it or below it (the Fix step pulled
   * down on its way back to the word).
   */
  const lowShown = lowFits && (sheetHeight === 'low' || (pose !== null && memory.lowHeight.current > 0 && pose.height <= memory.lowHeight.current + 0.5));
  /** The low view, in a phone's sheet or a laptop's card: everything but the Fix step. */
  const lowView = lowFits ? lowShown : surface !== null && !fixing;
  /** The word whose definition the reader uncovered in the low line, with "Show the definition: When I tap" (LP6). */
  const [tappedFor, setTappedFor] = useState<DOMRect | null>(null);
  /** The pose as last rendered; the moves after it are written to the sheet's style directly (see onPointerMove). */
  const drawnPose = useRef(pose);
  drawnPose.current = pose;
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = usePopupFocus(element, surface?.anchor);

  // An entry this session has already read or stored shows in the first frame, without placeholders.
  const result = popup ? (popup.result ?? peekedResult(popup)) : null;
  const panel: OpenPanel = {
    element,
    body,
    popup,
    phrase,
    surface,
    placement,
    pose,
    fixing,
    sheetHeight,
    lowFits,
    lowShown,
    awaiting: phrase !== null || (popup !== null && (result === null || (paradigmLanguage(language.value) !== null && loadedParadigms(language.value) === null))),
    memory,
    liveRect: () => (popup ? pressedWordRect() : phrase ? phraseRect(phrase.words) : null),
    liveScroller: () => (popup ? pressedWordScroller() : phrase?.anchor.isConnected ? scrollerOf(phrase.anchor) : null),
  };
  const placed = usePanelPlace(panel, { focusInside, setPlacement, close });
  const { settleSheet, keepWordClear } = useSheetSpring(panel, { reveal: placed.reveal, keepClear: placed.keepClear, setPose, close });
  const followTopEdge = useTopEdge(panel);
  const { onPointerDown, onClickCapture } = useSheetDrag({ ...panel, ...memory, popup: popup !== null, drawnPose, setPose, settleSheet, reveal: placed.reveal });

  // On a phone or tablet, the back gesture closes the panel, as in an installed app (back-closes.ts).
  useBackCloses(surface !== null, close);
  const overSlip = surface !== null && asSheet();
  // The sheet lies over the page's slip: a message with a button shows above the sheet instead (offers.ts).
  useEffect(() => {
    sheetOverSlip.value = overSlip;
  }, [overSlip]);
  useEffect(() => () => void (sheetOverSlip.value = false), []);
  // In the Fix step, the back gesture goes back to the word's low panel first.
  useBackCloses(fixing, () => settleSheet('low'));

  const slow = useSlowLookup(popup, result);
  const keepFoot = useFootKept(panel, placed.placeLatest);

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
  usePlaceForContent(panel, placed, { waiting: result === null, keepWordClear, keepFoot, followTopEdge });

  useOfflineNotice();
  useFetchAhead();
  useChangingEndsWith(surface !== null);

  if (!surface) return null;
  const style = placedStyle(surface.anchor, placement, sheetHeight, pose);

  // The dialog is named by the word or the phrase as shown (in the book's language), after a fixed part in English.
  return (
    <>
      <div
        ref={element}
        class={['hl-popup', placement?.sheet && 'hl-popup-sheet', placement?.sheet && sheetHeight === 'large' && 'hl-popup-sheet-large', fixing && !lowView && 'word-panel-fix-step', placement?.cramped && 'hl-popup-cramped', placed.messageBelow && 'word-panel-message-below', placement?.overKeyboard && 'word-panel-over-keyboard', lowShown && 'word-panel-low-sheet', lowView && !placement?.sheet && 'word-panel-low-card', fixPicked && 'word-panel-fixing', pose && 'hl-popup-dragged', 'word-panel'].filter(Boolean).join(' ')}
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
          <PhraseSheet phrase={phrase!} onResize={placed.settle} onHold={() => holdCard(panel)} bodyRef={body} />
        ) : lowView ? (
          // The low panel (LP1): the one line, its buttons, the levels and the moves. Its Vocabulary button opens the word's
          // page, which holds everything else (Ane, 10 Dec).
          <PopupLayout
            head={null}
            corner={null}
            bodyRef={body}
            controls={
              <>
                <LowControls word={popup.word} say={popup.printed ?? popup.context?.printed.trim() ?? popup.word} marks={wordMarks(popup.word)} noLevel={whyNoLevel(popup.word)} onStopIgnoring={ignoredHere(popup.word) ? toggleName : null} onHold={() => holdCard(panel)} />
                {placement?.sheet && <ChangePanel language={language.value} />}
              </>
            }
          >
            <WordPanelBody
              popup={popup}
              result={result}
              onResize={placed.settle}
              onHold={() => holdCard(panel)}
              low={{
                covered: (recall.value?.word === popup.word && recall.value.anchor === popup.anchor && !recall.value.shown) || (definitionWaits(language.value) && tappedFor !== popup.anchor),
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
            <WordPanelBody popup={popup} result={result} onResize={placed.settle} />
          </PopupLayout>
        )}
        {/* The sheet's own live region, there while the sheet is: the state line, and for a word when its lookup has
            finished (empty while it runs, so that opening says nothing extra); for a phrase, its translation's progress. */}
        <LiveRegion text={popup ? wordSaid(result, slow) : phraseSaid(phrase!)} />
      </div>
      {/* Beside a card on a computer: under it they would push it over the word. */}
      {popup && !placement?.sheet && <ChangePanel language={language.value} card />}
    </>
  );
}

/** Placed before it is drawn; until then, under the word. A bottom edge is measured from the bottom of the layout viewport. */
function placedStyle(anchor: DOMRect, placement: SheetPlacement | null, sheetHeight: SheetHeight, pose: SheetPose | null): Record<string, string | number> {
  if (!placement) return { left: `${anchor.left}px`, top: `${anchor.bottom + GAP}px` };
  return {
    left: `${placement.left}px`,
    width: `${placement.width}px`,
    maxHeight: `${placement.maxHeight}px`,
    ...(placement.minHeight !== undefined && { minHeight: `${placement.minHeight}px` }),
    ...('top' in placement ? { top: `${placement.top}px` } : { bottom: `${layoutHeight() - placement.bottom}px` }),
    ...sheetStyle(placement, sheetHeight, pose),
  };
}

/** Whether two flat records hold the same values under the same keys. */
function sameFields(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => Object.is(left[key], right[key]));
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
