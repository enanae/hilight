/**
 * Making room for the Contents or Vocabulary column (story W1, Ane's pick 1B, 3 Dec 2026).
 *
 * Wider than a phone the column lies over the page's right margin. When that margin is narrower than the
 * column, the whole page slides left, once, to the middle of the room the column leaves, so that no line end
 * is covered. The page moves as one piece (a transform), so no line rewraps and the text keeps its size.
 * Closing the column slides the page back.
 */

/** Wider than this, the column lies over the margin; narrower, the panel covers the screen and nothing moves. */
const WIDE = '(min-width: 600px)';
/** The least the page keeps from the window's left edge when the room is too small for page and column both. */
const MIN_LEFT_GAP = 16;
/** The CSS property the host's transform reads (reading-screen.css). */
export const PAGE_SHIFT_PROPERTY = '--hl-page-shift';

export interface Room {
  /** The left edge of the reading area, in screen pixels. */
  roomLeft: number;
  /** The right edge of the window, where the column is anchored. */
  roomRight: number;
  /** The text's left and right edges as laid out with no shift. */
  textLeft: number;
  textRight: number;
  /** The column's width; 0 when no column is open. */
  column: number;
}

/**
 * How far to move the page, in pixels (0 or less): none when the column fits in the margin, else enough to
 * centre the text in the room left of the column, never closer than MIN_LEFT_GAP to the window's edge.
 */
export function pageShift({ roomLeft, roomRight, textLeft, textRight, column }: Room): number {
  if (column <= 0) return 0;
  const columnLeft = roomRight - column;
  if (textRight <= columnLeft) return 0;
  const width = textRight - textLeft;
  const centred = roomLeft + (columnLeft - roomLeft - width) / 2;
  const left = Math.max(roomLeft + MIN_LEFT_GAP, centred);
  return Math.round(Math.min(0, left - textLeft));
}

/** The open column: Contents, Vocabulary or Practice, whichever is open. */
function openColumn(doc: Document): HTMLElement | null {
  return doc.querySelector<HTMLElement>('.toc-panel.open, .vocab-panel.open, .practice-column');
}

/**
 * The text's left and right edges, without the page's padding, as laid out with no shift. Worked out from
 * sizes, which a transform leaves alone, so a measure taken while the page slides is right too: the page is
 * centred in the scroller (book-theme.css, .book-content).
 */
function textBox(scroller: HTMLElement, host: HTMLElement): { left: number; right: number } | null {
  const content = host.shadowRoot?.querySelector<HTMLElement>('.book-content');
  if (!content) return null;
  const style = getComputedStyle(content);
  const pageLeft = scroller.getBoundingClientRect().left + Math.max(0, (scroller.clientWidth - content.offsetWidth) / 2);
  return {
    left: pageLeft + parseFloat(style.paddingLeft),
    right: pageLeft + content.offsetWidth - parseFloat(style.paddingRight),
  };
}

/**
 * Keep the page clear of the open column while `columnOpen` says one is open: measures again when the
 * window, the column (dragged wider) or the text (a new size) changes. Returns the cleanup, which slides
 * the page back.
 */
export function makeRoomForColumn(scroller: HTMLElement, host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  let shift = 0;
  let frame = 0;
  let watched: HTMLElement | null = null;
  const resize = new ResizeObserver(() => schedule());

  const apply = (next: number) => {
    if (next === shift) return;
    shift = next;
    if (shift === 0) host.style.removeProperty(PAGE_SHIFT_PROPERTY);
    else host.style.setProperty(PAGE_SHIFT_PROPERTY, `${shift}px 0`);
  };

  const measure = () => {
    frame = 0;
    const column = openColumn(doc);
    // The column is lazy: it may take a few frames to arrive.
    if (!column) return schedule();
    if (column !== watched) {
      if (watched) resize.unobserve(watched);
      resize.observe(column);
      watched = column;
    }
    const text = textBox(scroller, host);
    const vertical = host.dataset.writing === 'vertical-rl';
    if (!text || vertical || !win.matchMedia(WIDE).matches) return apply(0);
    apply(
      pageShift({
        roomLeft: scroller.getBoundingClientRect().left,
        roomRight: doc.documentElement.clientWidth,
        textLeft: text.left,
        textRight: text.right,
        column: column.offsetWidth,
      }),
    );
  };

  function schedule() {
    if (!frame) frame = win.requestAnimationFrame(measure);
  }

  const content = host.shadowRoot?.querySelector('.book-content');
  if (content) resize.observe(content);
  win.addEventListener('resize', schedule);
  schedule();

  return () => {
    if (frame) win.cancelAnimationFrame(frame);
    resize.disconnect();
    win.removeEventListener('resize', schedule);
    apply(0);
  };
}
