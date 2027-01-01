/** Room kept between an open card and the window's edge, in px. */
const MARGIN = 8;

/**
 * Keep an open card that hangs from its button (the More menu, the Text sheet) inside the window: moved in from the
 * left edge where it would start beyond it (a narrow or zoomed window), and given a height it scrolls inside where it
 * is taller than the room below its top (a phone on its side, a window zoomed to 400 %). A sheet fixed at the bottom
 * of a phone's screen keeps its place and scrolls inside when taller than the screen.
 */
export function fitInView(el: HTMLElement | null): void {
  if (!el) return;
  el.style.removeProperty('max-height');
  el.style.removeProperty('translate');
  const box = restingBox(el);
  if (box.width === 0 && box.height === 0) return;
  const fixed = getComputedStyle(el).position === 'fixed';
  // A sheet the window's width (the Text sheet on a phone) lies edge to edge, as drawn.
  const edgeToEdge = box.width >= window.innerWidth - 1;
  if (!fixed && !edgeToEdge && box.left < MARGIN) el.style.translate = `${MARGIN - box.left}px 0`;
  // The whole window, not what a keyboard leaves of it (visible-area.ts): the sheet lies on the window's bottom edge, and
  // made shorter it would sink behind the keyboard with the field in it.
  const room = window.innerHeight - Math.max(box.top, 0) - (fixed ? 0 : MARGIN);
  if (box.height > room) el.style.maxHeight = `${Math.max(0, Math.floor(room))}px`;
}

/**
 * Where `el` lies once it has come in: its box as laid out, without the translate or transform of its own that moves
 * it meanwhile. A sheet starts its rise from below the screen (motion.css); measured as drawn, it would seem to have
 * no room at all (fitted to 0 px tall).
 */
function restingBox(el: HTMLElement): DOMRect {
  const { width, height } = el.getBoundingClientRect();
  const origin = offsetOrigin(el);
  return new DOMRect(origin.left + el.offsetLeft, origin.top + el.offsetTop, width, height);
}

/** Where `el`'s offsets count from on screen: its offset parent's padding edge, or the window's corner for a fixed box. */
function offsetOrigin(el: HTMLElement): { left: number; top: number } {
  const parent = el.offsetParent;
  if (!parent || parent === el.ownerDocument.body) return { left: 0, top: 0 };
  const box = parent.getBoundingClientRect();
  return { left: box.left + parent.clientLeft, top: box.top + parent.clientTop };
}

/** Fit `el` now and whenever the window changes size; returns a function that stops. */
export function keepInView(el: HTMLElement | null): () => void {
  fitInView(el);
  const again = () => fitInView(el);
  window.addEventListener('resize', again);
  return () => window.removeEventListener('resize', again);
}
