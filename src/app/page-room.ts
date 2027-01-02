/**
 * Making room for the Contents or Vocabulary column (story W1, Ane's pick 1B, 3 Dec 2026).
 *
 * Wider than a phone the column lies over a margin of the page, at the left or the right (column-side.css). When that margin is narrower than the
 * column, the whole page slides away from it, once, to the middle of the room the column leaves, so that no line end
 * is covered. The page moves as one piece (a transform), so no line rewraps and the text keeps its size.
 * Closing the column slides the page back.
 */
import { PANEL_RESIZED, RESIZING_CLASS } from './panel-width';
import { WIDER_THAN_PHONE } from '../screen-size';
import type { PlaceOnScreen } from '../reader/reader';

/** The reader's place, taken and held through a rewrap (the reader's placeOnScreen, holdPlace and holdWord). */
export interface PlaceKeeper {
  onScreen(): PlaceOnScreen | null;
  hold(at?: PlaceOnScreen): void;
  /** Hold the word the reader pressed where it is; false when none is on screen. */
  holdPressed(): boolean;
  /** Counts the times the app took the reader somewhere else in the book (the reader's jumps). */
  jumps(): number;
}
const NO_PLACE: PlaceKeeper = { onScreen: () => null, hold: () => {}, holdPressed: () => false, jumps: () => 0 };

/** Wider than this, the column lies over the margin; narrower, the panel covers the screen and nothing moves. */
const WIDE = WIDER_THAN_PHONE;
/** The least the page keeps from the window's left edge when the room is too small for page and column both. */
const MIN_LEFT_GAP = 16;
/** The CSS property the host's transform reads (page-room.css). */
export const PAGE_SHIFT_PROPERTY = '--hl-page-shift';
/** On the scroller while the page in it is moved aside (page-room.css). */
export const PAGE_ASIDE_ATTRIBUTE = 'data-page-aside';
/**
 * In vertical text the block of columns is the scroller itself (story V5), so the scroller moves, by this property.
 * Not the host's: the host would inherit it and move twice.
 */
export const BLOCK_SHIFT_PROPERTY = '--hl-block-shift';
/**
 * The width the text may take, set on the host while Vocabulary shows a word's page (VT10, WP13): that column is too
 * wide for the page to slide clear of it, so the text rewraps into the room left of it, as the locked
 * mockup drew it. Through the rewrap the word the reader pressed stays where it is, else the first word on screen.
 */
export const ROOM_WIDTH_PROPERTY = '--hl-room-width';
/** Narrower than this the text is not rewrapped: it slides, and the column covers line ends, as before. */
const MIN_ROOM = 260;
/**
 * Justified text needs a column of about 520 px (sizes.css): in less, beside a place on a tablet or an open folding
 * phone, a line of three words spread across the whole column. The text is then ragged, as on a phone (book-theme.css).
 */
const JUSTIFIED_FROM = 520;
const NARROW_ROOM_ATTRIBUTE = 'data-narrow-room';

export interface Room {
  /** The left edge of the reading area, in screen pixels. */
  roomLeft: number;
  /** The right edge of the window, where a column on the right is anchored. */
  roomRight: number;
  /** The text's left and right edges as laid out with no shift. */
  textLeft: number;
  textRight: number;
  /** The column's width; 0 when no column is open. */
  column: number;
  /** The side the column opens on (column-side.css). */
  side?: 'left' | 'right';
}

/**
 * How far to move the page, in pixels: none when the column fits in the margin, else enough to centre the text in the
 * room beside the column, never closer than MIN_LEFT_GAP to the window's edge. Left (0 or less) for a column on the
 * right, right (0 or more) for one on the left.
 */
export function pageShift({ roomLeft, roomRight, textLeft, textRight, column, side = 'right' }: Room): number {
  if (column <= 0) return 0;
  const width = textRight - textLeft;
  if (side === 'left') {
    const columnRight = roomLeft + column;
    if (textLeft >= columnRight) return 0;
    const centred = columnRight + (roomRight - columnRight - width) / 2;
    const left = Math.min(roomRight - MIN_LEFT_GAP - width, centred);
    return Math.round(Math.max(0, left - textLeft));
  }
  const columnLeft = roomRight - column;
  if (textRight <= columnLeft) return 0;
  const centred = roomLeft + (columnLeft - roomLeft - width) / 2;
  const left = Math.max(roomLeft + MIN_LEFT_GAP, centred);
  return Math.round(Math.min(0, left - textLeft));
}

