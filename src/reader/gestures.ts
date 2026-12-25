/**
 * Taps, long presses, right-clicks, link clicks and selecting drags on a
 * section's content, turned into word-level calls. The gestures, which
 * docs/phrase-selection-plan.md lists as one table:
 *
 * - tap or click: the word moves one level along (classifyGesture lists the timings);
 * - a finger tap just beside a word (in the gap, or within 12 px): the nearest
 *   word, where the app takes it (onTapNear); otherwise nothing;
 * - press held still for 500 ms, or right-click: the word's definition; a
 *   mouse or pen gets it at once, a finger when it lifts (at 500 ms the word
 *   gets its outline, so the reader sees the hold was taken);
 * - a finger held still for 500 ms that then slides more than 12 px without
 *   lifting: the menu of levels beside the word (onRingStart, onRingMove,
 *   onRingEnd); lifting chooses;
 * - drag starting on a word, moving more than 10 px before the hold time is
 *   up: a finger or pen mostly along the line selects words (a phrase), mostly
 *   across the line scrolls; a mouse selects in any direction;
 * - Shift+click: extends an open word or phrase to the clicked word.
 *
 * The other scheme for a finger, chosen by the reader's setting
 * (GestureScheme, app/gesture-scheme.ts):
 *
 * - 'hold-menu': as a phone shows a menu over a word it selects, a finger
 *   held on a word outlines it and opens the strip of levels above it at
 *   once (onRingStart's word, laid out by levels/strip.ts).
 *   Sliding up into it chooses a level; sliding along the line (or down)
 *   closes it and selects words instead; lifting without sliding closes it
 *   and gives the meaning, as lifting a hold does. The tap gives the meaning.
 */
import { classifyDrag, heldSlideKind, slidAfterHold, type GestureScheme } from './gesture-kinds';
import { LONG_PRESS_MS, startHold, type Hold } from './long-press';
import { watchPageGlide } from './page-glide';
import { createTap, isVertical, listenForEdgeTapsBesideBoxes, type TouchDown } from './page-taps';
import { wordAtPoint, wordNear } from './word-under-finger';
export { LONG_PRESS_MS };
export * from './gesture-kinds';

export interface WordGestureHandlers {
  /** Click or short touch on a word; `finger` when a finger made it (the touch gestures apply to it). */
  onTap(span: HTMLElement, finger: boolean): void;
  /**
   * A finger tap that missed every word but came down within 12 px of one
   * (wordNear), or in reach of two words (fingerOnWord): `span` is the nearest.
   * Returns whether it was taken; if not, the tap is ignored, or pages at an edge.
   * For a scheme whose tap only shows the meaning, which changes nothing.
   */
  onTapNear?(span: HTMLElement): boolean;
  /** Long press (any pointer) or right-click on a word, or in the gap beside one (see wordNear); `byRightClick` for a right-click. */
  onDefine(span: HTMLElement, byRightClick?: boolean): void;
  /**
   * Tap on no word and no link, in the outer 15 % of the visible width on that side, and not on a line of
   * text; in vertical text also a tap in the outer 8 % that is not on a word (see VERTICAL_EDGE_FRACTION).
   */
  onEdgeTap(edge: 'left' | 'right'): void;
  /** Click on a link inside the content; its default navigation is prevented. */
  onLink(href: string): void;
  /**
   * A drag across words (see classifyDrag): `from` is the word it started on,
   * `to` the word under the pointer now; called again each time `to` changes,
   * and once more with `done` when the pointer lifts.
   */
  onSelect?(from: HTMLElement, to: HTMLElement, done: boolean): void;
  /** The browser took a selecting drag over (pointercancel): the selection so far is dropped. */
  onSelectCancel?(): void;
  /** Shift+click on a word. Returns whether it was taken; if not, it counts as a click. */
  onExtend?(span: HTMLElement): boolean;
  /**
   * A finger held on a word, then slid without lifting: the ring of levels
   * opens around (x, y), where the finger came down. Returns whether it opened
   * (a name has no level to choose): if not, lifting defines the word as a hold does.
   */
  onRingStart?(span: HTMLElement, x: number, y: number): boolean;
  /** The finger moved while the ring is open. */
  onRingMove?(x: number, y: number): void;
  /** The finger lifted at (x, y) while the ring is open; null when the browser took the touch over (pointercancel). */
  onRingEnd?(at: { x: number; y: number } | null): void;
}

