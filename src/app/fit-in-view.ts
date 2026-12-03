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
  const box = el.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return;
  const fixed = getComputedStyle(el).position === 'fixed';
  // A sheet the window's width (the Text sheet on a phone) lies edge to edge, as drawn.
  const edgeToEdge = box.width >= window.innerWidth - 1;
  if (!fixed && !edgeToEdge && box.left < MARGIN) el.style.translate = `${MARGIN - box.left}px 0`;
  const room = window.innerHeight - Math.max(box.top, 0) - (fixed ? 0 : MARGIN);
  if (box.height > room) el.style.maxHeight = `${Math.max(0, Math.floor(room))}px`;
}

/** Fit `el` now and whenever the window changes size; returns a function that stops. */
export function keepInView(el: HTMLElement | null): () => void {
  fitInView(el);
  const again = () => fitInView(el);
  window.addEventListener('resize', again);
  return () => window.removeEventListener('resize', again);
}