/**
 * The open column: Contents, Vocabulary, or a place opened as a frame (Settings, Help, the Diary, Practice, Sort). Two
 * can be open, one over the other (Help opened from Vocabulary): the widest, which the page must clear (R23 youssef-2:
 * the page made room for Vocabulary under Help, and Help covered the starts of the Arabic lines).
 */
function openColumn(doc: Document): HTMLElement | null {
  const open = [...doc.querySelectorAll<HTMLElement>('.toc-panel.open, .vocab-panel.open, .frame-column[open]')];
  return open.reduce<HTMLElement | null>((widest, column) => (widest && widest.offsetWidth >= column.offsetWidth ? widest : column), null);
}

/**
 * The columns the text rewraps beside, rather than slide under: Vocabulary showing a word's page, beside its list (VT10)
 * or alone in the column, as on an iPad (story WP13), where the reader goes between the word's sentences and the book;
 * and Sort, wide on purpose to show its list beside the card (sorting pile, B2), which no laptop margin clears: the page
 * slid under it and was cut mid-word (R19 hana-7, and the laptop walkthrough of 14 Dec). Other columns (Contents,
 * Settings, Practice) slide the page clear when the room allows, which saves rewrapping a long chapter; where sliding
 * cannot clear them, as on a tablet, the text rewraps beside them too (see clearsBySliding).
 */
/** Which side the column is on: its middle left of the window's middle is the left. */
function columnSide(column: HTMLElement, doc: Document): 'left' | 'right' {
  const box = column.getBoundingClientRect();
  return box.left + box.width / 2 < doc.documentElement.clientWidth / 2 ? 'left' : 'right';
}

function rewrapsBeside(column: HTMLElement): boolean {
  return column.classList.contains('side-by-side') || column.classList.contains('showing-entry') || column.classList.contains('sort-column');
}

/**
 * Whether sliding the page left clears the column: the text's own width fits in the room left of it. On a tablet
 * (768 px) Vocabulary, Practice, Settings and Contents covered the text mid-word, while Sort rewrapped beside it, so
 * places disagreed (design check, 17 Dec). Not known yet (no text laid out): yes, as before.
 */
