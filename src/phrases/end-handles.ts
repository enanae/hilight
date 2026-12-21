/**
 * Two handles on the text, at the start and the end of the words in focus (a
 * word whose popup is open, or a phrase whose sheet is): at each end of the
 * fill a bar as tall as the line, with a knob above the line at the start and
 * below it at the end. In vertical text the bars lie across the line and the
 * knobs sit beside it (SL7). Dragging an end moves it from word to word
 * (launch plan B5 and B10); what that means is the caller's
 * (src/app/end-handles.ts). The handles are laid out over the text, in an
 * overlay that scrolls with it (as the selection's fill, outline.ts).
 *
 * The handles are not drawn (Ane, 7 Dec 2026: no ink bars or dots on the
 * selection): they only mark where the fill's two ends are, which a press can
 * take. The handles take no press themselves either. A finger's target round
 * an end would cover the words of the line next to it; so a press is the
 * handle's when it comes down on the knob, or near the end of the fill
 * (endHandleAt) on no word. Such a press, and the moves and the click that follow it, never
 * reach the reader's gestures (gestures.ts). The handles are hidden from the
 * accessibility tree; the keyboard has the + − row of "Adjust the ends" in
 * the sheet's menu.
 */
import { padAlongFor, textBoxes } from './outline';
import type { PhraseEnd } from './selection';

export interface EndHandleCallbacks {
  /**
   * A handle was dragged onto `word` (another word than the last one): the
   * first and last words shown now, which the handles move to; null leaves
   * them where they are.
   */
  onDrag(end: PhraseEnd, word: HTMLElement): { first: HTMLElement; last: HTMLElement } | null;
  /** The handle was let go after being dragged onto another word. */
  onDrop(end: PhraseEnd): void;
}

const OVERLAY_CLASS = 'hl-end-handles';
const HANDLE_CLASS = 'hl-end-handle';
/** How far the fill of a word or a phrase stands off its text across the line (outline.ts). */
const OUTLINE_PAD_PX = 3;
/** A press this close to an end of the fill (its bar and knob) takes the handle when it is on no word. */
const KNOB_REACH_PX = 12;
/** On a word, only a press on the knob itself takes it (13 px, and a pixel round it): the knob reaches a little over the line beside. */
const KNOB_ON_WORD_PX = 8;
/** A finger's press this close takes it too, when it is on no word: half of a 44 px target. */
const FINGER_REACH_PX = 22;
/** After a press on a handle, the click the browser sends belongs to it, if it comes within this time. */
const CLICK_AFTER_PRESS_MS = 500;

interface Shown {
  content: HTMLElement;
  overlay: HTMLElement;
  knobs: Record<PhraseEnd, HTMLElement>;
  first: HTMLElement;
  last: HTMLElement;
  callbacks: EndHandleCallbacks;
  place(first: HTMLElement, last: HTMLElement): void;
  /** Drawn for lines that run down the page. */
  vertical: boolean;
}

/** Whether handles drawn for one writing direction can be moved to `first` (the same lines, across or down). */
function sameDirection(drawn: Shown, first: HTMLElement): boolean {
  return drawn.vertical === (first.ownerDocument.defaultView?.getComputedStyle(first).writingMode?.startsWith('vertical') ?? false);
}

/** The handles drawn now. */
let shown: Shown | null = null;
/** A handle being dragged: the pointer, the end, how far the bar is from the pointer, the word it is over, and whether it reached another word. */
let drag: { id: number; end: PhraseEnd; dx: number; dy: number; word: HTMLElement | null; moved: boolean } | null = null;
/** Until when a click belongs to the press on a handle just ended (see CLICK_AFTER_PRESS_MS). */
let clickOwnedUntil = 0;

function onResize(): void {
  if (shown?.first.isConnected) shown.place(shown.first, shown.last);
}

/** Remove the handles. */
export function hideEndHandles(): void {
  if (!shown) return;
  shown.overlay.remove();
  shown.content.removeEventListener('pointerdown', onPointerDown, true);
  shown = null;
  endDrag();
  window.removeEventListener('resize', onResize);
}

/**
 * The handle a press at (x, y) takes, or null: the nearest whose end of the
 * fill (the bar along the line's edge and the knob past it) is within
 * KNOB_REACH_PX; for a finger or a pen, within FINGER_REACH_PX. A press on a
 * word is the word's unless it is on the knob itself (KNOB_ON_WORD_PX).
 */
