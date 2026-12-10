/**
 * The phone's sheet under the finger (DefinitionPopup.tsx): dragged by its handle, its heading or its low line, or
 * pulled down from the top of the definition, it follows the finger and settles at a height, or closes, when let go.
 * A sideways swipe along the handle steps to the next or previous word. Also tells a click that ends a press begun
 * outside the popup (the long press that opened it) from a real one.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { FingerSpeed } from '../drag-motion';
import { onPhraseSheet, stepWord } from '../word-mode';
import { asSheet, BODY_PULL, DRAG_SLOP, END_DOT_ROOM_PX, roomBetweenBars, SHEET_SHARE, sheetRelease, sheetStyle, SWIPE_PX, visibleArea, type SheetHeight, type SheetPlacement } from './popup-place';

/** A swipe that starts this close to the screen's side edge belongs to the phone (Android's Back), not to the panel. */
const SIDE_EDGE_PX = 24;

/** How long after a drag of the sheet the word is checked to be clear of the book's bar, when no scroll ends before. */
const REVEAL_AFTER_DRAG_MS = 700;

/** The sheet under the finger: its height, and how far it is pushed down below the default height. */
export type SheetPose = { height: number; shift: number; keepLow?: boolean };

/** What the drag reads of the popup, as it stands at this render. */
export interface SheetDragContext {
  element: RefObject<HTMLDivElement | null>;
  body: RefObject<HTMLDivElement | null>;
  placement: SheetPlacement | null;
  /** The word's or the phrase's box, while one is open. */
  surface: { anchor: DOMRect } | null;
  /** A word's popup is open (not a phrase's). */
  popup: boolean;
  noting: boolean;
  sheetHeight: SheetHeight;
  lowFits: boolean;
  lowShown: boolean;
  lowHeight: RefObject<number>;
  restHeight: RefObject<number>;
  drawnPose: RefObject<SheetPose | null>;
  setPose(pose: SheetPose | null): void;
  settleSheet(asked: SheetHeight | 'closed', from?: { height: number; shift: number }, speed?: number): void;
  pressedControl: RefObject<{ box: DOMRect; cramped: boolean; from: DOMRect; word: DOMRect; at: number } | null>;
  liveRect(): DOMRect | null;
  liveScroller(): HTMLElement | null;
  reveal(): void;
}

export function useSheetDrag(ctx: SheetDragContext) {
  const { element, body, placement, surface, popup, noting, sheetHeight, lowFits, lowShown, lowHeight, restHeight, drawnPose, setPose, settleSheet, pressedControl, liveRect, liveScroller, reveal } = ctx;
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
    // The handle, and the header above the body or a phrase at the top of it, but not the buttons in the header. A word's
    // low sheet has no handle (Ane, 10 Dec): its top edge, where the handle was, takes the finger as its line does.
    const handle = target?.closest('.hl-popup-handle, .hl-popup-head, .hl-popup-body > .phrase-text:first-child, .word-panel-low') ?? (target?.matches('.word-panel-low-sheet') ? target : null);
    if (!handle || (!handle.classList.contains('hl-popup-handle') && target?.closest('button, a'))) return;
    // The top edge stands in for the handle it replaced: a pull there, or a sideways swipe to another word.
    const onHandle = handle.matches('.hl-popup-handle, .word-panel-low-sheet');
    if (!beginDrag(event.pointerId, event.clientX, event.clientY, event.timeStamp, onHandle, handle.classList.contains('word-panel-low'))) return;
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
    // Up to its highest stop it grows, and there it stops, firm, with no give past it (motion round 2, 3B); below the
    // default height it moves down, keeping its size.
    const wanted = d.start - dy;
    // The page a word's low panel grew into goes on up to the whole page, where there is one.
    const top = popup && placement.full !== undefined ? placement.full : placement.large;
    const height = Math.min(wanted, top);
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
      // A swipe along the handle or the low line, not up or down: to the next word (leftwards) or the previous one,
      // mirrored in right-to-left text. The low line is where the thumb rests (ergonomics round, 9 Dec); a swipe that
      // starts at the screen's side edge is left to the phone (Android's Back).
      const dx = x - d.startX;
      const dy = y - d.startY;
      const fromEdge = d.startX < SIDE_EDGE_PX || d.startX > window.innerWidth - SIDE_EDGE_PX;
      if (!cancelled && (d.onHandle || d.onLine) && !fromEdge && (popup || onPhraseSheet()) && !noting && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) {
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
    settleSheet(sheetRelease({ from: d.from, shown: shownPose.height - shownPose.shift, began: d.start, velocity, low: d.low, rest, large: placement.large, full: popup ? placement.full : undefined, page: popup }), shownPose, velocity);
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


  return { onPointerDown, onClickCapture, handlePressed, dragged };
}

/** Write a style object as sheetStyle gives it (camel-case properties) onto an element. */
function writeStyle(element: HTMLElement, style: Record<string, string>): void {
  for (const [property, value] of Object.entries(style)) element.style[property as 'height' | 'maxHeight' | 'transform'] = value;
}