export function clearsBySliding(textWidth: number, space: number): boolean {
  return textWidth <= 0 || textWidth <= space;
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
 * The block of vertical columns (story V5): the scroller's left and right edges as laid out with no shift. From
 * offsets, which a transform leaves alone.
 */
function blockBox(scroller: HTMLElement): { left: number; right: number } | null {
  const parent = scroller.offsetParent;
  if (!(parent instanceof HTMLElement)) return null;
  const left = parent.getBoundingClientRect().left + scroller.offsetLeft;
  return { left, right: left + scroller.offsetWidth };
}

/**
 * Keep the page clear of the open column while `columnOpen` says one is open: measures again when the
 * window, the column (dragged wider) or the text (a new size) changes. Returns the cleanup, which slides
 * the page back.
 */
export function makeRoomForColumn(scroller: HTMLElement, host: HTMLElement, place: PlaceKeeper = NO_PLACE): () => void {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  let shift = 0;
  let frame = 0;
  let watched: HTMLElement | null = null;
  const resize = new ResizeObserver(() => schedule());

  /** What moves: the page in horizontal text, the block of columns in vertical text. */
  const pageTarget = { element: host, property: PAGE_SHIFT_PROPERTY };
  const blockTarget = { element: scroller, property: BLOCK_SHIFT_PROPERTY };
  let moved = pageTarget;
  const apply = (next: number, target = moved) => {
    if (next === shift && target === moved) return;
    if (target !== moved) moved.element.style.removeProperty(moved.property);
    moved = target;
    shift = next;
    if (shift === 0) moved.element.style.removeProperty(moved.property);
    else moved.element.style.setProperty(moved.property, `${shift}px 0`);
    scroller.toggleAttribute(PAGE_ASIDE_ATTRIBUTE, shift !== 0 && moved === pageTarget);
  };
  let roomWidth = 0;
  /** The text's own width, measured while it is not rewrapped: what a slide has to clear. */
  let natural = 0;
  /**
   * The place as it was before the first rewrap, kept until the reader moves the page, or goes to another place in the
   * book from the column: closing Vocabulary after Open in book brought back the place left (Ane, 30 Dec 2026). Each rewrap holds this same
   * place, not the first word on screen at the time: in the narrower lines another word was first, and holding that one
   * through the rewrap back left the page half a line off where the reader had it (place-events, tablet, Sort looked
   * at, 15 Dec).
   */
  let before: { at: PlaceOnScreen | null; jumps: number } | null = null;
  const moves = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;
  const forget = () => {
    before = null;
  };
  for (const kind of moves) scroller.addEventListener(kind, forget, { passive: true });
  /** Rewrap the text to this many pixels (0: its own measure), keeping the reader's place. */
  const rewrap = (width: number) => {
    if (width === roomWidth) return;
    const opening = roomWidth === 0;
    if (before?.jumps !== place.jumps()) before = { at: place.onScreen(), jumps: place.jumps() };
    if (!(opening && place.holdPressed())) place.hold(before.at ?? undefined);
    if (width === 0) before = null;
    roomWidth = width;
    host.toggleAttribute(NARROW_ROOM_ATTRIBUTE, width > 0 && width < JUSTIFIED_FROM);
    if (width === 0) host.style.removeProperty(ROOM_WIDTH_PROPERTY);
    else host.style.setProperty(ROOM_WIDTH_PROPERTY, `${width}px`);
  };

  const measure = () => {
    frame = 0;
    // While an edge is dragged the text is not rewrapped at each move: a rewrap lays out the whole chapter, which in a
    // long one took the browser longer than a frame (thread "Find why dragging feels laggy", 8 Dec 2026). The page
    // slides clear of the column meanwhile, and rewraps once, when the edge is let go (PANEL_RESIZED).
    const dragging = doc.documentElement.classList.contains(RESIZING_CLASS);
    const column = openColumn(doc);
    // The column is lazy: it may take a few frames to arrive.
    if (!column) return schedule();
    if (column !== watched) {
      if (watched) resize.unobserve(watched);
      // Its outer width, which is what the room is worked out from: with a word open beside Vocabulary's list (VT10)
      // the panel widens by its padding alone, and its content box keeps the list's width.
      resize.observe(column, { box: 'border-box' });
      watched = column;
    }
    const vertical = host.dataset.writing === 'vertical-rl';
    const target = vertical ? blockTarget : pageTarget;
    const scrollerLeft = scroller.getBoundingClientRect().left;
    const space = doc.documentElement.clientWidth - column.offsetWidth - scrollerLeft - 2 * MIN_LEFT_GAP;
    if (roomWidth === 0 && !vertical) {
      const own = textBox(scroller, host);
      if (own) natural = own.right - own.left;
    }
    const beside = rewrapsBeside(column) || !clearsBySliding(natural, space);
    if (!dragging) rewrap(!vertical && win.matchMedia(WIDE).matches && beside && space >= MIN_ROOM ? Math.floor(space) : 0);
    const text = vertical ? blockBox(scroller) : textBox(scroller, host);
    if (!text || !win.matchMedia(WIDE).matches) return apply(0, target);
    // The room starts where the scroller's container starts: in vertical text the scroller is the block, inset from it.
    const room = (vertical ? scroller.offsetParent : scroller)?.getBoundingClientRect().left ?? 0;
    apply(
      pageShift({
        roomLeft: room,
        roomRight: doc.documentElement.clientWidth,
        textLeft: text.left,
        textRight: text.right,
        column: column.offsetWidth,
        side: columnSide(column, doc),
      }),
      target,
    );
  };

  function schedule() {
    if (!frame) frame = win.requestAnimationFrame(measure);
  }

  const content = host.shadowRoot?.querySelector('.book-content');
  if (content) resize.observe(content);
  win.addEventListener('resize', schedule);
  win.addEventListener(PANEL_RESIZED, schedule);
  schedule();

  return () => {
    if (frame) win.cancelAnimationFrame(frame);
    resize.disconnect();
    for (const kind of moves) scroller.removeEventListener(kind, forget);
    win.removeEventListener('resize', schedule);
    win.removeEventListener(PANEL_RESIZED, schedule);
    apply(0);
    rewrap(0);
  };
}
