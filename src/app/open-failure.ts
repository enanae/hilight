/**
 * A file that did not open, and why (story O4): one screen in the page's place names the cause, the file, what is
 * wrong in plain words and the next step (OpenFailure.tsx). Causes: a Kindle file, a PDF, a locked book, a book of
 * pictures only, no room for another book; any other file keeps the plain "not an epub" message, in the same shape.
 */
import { signal } from '@preact/signals';

export type FailureCause = 'kindle' | 'pdf' | 'locked' | 'pictures' | 'full' | 'other';

export interface OpenFailure {
  cause: FailureCause;
  file: { name: string; kind: string; size: number };
  /** A book of pictures only: how many pictures it has. */
  pictures?: number;
  /** No room: keep the book again, once the reader has made room. */
  retry?: () => Promise<boolean>;
}

/** The failure shown now, or null. */
export const openFailure = signal<OpenFailure | null>(null);

/** Placeholder text, for the writer: each cause's heading, what is wrong, and the next step. */
export const FAILURE_TEXT: Record<FailureCause, { heading: string; what: (kind: string) => string; next: string }> = {
  kindle: {
    heading: 'This is a Kindle book',
    what: (kind) => `HiLight reads epub books only. This file is ${/^[AEIOU]/u.test(kind) ? 'an' : 'a'} ${kind}, the Kindle format.`,
    next: 'Calibre, a free app for computers, can turn it into an epub. Many libraries also offer the same book as an epub.',
  },
  pdf: {
    heading: 'This is a PDF',
    what: () => "HiLight reads epub books only. In a PDF the lines are fixed on the page, so HiLight can't lay the text out for your screen.",
    next: 'If the same book exists as an epub, open that one.',
  },
  locked: {
    heading: 'This book is locked',
    what: () => 'The shop it came from has locked its text so that only its own app can read it.',
    next: "HiLight can't open locked books. A book without a lock from the same or another source will work.",
  },
  pictures: {
    heading: 'This book has no text to read',
    what: () => 'Its pages are pictures of text, such as scans. HiLight needs the text itself to find words.',
    next: 'A different edition of the book often has real text.',
  },
  full: {
    heading: 'No room for another book',
    what: () => 'The browser has run out of space for books on this device. Your words are safe; they take little room.',
    next: 'Remove a book you have finished from Recent books. Its words stay.',
  },
  other: {
    heading: 'This is not an epub book',
    what: () => 'That file is not an epub book. Please choose a file ending in .epub.',
    next: 'HiLight reads epub books only. If the same book exists as an epub, open that one.',
  },
};

const KINDLE_EXTENSIONS: Record<string, string> = { mobi: 'MOBI', azw: 'AZW', azw3: 'AZW3', kf8: 'AZW3', prc: 'MOBI' };

/** A file's extension in capitals, as its badge shows it ("PDF"), or "FILE" when it has none. */
export function fileKind(name: string): string {
  const extension = /\.([a-z0-9]{1,5})$/iu.exec(name)?.[1];
  return extension ? (KINDLE_EXTENSIONS[extension.toLowerCase()] ?? extension.toUpperCase()) : 'FILE';
}

const KINDLE_KINDS = new Set(Object.values(KINDLE_EXTENSIONS));

/**
 * The badge for a file that did not open: what the file is, which its first bytes may say over its name (a PDF named
 * ".epub" is a PDF); a locked book and a book of pictures are epubs.
 */
export function failureKind(name: string, cause: FailureCause): string {
  const kind = fileKind(name);
  if (cause === 'pdf') return 'PDF';
  if (cause === 'kindle') return KINDLE_KINDS.has(kind) ? kind : 'MOBI';
  if (cause === 'locked' || cause === 'pictures') return 'EPUB';
  return kind;
}

/**
 * What a file chosen as a book is, by its first bytes (a renamed file says what it is there) and else its name:
 * an epub (a zip archive), a Kindle file, a PDF, or something else.
 */
export async function fileCause(file: Blob & { name: string }): Promise<'epub' | 'kindle' | 'pdf' | 'other'> {
  const head = new Uint8Array(await file.slice(0, 68).arrayBuffer().catch(() => new ArrayBuffer(0)));
  const text = String.fromCharCode(...head);
  if (text.startsWith('%PDF')) return 'pdf';
  if (text.slice(60, 68) === 'BOOKMOBI') return 'kindle';
  if (text.startsWith('PK')) return 'epub';
  const extension = /\.([a-z0-9]{1,5})$/iu.exec(file.name)?.[1]?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  if (extension in KINDLE_EXTENSIONS) return 'kindle';
  return extension === 'epub' ? 'epub' : 'other';
}
