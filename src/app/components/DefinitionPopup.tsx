import { effect, untracked } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { startFetchAhead } from '../../dictionary/fetch-ahead-page';
import { onNetworkChange } from '../../dictionary/network';
import { partOfSpeechLabel } from '../../dictionary/wiktionary';
import type { Definition, DictionaryEntry, LookupResult } from '../../types';
import { isVocabularySpan } from '../../reader/highlighter';
import { vocabulary } from '../../vocab/vocabulary';
import { entryForms } from '../../phrases/forms';
import { normalizeWord } from '../../text/tokenizer';
import { setDictionaryForm } from '../corrections';
import { pressedWordRect, pressedWordScroller, pressedWordSpan, reader, retryDefinition, scrollerOf } from '../actions';
import { lastInput } from '../input-modality';
import type { Encounter } from '../encounters';
import { definition, dismissToast, language, levels, showLastSeen, showNotice, toasts, type DefinitionPopup as DefinitionPopupState } from '../state';
import { markWith, moveAfterMark, stepWord, stopAtKnown, wordModeNote, type WordModeNote } from '../word-mode';
import { sectionNoun } from '../../reader/reader';
import { Icon } from './Icon';
import { NameButton, WordFix } from './WordFix';
import { StatusChoice } from './StatusChoice';
import { SentenceTranslation } from './SentenceTranslation';
import { PhraseBack, PhraseSheet } from './PhraseSheet';
import { closePopup, phraseRect, shownPhrase } from '../../phrases/selection';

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
/** Narrower than this beside a column of vertical text, the card goes above or below the word instead. */
const CARD_LEAST_WIDTH = 240;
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
 * to stay below it, down to 30 % of the visible height.
 */
