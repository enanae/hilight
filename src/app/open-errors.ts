/**
 * What the reader is told when a chosen file does not open as a book (R16 D2, R17 S8): the reason in plain words and
 * what they can do, instead of one message for every failure. Placeholder text, for the writer.
 */

/** The file is not an epub at all, or it was cut short (a download that stopped). */
export const NOT_AN_EPUB = 'This file is not an epub book, or it did not finish downloading. Try downloading it again.';
/** An epub whose inside is missing or broken. */
export const BROKEN_INSIDE = 'This epub is missing parts it needs, so HiLight cannot show it. Try another copy of the book.';
/** An epub packed in a way HiLight cannot unpack. */
export const PACKED_ODDLY = 'This epub is packed in a way HiLight cannot read. Try another copy of the book.';
/** Anything else. */
export const COULD_NOT_OPEN = 'Could not open this book. Download it again, or try another copy of it.';

/** Every message this file can give, so that a later file chosen can take them away. */
export const OPEN_ERRORS: readonly string[] = [NOT_AN_EPUB, BROKEN_INSIDE, PACKED_ODDLY, COULD_NOT_OPEN];

/** The message for an error thrown while opening an epub (src/epub/epub.ts and zip.ts). */
export function whyNotOpened(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/not a zip archive/i.test(message)) return NOT_AN_EPUB;
  if (/compression method|bad local header/i.test(message)) return PACKED_ODDLY;
  if (/^Not an epub/i.test(message)) return BROKEN_INSIDE;
  return COULD_NOT_OPEN;
}