/** Marks the word a finger has held for LONG_PRESS_MS, until it lifts or slides (book-words.css). */
const HELD_CLASS = 'hl-held';

/**
 * The second and third clicks of a double or triple click: the habit of selecting a word on any web page, not two more
 * presses (red team 21 Dec, L1: a double click moved a word from unknown to Known unseen, a triple click back again).
 * Not a finger's: a tap's click comes after its touch, and two quick taps are two presses.
 */
function isRepeatClick(event: MouseEvent, finger: boolean): boolean {
  return !finger && event.detail > 1;
}

/** The word gestures (listenForWordGestures), and page turns from beside HiLight's own boxes in the text. */
export function listenForPageGestures(...args: Parameters<typeof listenForWordGestures>): () => void {
  const [content, handlers, visible = () => content.getBoundingClientRect()] = args;
  const stopBoxes = listenForEdgeTapsBesideBoxes(content, (edge) => handlers.onEdgeTap(edge), visible);
  const stopWords = listenForWordGestures(...args);
  return () => {
    stopWords();
    stopBoxes();
  };
}

/**
 * Returns a function that removes the listeners. `visible` is the box of
 * the part of the page that shows the content (the scroller's); the edge
 * zones are measured on it where it is narrower than the content, as
 * vertical text is, being several screens wide. `scheme`: the reader's
 * choice of gestures for a finger, read at each press.
 */