export function placeSheet(room: Box, area: Box, word: Box | null = null): Placement {
  const visible = area.bottom - area.top;
  let maxHeight = Math.min(SHEET_SHARE * visible, room.bottom - room.top - GAP);
  if (word && word.top >= room.top && word.bottom + GAP > room.bottom - maxHeight) {
    maxHeight = Math.max(Math.min(SHEET_LEAST_SHARE * visible, maxHeight), room.bottom - word.bottom - GAP);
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
 */
export function placeCard(pressed: Box, room: Box, area: Box, height: number, vertical = false): Placement {
  const word = { left: pressed.left - OUTLINE_REACH, top: pressed.top - OUTLINE_REACH, right: pressed.right + OUTLINE_REACH, bottom: pressed.bottom + OUTLINE_REACH };
  const cap = CARD_SHARE * (area.bottom - area.top);
  const width = Math.max(0, Math.min(CARD_WIDTH, room.right - room.left - 2 * GAP));
  if (vertical) {
    const roomRight = room.right - GAP - (word.right + GAP);
    const roomLeft = word.left - GAP - (room.left + GAP);
    if (Math.max(roomRight, roomLeft) >= CARD_LEAST_WIDTH) {
      const right = roomRight >= width || roomRight >= roomLeft;
      const sideWidth = Math.min(width, right ? roomRight : roomLeft);
      const maxHeight = Math.max(0, Math.min(cap, room.bottom - room.top - 2 * GAP));
      const top = Math.max(room.top + GAP, Math.min(pressed.top, room.bottom - GAP - Math.min(height, maxHeight)));
      return { left: right ? word.right + GAP : word.left - GAP - sideWidth, top, width: sideWidth, maxHeight };
    }
  }
  // Lined up with the word itself, not its outline.
  const left = Math.max(room.left + GAP, Math.min(pressed.left, room.right - GAP - width));
  const roomBelow = room.bottom - GAP - (word.bottom + GAP);
  const roomAbove = word.top - GAP - (room.top + GAP);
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

/** The visible area less the toolbar above the reader and the bottom bar below it. */
function roomBetweenBars(area: Box): Box {
  let { top, bottom } = area;
  const middle = (area.top + area.bottom) / 2;
  for (const bar of document.querySelectorAll('.reader-toolbar, #bottom-bar')) {
    const r = bar.getBoundingClientRect();
    // A bar collapsed in focus mode, or not shown, takes no room.
    if (r.height <= 0 || r.width <= 0) continue;
    if (r.bottom <= middle) top = Math.max(top, r.bottom);
    else if (r.top >= middle) bottom = Math.min(bottom, r.top);
  }
  return { left: area.left, right: area.right, top, bottom };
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
  const [placement, setPlacement] = useState<(Placement & { sheet: boolean; large?: number }) | null>(null);
  /** The sheet's height, for the word it was chosen for: back to the default for another word. */
  const [sized, setSized] = useState<{ anchor: DOMRect; height: SheetHeight } | null>(null);
  const sheetHeight: SheetHeight = surface && sized?.anchor === surface.anchor ? sized.height : 'default';
  /** The sheet under the finger: its height, and how far it is pushed down below the default height. */
  const [pose, setPose] = useState<{ height: number; shift: number } | null>(null);
  /** The pose a change of height starts from, animated to the new height once drawn. */
  const settleFrom = useRef<{ height: number; shift: number } | null>(null);
  /** The sheet's height at the default height, measured when last drawn there. */
  const restHeight = useRef(0);
  /** What had focus when the popup opened. */
  const opener = useRef<HTMLElement | null>(null);
  /** Set when the popup opens from the keyboard, until it has taken focus. */
  const takeFocus = useRef(false);
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = useRef(false);
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);

  /** The reader's scroller while it scrolls the word clear of the sheet; its scroll events do not close the popup. */
  const ownScroll = useRef<HTMLElement | null>(null);

  const place = () => {
    const el = element.current;
    const inner = body.current;
    if (!surface || !el || !inner) return;
    // The height the content needs, also while the body scrolls.
    const needed = el.getBoundingClientRect().height + inner.scrollHeight - inner.clientHeight;
    // The word, measured again in case the page moved under it (a turned phone).
    const word = liveRect() ?? surface.anchor;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    const sheet = asSheet();
    // While the reader scrolls the word up, the sheet keeps its full height.
    if (sheet) {
      const placed = placeSheet(room, area, ownScroll.current ? null : word);
      setPlacement({ ...placed, sheet, large: largeSheetHeight(room, area, placed.maxHeight) });
    } else {
      setPlacement({ ...placeCard(word, room, area, needed, surface.vertical), sheet });
    }
  };

  /** On a phone, scroll the word into the visible part above the sheet, if the sheet would cover it. */
  const reveal = () => {
    const scroller = liveScroller();
    const word = liveRect();
    if (!surface || !asSheet() || !scroller || !word) return;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    const sheetTop = room.bottom - placeSheet(room, area).maxHeight;
    if (word.top >= room.top && word.bottom + GAP <= sheetTop) return;
    // The word's middle to the middle of the part above the sheet, as far as the scroller goes.
    const wanted = (word.top + word.bottom) / 2 - (room.top + sheetTop) / 2;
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
  useLayoutEffect(reveal, [surface?.anchor]);
  useLayoutEffect(settle, [popup ?? phrase]);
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
      // extends the word or phrase to it, and a drag selects a phrase (gestures.ts, actions.ts).
      if (target instanceof Element && target.closest('.hl-word')) return;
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
    if (sheetHeight === 'default' && !pose) restHeight.current = el.getBoundingClientRect().height;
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

  const onPointerDown = (event: PointerEvent) => {
    const el = element.current;
    const target = event.target instanceof Element ? event.target : null;
    if (!el || !placement?.sheet || placement.large === undefined || !event.isPrimary || event.button !== 0) return;
    // The handle, and the heading above the body or the headword at the top of it (sticky, so it reads as a heading).
    const handle = target?.closest('.hl-popup-handle, .hl-popup > .hl-popup-word, .hl-popup-body > .hl-popup-word:first-child');
    if (!handle) return;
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
      if (event.type === 'pointerup' && d.onHandle && popup && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) {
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
  const heading = popup !== null && (popup.printed !== undefined || popup.reading !== undefined || popup.lookup !== undefined);
  // Placed before it is drawn; until then, under the word. A bottom edge is measured from the bottom of the layout viewport.
  const style = !placement
    ? { left: `${surface.anchor.left}px`, top: `${surface.anchor.bottom + GAP}px` }
    : {
        left: `${placement.left}px`,
        width: `${placement.width}px`,
        maxHeight: `${placement.maxHeight}px`,
        ...('top' in placement ? { top: `${placement.top}px` } : { bottom: `${layoutHeight() - placement.bottom}px` }),
        ...sheetStyle(placement, sheetHeight, pose),
      };

  return (
    <div
      ref={element}
      class={placement?.sheet ? 'hl-popup hl-popup-sheet' : 'hl-popup'}
      role="dialog"
      tabIndex={-1}
      aria-label={popup ? `Definition of ${popup.printed ?? popup.word}` : `Phrase: ${phrase?.text ?? ''}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {placement?.sheet && (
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
      <button type="button" class="hl-popup-close" aria-label={popup ? 'Close definition' : 'Close phrase'} onClick={close}>
        <Icon name="close" />
      </button>
      {!popup ? (
        <div ref={body} class="hl-popup-body">
          <PhraseSheet phrase={phrase!} onResize={settle} />
          {/* A chunk the word-by-word mode stopped on: the mode's moves, as under a word. */}
          {phrase?.stop && <WordMoves />}
          {phrase?.stop && wordModeNote.value && <p class="hl-popup-step">{stepText(wordModeNote.value)}</p>}
        </div>
      ) : (
      <>
      {heading && <Heading popup={popup} />}
      <div ref={body} class="hl-popup-body">
        <PhraseBack />
        {/* The source names the block under it. */}
        {popup.gloss && popup.glossSource && <div class="hl-popup-phonetic hl-popup-source">{popup.glossSource}</div>}
        {popup.gloss && (
          <ul class="hl-popup-defs">
            {popup.gloss.split('\n').map((line, i) => {
              const tab = line.indexOf('\t');
              return (
                <li key={i}>
                  {tab >= 0 && <><span class="hl-popup-phonetic">{line.slice(0, tab)}</span> </>}
                  {line.slice(tab + 1)}
                </li>
              );
            })}
          </ul>
        )}
        {result ? (
          <Result
            nameButton={<NameButton popup={popup} large />}
            result={result}
            word={popup.lookup ?? popup.word}
            printed={popup.context?.printed ?? popup.printed ?? popup.word}
            headword={!heading}
            gloss={popup.gloss === undefined ? null : glossSenses(popup.gloss)}
            partEntries={popup.partEntries ?? []}
            onResize={settle}
          />
        ) : (
          <>
            <EntryPlaceholder headword={!heading} />
            {slow && (
              // Placeholder text, for the writer.
              <div class="hl-popup-slow">
                <p class="hl-popup-empty">The dictionary is slow to answer.</p>
                <div class="hl-popup-slow-actions">
                  <button type="button" class="hl-popup-retry" onClick={keepWaiting}>
                    Keep waiting
                  </button>
                  <button type="button" class="hl-popup-retry" onClick={() => stopWaiting(popup)}>
                    Stop
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        <WordStatus word={popup.word} entry={result?.ok ? result.entry : null} />
        <WordMoves />
        {wordModeNote.value && <p class="hl-popup-step">{stepText(wordModeNote.value)}</p>}
        <KeyHint word={popup.word} />
        <SentenceTranslation key={`${popup.word}@${popup.anchor.left},${popup.anchor.top}`} onResize={settle} />
        {popup.lastSeen && showLastSeen.value && <LastSeen seen={popup.lastSeen} />}
        <WordFix popup={popup} onResize={settle} />
      </div>
      {/* Says when the lookup has finished; empty while it runs, so that opening says nothing extra. */}
      <div class="visually-hidden" aria-live="polite">
        {wordModeNote.value ? stepText(wordModeNote.value) : result ? lookupOutcome(result) : slow ? SLOW_MESSAGE : null}
      </div>
      </>
      )}
    </div>
  );
}

/** After this long without an answer the popup says the dictionary is slow, and offers to keep waiting or stop. */
const SLOW_MS = 5000;
/** Placeholder text, for the writer. */
const SLOW_MESSAGE = 'The dictionary is slow to answer.';
/** Said once per offline period, as a notice. Placeholder text, for the writer. */
export const OFFLINE_MESSAGE =
  'You are offline. Reading and marking still work, and so do definitions you have looked up before and practice with those words.';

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
 * The sheet's height: at the default height as tall as its content (the
 * placement's maxHeight); at the large height that height; under the finger
 * the dragged height, pushed down by `shift` below the default height.
 */
function sheetStyle(
  placement: Placement & { sheet: boolean; large?: number },
  height: SheetHeight,
  pose: { height: number; shift: number } | null,
): Record<string, string> {
  if (!placement.sheet || placement.large === undefined) return {};
  if (pose) return { height: `${pose.height}px`, maxHeight: `${placement.large}px`, transform: pose.shift ? `translateY(${pose.shift}px)` : '' };
  return height === 'large' ? { height: `${placement.large}px`, maxHeight: `${placement.large}px` } : {};
}

/**
 * The word's status, Unknown, Learning or Known; the popup stays open, or
 * moves on to the next word with the "move on after marking" setting. Absent for a name or a grammar word, which
 * have no status, and when the word is not on the page any more.
 */
function WordStatus({ word, entry }: { word: string; entry: DictionaryEntry | null }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const span = pressedWordSpan();
  if (!span || span.dataset.word !== word || !isVocabularySpan(span)) return null;
  return (
    <>
      <StatusChoice
        class="hl-popup-status"
        label="Word status"
        current={vocabulary.level(language.value, word)}
        onChoose={(level) => markWith(level, moveAfterMark.value)}
      />
      <StatusOwner word={word} entry={entry} />
    </>
  );
}

/**
 * Which word the status belongs to, when it is not the word as printed: its
 * dictionary form, whose status every form of it shows ("Status of drage").
 * When the entry gives the word more than one dictionary form ("dragen": drage,
 * dra), the reader chooses which one the status follows; the choice is kept as a
 * correction (the word is then saved and looked up as that form). Placeholder
 * text, for the writer.
 */
function StatusOwner({ word, entry }: { word: string; entry: DictionaryEntry | null }) {
  const lang = language.value;
  const owner = vocabulary.levelWord(lang, word);
  const offered = entry ? [...new Set(entryForms(word, entry).map((form) => normalizeWord(form, lang)))] : [];
  if (offered.length > 1) {
    const current = offered.includes(owner) ? owner : offered[0];
    return (
      <div class="hl-popup-owner" role="group" aria-label="Status follows">
        <span>Status follows</span>
        {offered.map((form) => (
          <button
            key={form}
            type="button"
            class="btn btn-quiet hl-popup-owner-form"
            lang={lang}
            aria-pressed={form === current}
            onClick={() => {
              if (form !== current) setDictionaryForm(lang, word, form);
            }}
          >
            {form}
          </button>
        ))}
      </div>
    );
  }
  if (owner === word) return null;
  return (
    <p class="hl-popup-owner">
      Status of <span lang={lang}>{owner}</span>, shared by its forms
    </p>
  );
}

/**
 * The word-by-word mode's moves, in the popup and the phone's sheet: the
 * previous and next word, and whether it stops on every word. Placeholder
 * text, for the writer.
 */
function WordMoves() {
  const all = stopAtKnown.value;
  const known = levels.value.at(-1)!.name.toLowerCase();
  return (
    <div class="hl-popup-moves" role="group" aria-label="Word by word">
      <button type="button" class="btn btn-secondary hl-popup-move" title="Previous word (P)" onClick={() => stepWord(-1)}>
        <span aria-hidden="true">‹</span> Previous
      </button>
      <button
        type="button"
        class="btn btn-quiet hl-popup-all"
        title={`Also stop on ${known} words (A)`}
        aria-pressed={all}
        onClick={() => (stopAtKnown.value = !all)}
      >
        All words
      </button>
      <button type="button" class="btn btn-secondary hl-popup-move" title="Next word (N)" onClick={() => stepWord(1)}>
        Next <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}

/** What the popup says at the end of a chapter or of the book (word-mode.ts). Placeholder text, for the writer. */
function stepText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  switch (note) {
    case 'last':
      return `End of this ${noun}. Press again to go on to the next ${noun}.`;
    case 'first':
      return `Start of this ${noun}. Press again to go back to the previous ${noun}.`;
    case 'book-end':
      return 'No next word in this book.';
    case 'book-start':
      return 'No previous word in this book.';
  }
}

/**
 * The mode's keys as key chips: the level digits (only for a word with a
 * status), the moves, the name and the sentence. Hidden on a touch screen
 * (style.css). Placeholder text, for the writer.
 */
function KeyHint({ word }: { word: string }) {
  const span = pressedWordSpan();
  const marks = span !== null && span.dataset.word === word && isVocabularySpan(span);
  const count = levels.value.length;
  return (
    <p class="hl-popup-keys">
      {marks && (
        <>
          <kbd>1</kbd>–<kbd>{count}</kbd> mark (with <kbd>Shift</kbd>: and next) · <kbd>Space</kbd> same again ·{' '}
        </>
      )}
      <kbd>N</kbd> next · <kbd>P</kbd> previous · <kbd>I</kbd> name · <kbd>S</kbd> sentence
    </p>
  );
}

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  return result.ok ? 'Definition loaded.' : 'No definition found.';
}

/**
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà"; one that is the same as the word is not repeated.
 */
function Heading({ popup }: { popup: DefinitionPopupState }) {
  const shown = popup.printed ?? popup.word;
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    <div class="hl-popup-word" lang={language.value}>
      {shown}
      {popup.lookup && popup.lookup !== shown && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· {popup.reading}</span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">→ {popup.word}</span>
          {popup.wordReading && <> <span class="hl-popup-phonetic">· {popup.wordReading}</span></>}
        </>
      )}
    </div>
  );
}

const FAILURE_MESSAGES = {
  offline: 'Could not connect to the dictionary. Check your internet connection and try again.',
  timeout: 'The dictionary is taking too long to respond. Try again in a moment.',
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
 * `headword`: whether to name the entry's word; false when the heading above already does.
 * `gloss`: the senses of the analyser's gloss, already on screen: a miss says nothing, and a definition that repeats it is left out.
 * `partEntries`: the entries of a compound's parts, shown when the compound itself was not found.
 * `onResize`: re-places the popup when more form-of lines are shown.
 * `nameButton`: "This is a name", under "No definition found" (most names are not in a dictionary).
 */
function Result(props: {
  nameButton: ComponentChildren;
  result: LookupResult;
  word: string;
  printed: string;
  headword: boolean;
  gloss: Set<string> | null;
  partEntries: DictionaryEntry[];
  onResize(): void;
}) {
  const { nameButton, result, word, printed, headword, gloss, partEntries, onResize } = props;
  if (!result.ok) {
    if (result.reason === 'not-found') {
      if (gloss) return null;
      if (partEntries.length > 0) {
        return (
          <>
            <div class="hl-popup-empty">
              No dictionary entry for "<strong>{printed}</strong>" as a whole. Here are its parts:
            </div>
            {nameButton}
            {partEntries.map((entry) => (
              <Entry key={entry.word} headword={entry.word} phonetic={entry.phonetic} definitions={entry.definitions.slice(0, PART_DEFINITIONS)} />
            ))}
          </>
        );
      }
      return (
        <>
          <div class="hl-popup-empty">
            No definition found for "<strong>{printed}</strong>"
          </div>
          {nameButton}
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
  const showHeadword = (headword || entry.word !== word || entry.phonetic !== '') && (senses.length > 0 || !gloss);
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemmaDefinitions = entry.lemma && entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []).filter(fresh) : [];
  return (
    <>
      {/* The printed form has no entry; this one was found through its inflection table and may be the wrong word. */}
      {entry.via === 'search' && <div class="hl-popup-phonetic hl-popup-source">Matched from a related word form—double-check that this is the right meaning</div>}
      <Entry headword={showHeadword ? entry.word : null} phonetic={entry.phonetic} definitions={senses} />
      {entry.lemma && lemmaDefinitions.length > 0 && (
        <div class={senses.length > 0 ? 'hl-popup-related' : undefined}>
          <Entry headword={entry.lemma} phonetic="" definitions={lemmaDefinitions} />
        </div>
      )}
      {forms.length > 0 && <Forms key={entry.word} forms={forms} onResize={onResize} />}
    </>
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
        <button type="button" class="hl-popup-more" onClick={() => setAll(true)}>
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
        <div class="hl-popup-word">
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
