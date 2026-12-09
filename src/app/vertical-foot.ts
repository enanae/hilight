/**
 * The foot of a vertical page on a phone (stories VR8 to VR10): what shows in the foot margin under the columns when
 * no panel or message is there, and the bottom line's page button. Vertical text on a phone turns whole pages
 * (vertical-pages.ts); these say which way, once, and how far through the book the reader is.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { PHONE_WIDTH } from '../screen-size';

/** The screens on which vertical text turns whole pages and keeps a foot margin (style.css, reader.ts). */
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
 * "Page 12 of 240" through the book's story (VR10): its length in the reader's pages, at their text size, and the
 * page the reader is on, from how far through the story they are (0..1). Null while either is unknown.
 */
export function bookPage(storyChars: number | null, share: number | null, charsPerPage: number): { at: number; of: number } | null {
  if (storyChars === null || share === null || !(charsPerPage > 0) || storyChars <= 0) return null;
  const of = Math.max(1, Math.round(storyChars / charsPerPage));
  const at = Math.min(of, Math.max(1, Math.floor(share * of) + 1));
  return { at, of };
}