export function endHandleAt(x: number, y: number, pointer: string): PhraseEnd | null {
  if (!shown) return null;
  const reach = pointer === 'touch' || pointer === 'pen' ? FINGER_REACH_PX : KNOB_REACH_PX;
  let best: { end: PhraseEnd; distance: number } | null = null;
  for (const end of ['start', 'end'] as const) {
    const knob = shown.knobs[end].getBoundingClientRect();
    if (knob.width === 0) continue;
    const centre = { x: knob.left + knob.width / 2, y: knob.top + knob.height / 2 };
    const toKnob = Math.hypot(x - centre.x, y - centre.y);
    const distance = Math.min(toKnob, distanceToBar(x, y, centre, shown.knobs[end].parentElement!.getBoundingClientRect()));
    if (distance > reach || (best && best.distance <= distance)) continue;
    if (toKnob > KNOB_ON_WORD_PX && wordAt(shown.content, x, y)) continue;
    best = { end, distance };
  }
  return best?.end ?? null;
}

/**
 * How far (x, y) is from an end's bar: the line from the knob's middle to the
 * far end of the bar (the handle's box, 0 wide across a line, or 0 tall
 * across a vertical one).
 */
function distanceToBar(x: number, y: number, knob: { x: number; y: number }, bar: DOMRect): number {
  const vertical = bar.height === 0;
  const far = vertical
    ? { x: Math.abs(knob.x - bar.left) > Math.abs(knob.x - bar.right) ? bar.left : bar.right, y: bar.top }
    : { x: bar.left, y: Math.abs(knob.y - bar.top) > Math.abs(knob.y - bar.bottom) ? bar.top : bar.bottom };
  const dx = far.x - knob.x;
  const dy = far.y - knob.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - knob.x) * dx + (y - knob.y) * dy) / length));
  return Math.hypot(x - (knob.x + t * dx), y - (knob.y + t * dy));
}

/** The word under a point of the content, or null. */
function wordAt(content: HTMLElement, x: number, y: number): HTMLElement | null {
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  const element = root.elementFromPoint(x, y);
  return element && content.contains(element) ? element.closest<HTMLElement>('.hl-word') : null;
}

/**
 * Show the handles at the start of `first` and the end of `last` (word spans
 * of one block, or one word twice), replacing those shown before. Nothing is
 * shown where nothing is laid out (jsdom).
 */
export function showEndHandles(first: HTMLElement, last: HTMLElement, callbacks: EndHandleCallbacks): void {
  // The same ends again (the popup's word looked up, say): the handles stay, so that a drag under way goes on. Other
  // ends in the same text (Next word): the handles drawn move there. Put in the book's text afresh at each word, they
  // made the browser lay the whole chapter out again, twice a press (Ane, 21 Dec 2026: lag at Next word).
  const content = first.closest<HTMLElement>('.book-content');
  if (shown?.overlay.isConnected && shown.content === content && (shown.first === first && shown.last === last ? true : drag === null) && sameDirection(shown, first)) {
    shown.callbacks = callbacks;
    return shown.place(first, last);
  }
  hideEndHandles();
  const view = first.ownerDocument.defaultView;
  if (!content || !view || typeof first.ownerDocument.createRange !== 'function') return;
  const vertical = view.getComputedStyle(first).writingMode?.startsWith('vertical') ?? false;
  const doc = first.ownerDocument;
  const overlay = doc.createElement('div');
  overlay.className = vertical ? `${OVERLAY_CLASS} ${OVERLAY_CLASS}-vertical` : OVERLAY_CLASS;
  overlay.setAttribute('aria-hidden', 'true');
  const handles = { start: handleElement(doc, 'start'), end: handleElement(doc, 'end') };
  overlay.append(handles.start, handles.end);
  content.append(overlay);
  const knobs = { start: handles.start.firstElementChild as HTMLElement, end: handles.end.firstElementChild as HTMLElement };

  const place = (from: HTMLElement, to: HTMLElement) => {
    if (!shown) return;
    shown.first = from;
    shown.last = to;
    const boxes = textBoxes(from, to);
    const head = boxes[0];
    const tail = boxes.at(-1);
    if (!head || !tail) return;
    const origin = overlay.getBoundingClientRect();
    const along = padAlongFor(from);
    if (vertical) {
      // Lines run down the screen: each bar lies across its line at the fill's end, as wide as the line.
      const across = (handle: HTMLElement, y: number, box: DOMRect) => {
        handle.style.top = `${y - origin.top}px`;
        handle.style.left = `${box.left - OUTLINE_PAD_PX - origin.left}px`;
        handle.style.width = `${box.width + 2 * OUTLINE_PAD_PX}px`;
      };
      across(handles.start, head.top - along, head);
      across(handles.end, tail.bottom + along, tail);
      return;
    }
    const rtl = view.getComputedStyle(from).direction === 'rtl';
    // At the fill's ends, which stand off the text: `along` beside it, OUTLINE_PAD_PX above and below.
    const put = (handle: HTMLElement, x: number, box: DOMRect) => {
      handle.style.left = `${x - origin.left}px`;
      handle.style.top = `${box.top - OUTLINE_PAD_PX - origin.top}px`;
      handle.style.height = `${box.height + 2 * OUTLINE_PAD_PX}px`;
    };
    const out = rtl ? 1 : -1;
    put(handles.start, (rtl ? head.right : head.left) + out * along, head);
    put(handles.end, (rtl ? tail.left : tail.right) - out * along, tail);
  };

  shown = { content, overlay, knobs, first, last, callbacks, place, vertical };
  place(first, last);
  // In the capture phase: before the reader's gestures, which listen on the content as the press bubbles up.
  content.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('resize', onResize);
}

