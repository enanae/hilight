/** The word panel as it stands at one render, and what it remembers from one render to the next: what placing it reads. */
import type { RefObject } from 'preact';
import { useRef } from 'preact/hooks';
import type { Phrase } from '../../phrase-selection';
import type { WordTab } from '../../panel-state';
import { pressedWordSpan } from '../../pressed-word';
import type { DefinitionPopup as DefinitionPopupState } from '../../state';
import type { CardSide, SheetHeight, SheetPlacement } from '../popup-place';
import type { SheetPose } from '../use-sheet-drag';

/** Where the word or the phrase stood when its panel opened. The box itself also says which opening it is. */
export interface PanelSurface {
  anchor: DOMRect;
  vertical: boolean;
}

export interface OpenPanel {
  element: RefObject<HTMLDivElement | null>;
  body: RefObject<HTMLDivElement | null>;
  popup: DefinitionPopupState | null;
  phrase: Phrase | null;
  /** The word's or the phrase's, null while neither is open. */
  surface: PanelSurface | null;
  placement: SheetPlacement | null;
  pose: SheetPose | null;
  /** The Fix step is open, the one view besides the low one. */
  fixing: boolean;
  sheetHeight: SheetHeight;
  /** The panel is a phone's sheet, low until the Fix step opens. */
  lowFits: boolean;
  /** The low sheet's one line shows. */
  lowShown: boolean;
  /** A line of the panel may still be on its way: the definition, what the language's form tables say, or a phrase's translation, which always comes after its card. */
  awaiting: boolean;
  memory: PanelMemory;
  /** Where the word or the phrase is on screen now, and the scroller that holds it. */
  liveRect(): DOMRect | null;
  liveScroller(): HTMLElement | null;
}

/** The pieces on the page of what the panel is open for. */
export function wordsOf({ popup, phrase }: OpenPanel): readonly HTMLElement[] {
  const word = popup ? pressedWordSpan() : null;
  return word ? [word] : (phrase?.words ?? []);
}

export type PanelMemory = ReturnType<typeof usePanelMemory>;

/** What the panel remembers about how it was drawn and pressed. Changing any of it draws nothing. */
export function usePanelMemory() {
  return {
    /**
     * The page's height for the word it grew for (WP8), worked out once when it opens: the book scrolls the word into
     * sight once, and a message line or a grown entry afterwards neither grows the page nor scrolls the book again.
     */
    pageFor: useRef<{ anchor: DOMRect; height: number; revealed: boolean; stop: number; tab: WordTab | null } | null>(null),
    /** The low sheet's height, measured when last drawn there (0 until then). */
    lowHeight: useRef(0),
    /** The sheet's height at the default height, measured when last drawn there. */
    restHeight: useRef(0),
    /** A word's sheet's default height so far while it stays open (see place-panel.ts). */
    restFloor: useRef(0),
    /** The sheet's height as last drawn at its default height, for scrolling the next word clear of it. */
    shownHeight: useRef(0),
    /** The word the sheet's height in shownHeight was drawn for (story RT1). */
    drawnFor: useRef<DOMRect | null>(null),
    /**
     * A control under the card's body just pressed with a pointer (Previous, Next, a level that moves on): the
     * card's box then, the word's or the phrase's, and when. The next word's card takes the same box (`keptCard`),
     * so that the control is still under the pointer, and the page scrolls the next word onto the line of the
     * last one, which the card did not cover (see kept-card.ts). On a phone the sheet keeps its place by itself.
     */
    pressedControl: useRef<{ box: DOMRect; cramped: boolean; from: DOMRect; word: DOMRect; at: number } | null>(null),
    /**
     * `opened`: kept for a step opened in the card, which may grow it downwards (keptCardFit); after Next, never.
     * `pageStays`: the card makes do with the room there is, and the book is not scrolled for it.
     */
    keptCard: useRef<{ anchor: DOMRect; box: DOMRect; cramped: boolean; opened?: boolean; pageStays?: boolean } | null>(null),
    /** The card as last drawn at its word or its phrase, and their pieces on the page, for the same place opened anew. */
    drawnCard: useRef<{ words: readonly HTMLElement[]; box: DOMRect; cramped: boolean } | null>(null),
    /** A word's card height once its entry has shown, kept from tab to tab while the same word is open. */
    heldHeight: useRef<{ anchor: DOMRect; height: number; fromWord: number } | null>(null),
    /** The room a card keeps above it for lines still on their way (place-panel.ts), decided once for a word. */
    lateRoom: useRef<{ anchor: DOMRect; px: number } | null>(null),
    /** The word opened before its language's table of forms was in use: its dictionary form may come beside it later. */
    formsLateFor: useRef<DOMRect | null>(null),
    /** The side of the sentence the card took, kept while the same word or phrase is open. */
    sideOf: useRef<{ anchor: DOMRect; side: CardSide | null } | null>(null),
    /** The reader's scroller while it scrolls the word clear of the sheet; its scroll events do not close the popup. */
    ownScroll: useRef<HTMLElement | null>(null),
    /** The word the reader has scrolled out of sight while its panel is open: the book is not scrolled back to it. */
    scrolledAwayFrom: useRef<DOMRect | null>(null),
    /** Stops the book's own scroll on its way (word-in-view.ts), where it has got to. */
    stopScrolling: useRef<() => void>(() => {}),
  };
}
