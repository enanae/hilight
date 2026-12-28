/** Places the open word panel, and places it again whenever something that decides its place changes. */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { redrawOutlines } from '../../../phrases/outline';
import { recall, wordTab } from '../../panel-state';
import { cardBeside } from '../../side-panel';
import { fontSize, justify, lineSpacing } from '../../state';
import { asSheet, roomBetweenBars, type SheetPlacement } from '../popup-place';
import { visibleArea } from '../../visible-area';
import { clearOfCard, keepCard, noteDrawnCard } from './kept-card';
import type { OpenPanel } from './open-panel';
import { panelMessageShown } from './PanelHead';
import { placePanel } from './place-panel';
import { useMessageBelow } from './use-message-below';
import { focusedElement } from './use-popup-focus';
import { useTapOutside } from './use-tap-outside';
import { useViewportChange } from './use-viewport-change';
import { keepWordClear, noteReaderScroll, revealWord } from './word-in-view';

export interface PanelPlace {
  /** Places the panel as it stands at this render. */
  place(): void;
  /** Places the panel as it stands when this is called, for what runs after the render. */
  placeLatest(): void;
  /** Scrolls the word clear of the panel, for something the reader did with the panel. */
  reveal(): void;
  /** Scrolls the word clear of a panel that changed by itself, unless the reader has scrolled on from the word. */
  keepClear(): void;
  /** Places the panel after its content changed, and takes focus back if the control that had it is gone. */
  settle(): void;
  /** The message line stands under the card rather than above it. */
  messageBelow: boolean;
}

export function usePanelPlace(panel: OpenPanel, { focusInside, setPlacement, close }: { focusInside: RefObject<boolean>; setPlacement(next: SheetPlacement): void; close(): void }): PanelPlace {
  const { element, surface, placement, lowShown, memory } = panel;
  const latestPanel = useRef(panel);
  latestPanel.current = panel;
  const latestPlace = useRef(() => {});
  const placeLatest = () => latestPlace.current();
  const place = () => {
    const next = placePanel(panel);
    if (next) setPlacement(next);
  };
  const reveal = () => revealWord(panel, placeLatest);
  const keepClear = () => keepWordClear(panel, placeLatest);
  const settle = () => {
    place();
    // A control that had focus and was replaced (Try again, N more forms, a Fix tool) hands focus to the popup.
    const el = element.current;
    if (el && focusInside.current && focusedElement() === null) el.focus({ preventScroll: true });
  };

  useRoomGivenBack(surface !== null);
  useEffect(() => () => memory.stopScrolling.current(), []);
  usePressEndedOutside(panel);
  useLayoutEffect(() => keepCard(panel), [surface?.anchor]);
  useLayoutEffect(() => noteDrawnCard(panel));
  useLayoutEffect(reveal, [surface?.anchor]);
  // A message appearing above the sheet (a level just set, with its Undo) must not cover the word: the text moves
  // once, by the least that shows it, only when it would (Ane, 7 Dec).
  const messageShown = panelMessageShown();
  useLayoutEffect(() => {
    if (messageShown) keepClear();
  }, [messageShown]);
  const messageBelow = useMessageBelow(element, panel.liveRect, messageShown, placement, surface?.anchor);
  usePlaceKeptBetweenViews(panel, place);
  useLayoutEffect(settle, [panel.popup ?? panel.phrase]);
  // Measured again once drawn as a sheet: its padding is the sheet's, which the first measure, before placing, did not have;
  // and when the low sheet's one line gives way to the whole panel, or comes back (LP3).
  useLayoutEffect(() => {
    if (placement?.sheet) place();
  }, [placement?.sheet, lowShown]);
  latestPlace.current = place;
  usePlacedForNewLayout(panel, placeLatest);

  useTapOutside(surface !== null, {
    element,
    scroller: panel.liveScroller,
    close,
    // The reader scrolling the word clear of the sheet (word-in-view.ts) places the sheet when it ends.
    ownScroll: (event) => memory.ownScroll.current !== null && event.target === memory.ownScroll.current,
    // A scroll does not end the mode: the card follows its word while the word is in the room between the bars.
    onPageScroll: () => {
      noteReaderScroll(latestPanel.current);
      if (asSheet()) return;
      // A kept card stays where it is while its word is clear of it; once the word is under it, it follows the word again.
      if (memory.keptCard.current && !clearOfCard(panel, memory.keptCard.current.box)) memory.keptCard.current = null;
      const word = panel.liveRect();
      const room = roomBetweenBars(visibleArea());
      if (word && word.bottom > room.top && word.top < room.bottom) placeLatest();
    },
  });
  return { place, placeLatest, reveal, keepClear, settle, messageBelow };
}

