/**
 * The paragraphs of a section, for counting pages (Reader.charsPerScreen, Reader.screensLeft, Reader.sectionScreens).
 *
 * A long section's paragraphs off screen are left unlaid (late-layout.ts, content-visibility: auto), each with a
 * guessed height of five lines (book-words.css) whatever its length. Pages counted on the text's height then came out
 * wrong, and differently in each chapter (R21 graham-9, stefan-7, inspect-3: a chapter opened at its top measured 20
 * screens for its real 35, and every chapter's count in Contents changed with it). So a paragraph not drawn is counted
 * by its characters, at the length of the paragraphs drawn.
 *
 * And a page's length in characters is measured on paragraphs only: headings, pictures and the white space around
 * them hold few characters, and a chapter with many of them made every other chapter's count far too long (R21
 * kasia-1: a picture book's story of 1,368 characters said "11 pages", for 3 screens).
 */

export interface ParagraphText {
  /** Their height on the page, in pixels, each with the space after it. */
  height: number;
  /** Their characters of text. */
  chars: number;
}

/**
 * Whether the browser drew the paragraph's text: what is inside a paragraph it skips is hidden from checkVisibility,
 * the paragraph itself is not. A paragraph laid out always (data-hl-laid) is drawn. Where the browser cannot say
 * (older Safari, a paragraph with no word marked), no.
 */
function drawn(paragraph: HTMLElement, late: boolean): boolean {
  if (!late || paragraph.hasAttribute('data-hl-laid')) return true;
  const inside = paragraph.firstElementChild;
  return inside !== null && typeof inside.checkVisibility === 'function' && inside.checkVisibility({ contentVisibilityAuto: true });
}

/** Blocks with no place on the page: empty ones, and those of a long section left out for now (far-text.ts, held-back.ts). */
const OFF_THE_PAGE = ':is([data-hl-empty], [data-hl-far], [data-hl-later])';

/** A paragraph's height with the space to the next block: counted by its characters, its share of a page holds that space. */
function slot(paragraph: HTMLElement, box: DOMRect): number {
  let following = paragraph.nextElementSibling;
  while (following?.matches(OFF_THE_PAGE)) following = following.nextElementSibling;
  const next = following?.getBoundingClientRect().top;
  return next !== undefined && next >= box.bottom ? next - box.top : box.height;
}

/** Whether content leaves its far paragraphs unlaid (reader.ts sets data-hl-long). */
function laysOutLate(content: HTMLElement): boolean {
  return content.dataset.hlLong !== undefined;
}

/**
 * The paragraphs of content, drawn and of guessed height. One off the page has no place on it: counted as lying at the
 * window's top, with the space down to the next block, it made a chapter of 40 screens count as 211, and the pages left
 * fell from 36 to 13 while the chapter was read (simulated readers, 27 Dec 2026).
 */
export function paragraphText(content: HTMLElement): { drawn: ParagraphText; guessed: ParagraphText; charsOffPage: number } {
  const late = laysOutLate(content);
  const sum = { drawn: { height: 0, chars: 0 }, guessed: { height: 0, chars: 0 }, charsOffPage: 0 };
  for (const paragraph of content.querySelectorAll<HTMLElement>('p')) {
    const chars = paragraph.textContent?.length ?? 0;
    if (chars === 0) continue;
    if (paragraph.matches(OFF_THE_PAGE)) {
      sum.charsOffPage += chars;
      continue;
    }
    const into = drawn(paragraph, late) ? sum.drawn : sum.guessed;
    into.height += slot(paragraph, paragraph.getBoundingClientRect());
    into.chars += chars;
  }
  return sum;
}

/** The paragraphs of content not drawn yet, so of guessed height, that lie between from and to (pixels from the top of the window). */
export function guessedText(content: HTMLElement, from = -Infinity, to = Infinity): ParagraphText {
  const sum = { height: 0, chars: 0 };
  if (!laysOutLate(content)) return sum;
  for (const paragraph of content.querySelectorAll<HTMLElement>(`p:not([data-hl-laid], ${OFF_THE_PAGE})`)) {
    if (drawn(paragraph, true)) continue;
    const box = paragraph.getBoundingClientRect();
    if (box.bottom <= from) continue;
    if (box.top >= to) break;
    sum.height += slot(paragraph, box);
    sum.chars += paragraph.textContent?.length ?? 0;
  }
  return sum;
}
