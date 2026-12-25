/** What a tap or click on the page does: a word, a link, or a page turn from the edge of the page. */
import type { WordGestureHandlers } from './gestures';
import { fingerOnWord, nearText, wordAt, wordNearestTo } from './word-under-finger';

const EDGE_FRACTION = 0.15;
/** A finger tap this close to the screen's left or right edge turns the page, on a word or not. */
const SCREEN_EDGE_PX = 12;
/**
 * Vertical columns run to the screen's edges, so the 15 % zones hold
 * almost no free margin; the outer 8 % pages even beside a column.
 */
const VERTICAL_EDGE_FRACTION = 0.08;

/** Whether the text runs top to bottom. */
export function isVertical(content: HTMLElement): boolean {
  return content.ownerDocument.defaultView?.getComputedStyle(content).writingMode?.startsWith('vertical') ?? false;
}

/** Where a finger came down before its click, and whether it only stopped the page gliding (page-glide.ts). */
export interface TouchDown {
  x: number;
  y: number;
  stopsGlide: boolean;
}

type TapHandlers = Pick<WordGestureHandlers, 'onTap' | 'onTapNear' | 'onEdgeTap' | 'onLink' | 'onExtend'>;

/** Answers a click on the content; `down` is where the finger that made it came down, null for a mouse. `visible`: see listenForWordGestures. */
export function createTap(content: HTMLElement, handlers: TapHandlers, visible: () => DOMRect): (event: MouseEvent, down: TouchDown | null) => void {
  return (event, down) => {
    const extended = event.shiftKey ? wordAt(event.target) : null;
    if (extended && handlers.onExtend?.(extended)) {
      event.preventDefault();
      return;
    }
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    // A word of a heading is a word, even where the heading is a link: Project Gutenberg books make each chapter title a
    // link back to their contents ("LES TROIS OURS"), and its words could not be opened (first-page check, 14 Dec).
    if (link) {
      event.preventDefault();
      if (!(wordAt(event.target) && link.closest('h1, h2, h3, h4, h5, h6'))) {
        handlers.onLink(link.getAttribute('href') ?? '');
        return;
      }
    }
    if (down?.stopsGlide) return;
    // A finger tap is placed where the finger came down, not where the browser moved its click.
    const [x, y] = down ? [down.x, down.y] : [event.clientX, event.clientY];
    // A finger at the screen's very edge means to turn the page, even where a word reaches the edge (five readers opened
    // the last word of a line, live round 4 Dec). Not in vertical text, whose columns have their own outer zone.
    const screen = content.ownerDocument.defaultView;
    if (down && screen && (x < SCREEN_EDGE_PX || x > screen.innerWidth - SCREEN_EDGE_PX) && !isVertical(content)) {
      handlers.onEdgeTap(x < SCREEN_EDGE_PX ? 'left' : 'right');
      return;
    }
    const span = wordAt(event.target);
    if (span && (!down || fingerOnWord(content, span, x, y))) {
      handlers.onTap(span, down !== null);
      return;
    }
    const near = down ? wordNearestTo(content, x, y) : null;
    const vertical = isVertical(content);
    const box = content.getBoundingClientRect();
    // A box of no width is not laid out (jsdom): the content's box stands for it.
    const shown = visible();
    const view = shown.width > 0 ? shown : box;
    const left = Math.max(box.left, view.left);
    const width = Math.min(box.right, view.right) - left;
    const at = (x - left) / width;
    const edge = at < EDGE_FRACTION ? 'left' : at > 1 - EDGE_FRACTION ? 'right' : null;
    // A tap on a word was taken above. In vertical text the outer 8 % pages beside a column too; elsewhere a tap next to text does not page.
    const outer = at < VERTICAL_EDGE_FRACTION || at > 1 - VERTICAL_EDGE_FRACTION;
    const pages = edge !== null && vertical && outer;
    if (!pages && near && handlers.onTapNear?.(near)) return;
    if (edge && (pages || !nearText(event.target, x, y))) handlers.onEdgeTap(edge);
  };
}

/** What a tap beside the text never turns the page from: the controls of HiLight's own boxes. */
const BOX_CONTROLS = 'button, a[href], input, select, textarea, label, summary, [role="button"]';

/**
 * HiLight's own boxes in the text (the end of a part with its ❦ and buttons, the line under a heading) keep their
 * presses from the word gestures (section-view.ts appBox), and the rows before and after the text (the chapter's end,
 * its title page) lie outside it (chapter-rows.ts), so a tap at the screen's edge beside "End of El
 * puente" did not turn the page, while the same tap beside the text did (red team, 21 Dec 2026). Heard here first, on
 * what holds the content and its rows, in the capture phase: a tap or click on such a box or row, on none of its controls, turns the page by the same
 * zones as beside the text, the outer 15 % of the page or the screen's last 12 px. Not in vertical text, whose boxes
 * sit among the columns.
 */
function edgeTapBesideBox(event: MouseEvent, content: HTMLElement, visible: () => DOMRect, vertical: boolean): 'left' | 'right' | null {
  const path = event.composedPath();
  const inBox = path.some((node) => node instanceof HTMLElement && node.shadowRoot !== null && node.classList.contains('hl-app-text'));
  // A press on the text itself is the word gestures' own.
  const words = path.includes(content) && !inBox;
  const target = path[0];
  if (words || vertical || event.defaultPrevented || !(target instanceof Element) || target.closest(BOX_CONTROLS)) return null;
  const box = visible();
  const width = target.ownerDocument.defaultView?.innerWidth ?? box.right;
  const at = (event.clientX - box.left) / box.width;
  if (at < EDGE_FRACTION || event.clientX < SCREEN_EDGE_PX) return 'left';
  return at > 1 - EDGE_FRACTION || event.clientX > width - SCREEN_EDGE_PX ? 'right' : null;
}

/** Listen for page turns from taps beside HiLight's own boxes in the text (edgeTapBesideBox); returns the way to stop. */
export function listenForEdgeTapsBesideBoxes(content: HTMLElement, onEdgeTap: (edge: 'left' | 'right') => void, visible: () => DOMRect): () => void {
  const onClick = (event: Event): void => {
    const edge = edgeTapBesideBox(event as MouseEvent, content, visible, isVertical(content));
    if (edge) onEdgeTap(edge);
  };
  // The content's rows are its siblings (chapter-rows.ts): heard on what holds them all.
  const holder = content.parentNode ?? content;
  holder.addEventListener('click', onClick, true);
  return () => holder.removeEventListener('click', onClick, true);
}