/**
 * A press outside the card ends what a press of its controls began: a word the reader then clicks is opened where it
 * stands, and the page is not scrolled as after Next (kept-card.ts).
 */
function usePressEndedOutside({ element, memory }: OpenPanel): void {
  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Node && element.current?.contains(event.target))) memory.pressedControl.current = null;
    };
    document.addEventListener('pointerdown', onPress, true);
    return () => document.removeEventListener('pointerdown', onPress, true);
  }, []);
}

/** The text gives back the room a pinned card took once the card closes. */
function useRoomGivenBack(open: boolean): void {
  useEffect(() => () => void (cardBeside.value = null), []);
  useEffect(() => {
    if (!open) cardBeside.value = null;
  }, [open]);
}

/** Switching tabs, or showing a covered definition, leaves what was pressed under the pointer. */
function usePlaceKeptBetweenViews({ element, surface, placement, memory, liveRect }: OpenPanel, place: () => void): void {
  // A card's height just before the reader switches tabs (or shows a covered definition) is held from then on, so
  // that what was pressed stays under the pointer.
  const lastCard = useRef<{ anchor: DOMRect; view: string; height: number; fromWord: number } | null>(null);
  // Read while rendering, so that a switch of tab renders the panel and runs the effect below.
  const view = `${wordTab.value} ${recall.value?.shown ?? ''}`;
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !surface || !placement || placement.sheet) return;
    const last = lastCard.current;
    const switched = last !== null && last.anchor === surface.anchor && last.view !== view;
    const box = el.getBoundingClientRect();
    const word = liveRect() ?? surface.anchor;
    lastCard.current = switched ? { ...last, view } : { anchor: surface.anchor, view, height: box.height, fromWord: box.top - word.top };
    if (switched && memory.heldHeight.current?.anchor !== surface.anchor) {
      memory.heldHeight.current = { anchor: surface.anchor, height: last.height, fromWord: last.fromWord };
      place();
    }
  });
  // A sheet is placed again when its view changes under the same word (Show definition swaps Recall for Here): Here can
  // need more room, and the sheet grows for it so that Translate the sentence stands where Show was pressed.
  const lastSheetView = useRef<{ anchor: DOMRect; view: string } | null>(null);
  useLayoutEffect(() => {
    if (!surface || !placement?.sheet) return;
    const last = lastSheetView.current;
    lastSheetView.current = { anchor: surface.anchor, view };
    if (last !== null && last.anchor === surface.anchor && last.view !== view) place();
  });
}

/** The focused field with its form's buttons, or the field alone where the card is too low for them all. */
function showWhatIsTyped(card: HTMLElement | null): void {
  const field = focusedElement();
  if (!field || !card?.contains(field)) return;
  const form = field.closest('form');
  const shown = form && form.offsetHeight <= card.clientHeight ? form : field;
  shown.scrollIntoView?.({ block: 'nearest' });
}

/** The visible area changed or the text was laid out again: the panel follows its word. */
function usePlacedForNewLayout({ element, surface, placement, memory }: OpenPanel, placeLatest: () => void): void {
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);
  useLayoutEffect(() => {
    if (!revealFocus.current) return;
    revealFocus.current = false;
    showWhatIsTyped(element.current);
  }, [placement]);

  // The visible area changed (a turned phone, an on-screen keyboard): placed again, and a focused field shown again.
  useViewportChange(surface !== null, () => {
    revealFocus.current = true;
    memory.keptCard.current = null;
    placeLatest();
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
      memory.keptCard.current = null;
      placeLatest();
    });
    return () => cancelAnimationFrame(frame);
  }, [textLayout]);
}
