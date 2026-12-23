/**
 * The foot margin of a vertical page on a phone (stories VR9 and VR10), under the columns and above the bottom line.
 * On the book's first page, until closed, it shows which way the page is read: a small page with numbered arrows down
 * the first column, on the right, then the next one, and "Start here". Elsewhere, and once closed, it shows how far
 * through the book the reader is: a thin line that fills from the right, the way the book goes, and "Page 12 of 240 in
 * the book". It is not a slider: it cannot be dragged. A message takes its place (reading-screen.css), and the word's
 * low panel covers it.
 */
import { pageCovered } from '../cover';
import { reader } from '../book-reader';
import { storyPage } from '../chapter-place';
import { formatCount } from '../format';
import { opening } from '../opening';
import { useMediaQuery } from '../use-media';
import { closeReadingOrder, PAGED_SCREEN, readingOrderSeen } from '../vertical-foot';
import { Icon } from './Icon';
import { pointsWithMouse } from '../input-modality';

/**
 * The page buttons beside a two-page spread (story VR11): ‹ at the left turns to the next spread, › at the right goes
 * back, each with its key written under it.
 */
function SpreadTurns() {
  // Kept in place when not shown: the keys come and go with the last press (mouse or finger), and a button that moved
  // when a finger came down after the mouse missed that finger's tap (17 Dec).
  const keyStyle = pointsWithMouse() ? undefined : ({ visibility: 'hidden' } as const);
  return (
    <>
      <div class="spread-turn spread-turn-forward">
        <button type="button" class="spread-turn-button" aria-label="Next page" aria-keyshortcuts="Space" onClick={() => void reader.pageForward()}>
          <Icon name="chevron-left" size={20} />
        </button>
        {/* Space, not ←: the forward arrow selects the page's first word (seam fix Q5). */}
        <kbd aria-hidden="true" style={keyStyle}>
          Space
        </kbd>
      </div>
      <div class="spread-turn spread-turn-back">
        <button type="button" class="spread-turn-button" aria-label="Previous page" aria-keyshortcuts="ArrowRight" onClick={() => void reader.pageBack()}>
          <Icon name="chevron-right" size={20} />
        </button>
        <kbd aria-hidden="true" style={keyStyle}>
          →
        </kbd>
      </div>
    </>
  );
}

export function VerticalFoot() {
  const phone = useMediaQuery(PAGED_SCREEN);
  if (!reader.book.value || reader.vertical?.value !== true || opening.value !== null || pageCovered.value) return null;
  if (!phone) return <SpreadTurns />;
  const page = storyPage();
  // The reading order belongs at the start of the book: anywhere else (its end, a place reopened) the foot shows how
  // far through the book the reader is (readers finding 11).
  const order = !readingOrderSeen.value && page?.at === 1;
  return <div class="vertical-foot">{order ? <ReadingOrder /> : page && <BookProgress page={page} />}</div>;
}

/** Which way a vertical page is read, on the book's first page until closed (VR9). */
function ReadingOrder() {
  return (
    <div class="reading-order" role="note" aria-label="Read down each column, starting at the right">
      <svg class="reading-order-page" viewBox="0 0 132 84" aria-hidden="true">
        <rect x="0.5" y="0.5" width="131" height="83" rx="6" class="reading-order-paper" />
        {/* The columns still to read, faint. */}
        {[28, 46, 64].map((x) => (
          <line key={x} x1={x} y1="14" x2={x} y2="72" class="reading-order-column" />
        ))}
        {/* 2: the next column to the left, after the first. */}
        <line x1="84" y1="22" x2="84" y2="70" class="reading-order-arrow" />
        <path d="M80 64l4 6 4-6" class="reading-order-arrow" />
        {/* 1: down the first column, on the right. */}
        <line x1="104" y1="22" x2="104" y2="70" class="reading-order-arrow" />
        <path d="M100 64l4 6 4-6" class="reading-order-arrow" />
        <path d="M104 72L84 22" class="reading-order-turn" />
        <circle cx="84" cy="12" r="7" class="reading-order-number" />
        <text x="84" y="15.5" class="reading-order-digit">
          2
        </text>
        <line x1="113" y1="12" x2="128" y2="12" class="reading-order-turn" />
        <circle cx="104" cy="12" r="7" class="reading-order-number" />
        <text x="104" y="15.5" class="reading-order-digit">
          1
        </text>
      </svg>
      <span class="reading-order-start">Start here</span>
      <button type="button" class="reading-order-close" aria-label="Close" onClick={closeReadingOrder}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

/** How far through the book (VR10): a line that fills from the right, and the page. */
function BookProgress({ page }: { page: { at: number; of: number } }) {
  const share = page.of <= 1 ? 1 : (page.at - 1) / (page.of - 1);
  return (
    <div class="book-progress">
      <span class="book-progress-page">
        Page {formatCount(page.at)} of {formatCount(page.of)} in the book
      </span>
      <span class="book-progress-line" aria-hidden="true">
        <span class="book-progress-fill" style={{ width: `${share * 100}%` }} />
      </span>
    </div>
  );
}
