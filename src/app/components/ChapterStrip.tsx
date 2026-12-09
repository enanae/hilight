/**
 * A Known figure's part of the book, drawn (R21 B): the book's chapters as a strip of small segments, those read
 * filled, and under it a lens that widens from the part the figure counts down to the bar below: from one lit chapter
 * (the chapter end, Practice's start). Vocabulary's figure counts the whole book, so it has no strip: the bar is the book.
 */
import type { JSX } from 'preact';
import type { Strip } from '../chapter-strip';

/** `lens` false: the strip alone, as under a book on the start page (how far, not a figure's part). */
export function ChapterStrip({ strip, lens = true }: { strip: Strip; lens?: boolean }): JSX.Element | null {
  const { chapters, read, lit } = strip;
  // A figure of the whole book needs no part pointed at: the bar is the book. A strip and a lens the width of the bar
  // drew a second bar over the one number (nightly clutter review, guideline 15), so the strip shows only a part.
  if (lens && lit === null) return null;
  // The lens's top edge: the lit segment, measured as the segments are laid out (each 1/n of the width less the gaps).
  const from = lit === null ? '0%' : `calc((100% + var(--strip-gap)) * ${lit / chapters})`;
  const to = lit === null ? '100%' : `calc((100% + var(--strip-gap)) * ${(lit + 1) / chapters} - var(--strip-gap))`;
  // Spans, so that the strip may sit inside a button (a book's row on the start page).
  return (
    <span class="chapter-strip" data-many={chapters > 80 ? 'very' : chapters > 40 ? '' : undefined} aria-hidden="true">
      <span class="chapter-strip-row">
        {Array.from({ length: chapters }, (_, i) => (
          <i key={i} data-read={read.has(i) ? '' : undefined} data-lit={i === lit ? '' : undefined} />
        ))}
      </span>
      {lens && <span class="chapter-strip-lens" style={{ clipPath: `polygon(${from} 0, ${to} 0, 100% 100%, 0 100%)` }} />}
    </span>
  );
}