export function listenForWordGestures(
  content: HTMLElement,
  handlers: WordGestureHandlers,
  visible: () => DOMRect = () => content.getBoundingClientRect(),
  scheme: () => GestureScheme = () => 'ring',
): () => void {
  // A press not yet decided; `held`: the word a finger has held for LONG_PRESS_MS without moving (it defines on lifting, or opens the ring on sliding).
  let press: { x: number; y: number; target: EventTarget | null; pointer: string; id: number; hold: Hold; held?: HTMLElement } | null = null;
  // The ring of levels open under a finger.
  // `still`: where the finger came down, while a ring opened by the hold alone ('hold-menu') has not been slid in.
  // `held`: the word a 'hold-menu' finger holds while it has not slid (outlined; a slide along the line selects from it).
  let ring: { id: number; still?: { x: number; y: number }; held?: HTMLElement } | null = null;
  // A selecting drag under way: the word it started on, the word under the pointer, and whether a finger or pen makes it.
  let drag: { id: number; from: HTMLElement; to: HTMLElement; touch: boolean } | null = null;
  // Where the last finger came down, for the click that follows it (see fingerOnWord).
  let touchDown: TouchDown | null = null;
  const glide = watchPageGlide(content);
  const tap = createTap(content, handlers, visible);
  // Set by a long press or a selecting drag until the next pointerdown: the click and contextmenu after it belong to it.
  let longPressed = false;

  function cancelPress(): void {
    press?.hold.cancel();
    press?.held?.classList.remove(HELD_CLASS);
    press = null;
  }

  /**
   * A held finger slid (or, in 'hold-menu', was held): the ring opens, if the word
   * has levels to choose; otherwise the hold stays (lifting defines). Returns whether it opened.
   * `menu`: the word stays outlined and the finger's first slide decides ('hold-menu').
   */
  function startRing(event: PointerEvent | null, menu = false): boolean {
    const started = press!;
    const span = started.held!;
    if (!handlers.onRingStart?.(span, started.x, started.y)) return false;
    cancelPress();
    ring = event ? { id: started.id } : { id: started.id, still: { x: started.x, y: started.y } };
    if (menu) {
      ring.held = span;
      span.classList.add(HELD_CLASS);
    }
    if (event) handlers.onRingMove?.(event.clientX, event.clientY);
    return true;
  }

  /** The ring's state is dropped (the ring itself is closed by onRingEnd); the word it outlined is not any more. */
  function forgetRing(): void {
    ring?.held?.classList.remove(HELD_CLASS);
    ring = null;
  }

  /** A held finger slid along the line ('hold-menu'): the words from the held one to the finger are selected. */
  function selectFromHeld(from: HTMLElement, id: number, event: PointerEvent): void {
    if (!handlers.onSelect) return;
    drag = { id, from, to: from, touch: true };
    handlers.onSelect(from, from, false);
    moveDrag(event);
  }

  /**
   * The finger moved while the ring is open. A ring opened by the hold alone is entered once the
   * finger slides; in 'hold-menu' a first slide that does not rise into it closes it and selects.
   */
  function moveInRing(event: PointerEvent): void {
    const open = ring!;
    if (open.still) {
      const dx = event.clientX - open.still.x;
      const dy = event.clientY - open.still.y;
      if (slidAfterHold(dx, dy)) {
        const held = open.held;
        if (held && heldSlideKind(dx, dy, { scheme: 'hold-menu', vertical: isVertical(content) }) === 'select') {
          forgetRing();
          handlers.onRingEnd?.(null);
          selectFromHeld(held, event.pointerId, event);
          return;
        }
        held?.classList.remove(HELD_CLASS);
        delete open.held;
        delete open.still;
      }
    }
    handlers.onRingMove?.(event.clientX, event.clientY);
  }

  function endRing(event: PointerEvent): boolean {
    if (!ring || ring.id !== event.pointerId) return false;
    // A menu opened by the hold alone and lifted where the finger came down chooses nothing.
    const unmoved = ring.still !== undefined && !slidAfterHold(event.clientX - ring.still.x, event.clientY - ring.still.y);
    const held = ring.held;
    const still = ring.still;
    forgetRing();
    longPressed = true;
    handlers.onRingEnd?.(event.type === 'pointercancel' || unmoved ? null : { x: event.clientX, y: event.clientY });
    // The menu lifted without sliding: the word's meaning, as lifting a hold gives.
    if (held && still && unmoved && event.type === 'pointerup') defineHeld(held, still.x, still.y);
    return true;
  }

  /** A press that has moved past the tolerance: a drag starting on a word along the line selects; anything else is left alone. */
  function startDrag(event: PointerEvent): void {
    const started = press!;
    cancelPress();
    if (!handlers.onSelect) return;
    const kind = classifyDrag(event.clientX - started.x, event.clientY - started.y, { vertical: isVertical(content), pointer: started.pointer });
    if (kind !== 'select') return;
    const from = wordNear(content, started.target, started.x, started.y);
    if (!from) return;
    drag = { id: started.id, from, to: from, touch: started.pointer !== 'mouse' };
    // A mouse leaving the content keeps sending its moves here; a finger does so by itself.
    if (started.pointer === 'mouse') {
      try {
        content.setPointerCapture?.(started.id);
      } catch {
        // The pointer is already gone.
      }
    }
    handlers.onSelect(from, from, false);
    moveDrag(event);
  }

  function moveDrag(event: PointerEvent): void {
    if (!drag) return;
    // In the gap between two words the selection stays where it was.
    const span = wordAtPoint(content, event.clientX, event.clientY);
    if (!span || span === drag.to) return;
    drag.to = span;
    handlers.onSelect?.(drag.from, span, false);
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || drag.id !== event.pointerId) return;
    const { from, to } = drag;
    drag = null;
    longPressed = true;
    if (event.type === 'pointercancel') handlers.onSelectCancel?.();
    else handlers.onSelect?.(from, to, true);
  }

  /**
   * A word held until the finger lifts. The words can be split anew while it is held (a language pack that finishes
   * splitting the book a moment after it is ready): the span held is then off the page, and the word now under the
   * place pressed is defined instead, so that its panel has a word to mark and step from.
   */
  function defineHeld(span: HTMLElement, x: number, y: number): void {
    const word = span.isConnected ? span : wordNear(content, null, x, y);
    if (word) define(word);
    else cancelPress();
  }

  function define(span: HTMLElement, byRightClick = false): void {
    cancelPress();
    longPressed = true;
    if (byRightClick) handlers.onDefine(span, true);
    else handlers.onDefine(span);
  }

  function onPointerDown(event: PointerEvent): void {
    // A second finger while the ring is open: the ring is left (as if lifted outside it); the press is not one.
    if (ring) {
      forgetRing();
      handlers.onRingEnd?.(null);
      cancelPress();
      return;
    }
    cancelPress();
    // A second finger (a pinch) ends a selection under way.
    if (drag) handlers.onSelectCancel?.();
    drag = null;
    longPressed = false;
    if (event.button !== 0) return;
    const { target, clientX: x, clientY: y } = event;
    touchDown = event.pointerType === 'touch' ? { x, y, stopsGlide: glide.stop() } : null;
    const pointer = event.shiftKey ? '' : event.pointerType || 'mouse';
    // The word is looked for when the press has lasted, so a tap costs nothing.
    const hold = startHold(event, () => {
      const span = wordNear(content, target, x, y);
      if (!span) cancelPress();
      // A finger is held: the word shows it was taken, and lifting or sliding decides (classifyGesture).
      else if (pointer === 'touch' && press) {
        press.held = span;
        span.classList.add(HELD_CLASS);
        if (scheme() === 'hold-menu') startRing(null, true);
      } else define(span);
    });
    // Shift+click extends a selection; it never starts a drag of its own.
    press = { x, y, target, pointer, id: event.pointerId, hold };
  }

  function onPointerMove(event: PointerEvent): void {
    if (ring) {
      if (ring.id === event.pointerId) moveInRing(event);
      return;
    }
    if (drag) {
      if (drag.id === event.pointerId) moveDrag(event);
      return;
    }
    if (press?.held) {
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (press.id !== event.pointerId || !slidAfterHold(dx, dy)) return;
      if (heldSlideKind(dx, dy, { scheme: scheme(), vertical: isVertical(content) }) === 'ring') startRing(event);
      else {
        const from = press.held;
        cancelPress();
        selectFromHeld(from, event.pointerId, event);
      }
      return;
    }
    if (press && press.id === event.pointerId && classifyDrag(event.clientX - press.x, event.clientY - press.y, { vertical: false, pointer: 'mouse' }) !== 'undecided') {
      if (press.pointer) startDrag(event);
      else cancelPress();
    }
  }

  function onPointerEnd(event: PointerEvent): void {
    if (press && press.id === event.pointerId && event.type === 'pointerup') press.hold.lifted(event);
    if (endRing(event)) return;
    const lifted = press && press.id === event.pointerId && event.type === 'pointerup' && press.held ? { held: press.held, x: press.x, y: press.y } : null;
    cancelPress();
    // A finger held and lifted without sliding: the definition, now.
    if (lifted) defineHeld(lifted.held, lifted.x, lifted.y);
    endDrag(event);
  }

  /**
   * While a finger selects, the page must not scroll: the finger may go down
   * to the next line, which touch-action (book-words.css) leaves to the
   * browser's scrolling. Chrome keeps a pan it did not start at the first
   * move from starting later; Safari starts one as soon as the finger moves
   * across the lines. Only a cancelled touchmove stops it there (pointer
   * events cannot), so every touchmove of a selecting drag is cancelled. The
   * pointermove of the same movement comes first, so the move that starts
   * the drag is cancelled too.
   */
  function onTouchMove(event: TouchEvent): void {
    // The same while a finger holds a word or the ring is open: a slide after the hold is the ring's, not the page's.
    if ((drag?.touch || ring || press?.held) && event.cancelable) event.preventDefault();
  }

  function onClick(event: MouseEvent): void {
    if (longPressed || isRepeatClick(event, touchDown !== null)) {
      event.preventDefault();
      return;
    }
    const down = touchDown;
    touchDown = null;
    tap(event, down);
  }

  function onContextMenu(event: MouseEvent): void {
    const span = wordNear(content, event.target, event.clientX, event.clientY);
    if (!span) return;
    event.preventDefault();
    // A finger's long press brings a contextmenu on some phones (Chrome on Android): the finger's own hold decides there.
    if (ring || press?.pointer === 'touch') return;
    if (!longPressed) define(span, true);
  }

  const listeners = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerEnd],
    ['pointercancel', onPointerEnd],
    ['click', onClick],
    ['contextmenu', onContextMenu],
  ] as const;
  for (const [type, listener] of listeners) content.addEventListener(type, listener as EventListener);
  // Not passive: it cancels the touch's scrolling (see onTouchMove).
  content.addEventListener('touchmove', onTouchMove, { passive: false });
  return () => {
    glide.forget();
    cancelPress();
    drag = null;
    if (ring) handlers.onRingEnd?.(null);
    forgetRing();
    for (const [type, listener] of listeners) content.removeEventListener(type, listener as EventListener);
    content.removeEventListener('touchmove', onTouchMove);
  };
}
