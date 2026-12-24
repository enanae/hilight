/**
 * The foot of a vertical page on a phone (stories VR8 to VR10): what shows in the foot margin under the columns when
 * no panel or message is there, and the bottom line's page button. Vertical text on a phone turns whole pages
 * (vertical-pages.ts); these say which way, once, and how far through the book the reader is.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { PHONE_WIDTH } from '../screen-size';

/** The screens on which vertical text turns whole pages and keeps a foot margin (reader-area.css, reader.ts). */
export const PAGED_SCREEN = PHONE_WIDTH;

const ORDER_SEEN_KEY = 'hilight-vertical-order-seen';
const PAGE_BUTTON_USED_KEY = 'hilight-next-page-used';

/** The picture of the reading order has been closed: it shows once (VR9). */
export const readingOrderSeen = signal(readStored(ORDER_SEEN_KEY) === 'yes');
/** The page button has been pressed: from then on it shows its arrow alone (VR8). */
export const pageButtonUsed = signal(readStored(PAGE_BUTTON_USED_KEY) === 'yes');

export function closeReadingOrder(): void {
  readingOrderSeen.value = true;
  writeStored(ORDER_SEEN_KEY, 'yes');
}

export function notePageButtonUsed(): void {
  if (pageButtonUsed.value) return;
  pageButtonUsed.value = true;
  writeStored(PAGE_BUTTON_USED_KEY, 'yes');
}

/**
 * "Page 12 of 240" through the book's story (VR10), in the pages Contents counts: the story's length is the sum of its
 * chapters' pages (chapterPages in contents.ts), and the page on screen is `place`'s page of its chapter after the
 * chapters before it. Outside a chapter Contents can measure, the page follows how far through the story the reader is
 * (0..1). Null while neither is known.
 */
export function bookPage(chapterPages: readonly number[], place: { chapter: number; page: number } | null, share: number | null): { at: number; of: number } | null {
  const of = chapterPages.reduce((sum, pages) => sum + pages, 0);
  if (of <= 0) return null;
  if (place && place.chapter >= 0 && place.chapter < chapterPages.length) {
    const before = chapterPages.slice(0, place.chapter).reduce((sum, pages) => sum + pages, 0);
    return { at: Math.min(of, before + Math.min(chapterPages[place.chapter]!, Math.max(1, place.page))), of };
  }
  if (share === null) return null;
  return { at: Math.min(of, Math.max(1, Math.floor(share * of) + 1)), of };
}