/** A handle: the element, as tall as the line, which draws the bar, and its knob. */
function handleElement(doc: Document, end: PhraseEnd): HTMLElement {
  const handle = doc.createElement('div');
  handle.className = `${HANDLE_CLASS} ${HANDLE_CLASS}-${end}`;
  const knob = doc.createElement('div');
  knob.className = `${HANDLE_CLASS}-knob`;
  handle.append(knob);
  return handle;
}

/** Keep an event from the page: from the reader's gestures, the browser's scrolling and its menu. */
function own(event: Event): void {
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
}

/**
 * A press on the content: a handle's when endHandleAt says so. The bar, not
 * the pointer, then picks the word: the pointer keeps the distance from the
 * bar it had when it came down, so that a finger does not cover the word it
 * moves to.
 */
function onPointerDown(event: PointerEvent): void {
  if (!shown || event.button !== 0) return;
  const end = endHandleAt(event.clientX, event.clientY, event.pointerType);
  if (!end) return;
  own(event);
  const bar = shown.knobs[end].parentElement!.getBoundingClientRect();
  drag = { id: event.pointerId, end, dx: bar.left + bar.width / 2 - event.clientX, dy: bar.top + bar.height / 2 - event.clientY, word: null, moved: false };
  shown.overlay.classList.add(`${OVERLAY_CLASS}-dragging`);
  window.addEventListener('pointermove', onPointerMove, true);
  window.addEventListener('pointerup', onPointerEnd, true);
  window.addEventListener('pointercancel', onPointerEnd, true);
  window.addEventListener('touchmove', own, { capture: true, passive: false });
  window.addEventListener('click', onClick, true);
  window.addEventListener('contextmenu', own, true);
}

function onPointerMove(event: PointerEvent): void {
  if (!drag || !shown || drag.id !== event.pointerId) return;
  own(event);
  const word = wordAt(shown.content, event.clientX + drag.dx, event.clientY + drag.dy);
  if (!word || word === drag.word) return;
  drag.word = word;
  const ends = shown.callbacks.onDrag(drag.end, word);
  if (!ends) return;
  drag.moved = true;
  shown.place(ends.first, ends.last);
}

function onPointerEnd(event: PointerEvent): void {
  if (!drag || drag.id !== event.pointerId) return;
  own(event);
  const { end, moved } = drag;
  const callbacks = shown?.callbacks;
  clickOwnedUntil = performance.now() + CLICK_AFTER_PRESS_MS;
  endDrag();
  if (moved) callbacks?.onDrop(end);
}

/** The click that follows a press on a handle is the handle's; later ones are the page's again. */
function onClick(event: MouseEvent): void {
  const owned = performance.now() <= clickOwnedUntil;
  window.removeEventListener('click', onClick, true);
  window.removeEventListener('contextmenu', own, true);
  if (owned) own(event);
}

function endDrag(): void {
  drag = null;
  shown?.overlay.classList.remove(`${OVERLAY_CLASS}-dragging`);
  window.removeEventListener('pointermove', onPointerMove, true);
  window.removeEventListener('pointerup', onPointerEnd, true);
  window.removeEventListener('pointercancel', onPointerEnd, true);
  window.removeEventListener('touchmove', own, true);
}
