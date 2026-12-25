/**
 * A file that did not open, and why (story O4): one screen in the page's place names the cause, the file, what is
 * wrong in plain words and the next step (OpenFailure.tsx). Causes: a scanned PDF, a PDF whose text can't be turned
 * back into letters, a PDF locked with a password, a locked book, a book of pictures only, a file with no words in it,
 * a damaged file, a reader for its kind of file that could not be fetched offline, no room for another book; a file of a kind HiLight does not open keeps the plain "can't open"
 * message, in the same shape.
 */
import { signal } from '@preact/signals';

export type FailureCause = 'scanned' | 'unreadable' | 'password' | 'locked' | 'pictures' | 'empty' | 'damaged' | 'offline' | 'full' | 'anki' | 'other';

export interface OpenFailure {
  cause: FailureCause;
  file: { name: string; kind: string; size: number };
  /** A book of pictures only: how many pictures it has. */
  pictures?: number;
  /** A file from Anki: import its words. */
  importWords?: () => void;
  /** No room: keep the book again, once the reader has made room. Offline: open the file again. */
  retry?: () => Promise<boolean>;
}

/** The failure shown now, or null. */
export const openFailure = signal<OpenFailure | null>(null);

/** Each cause's heading, what is wrong, and the next step. */
export const FAILURE_TEXT: Record<FailureCause, { heading: string; what: (kind: string) => string; next: (kind: string) => string }> = {
  scanned: {
    heading: 'This PDF has no text to read',
    what: () => 'Its pages are pictures of text, such as scans. HiLight needs the text itself to find words.',
    next: () => 'A different edition of the book, or the same book as an EPUB, often has real text.',
  },
  unreadable: {
    heading: "This PDF's text can't be read",
    what: () => "The letters in this file are stored in a form that can't be turned back into text, so HiLight would only see symbols.",
    next: () => 'Another copy of the book, or the same book as an EPUB, often works.',
  },
  password: {
    heading: 'This PDF needs a password',
    what: () => "Its owner locked it with a password, and HiLight can't open PDFs that are locked.",
    next: () => 'Open it with its password in a PDF app, save a copy without the password, and open that copy here.',
  },
  locked: {
    heading: 'This book is locked',
    what: () => 'The shop it came from has locked its text so that only its own app can read it.',
    next: () => "HiLight can't open locked books. A book without a lock from the same or another source will work.",
  },
  pictures: {
    heading: 'This book has no text to read',
    what: () => 'Its pages are pictures of text, such as scans. HiLight needs the text itself to find words.',
    next: () => 'A different edition of the book often has real text.',
  },
  empty: {
    heading: 'This file has no text to read',
    what: (kind) => `HiLight opened this ${kind} file but found no words in it.`,
    // A .txt file is plain text already: "save it as .txt" went in a circle (red team 21 Dec, F9).
    next: (kind) =>
      kind === 'TXT'
        ? 'If the text shows up in another app, the file may be saved in a form HiLight cannot read. Save it again as plain text (UTF-8), then open the new file.'
        : 'If it shows text in another app, save it there as a plain text file (.txt) and open that copy.',
  },
  damaged: {
    heading: 'This file looks damaged',
    what: (kind) => `HiLight could not read this ${kind} file. Part of it may be missing, for example when a download stopped early.`,
    next: () => 'Download it again, or try another copy of the book.',
  },
  // The code that reads PDFs and Kindle books is stored for offline use once used: the first such file opened offline
  // cannot load it, and the file is fine (N-reading-02).
  offline: {
    heading: 'Opening this file needs the internet',
    what: (kind) => `The file is fine. To read a ${kind} file for the first time, HiLight needs the internet.`,
    next: () => 'Connect to the internet, then press Try again.',
  },
  full: {
    heading: 'No room for another book',
    what: () => 'The browser has run out of space for books on this device. Your words are safe; they take little room.',
    next: () => 'Remove a book you have finished from Recent books. Your words stay.',
  },
  anki: {
    heading: 'This file is from Anki, and is not a book',
    what: () => 'It has flashcards in it. HiLight can give the words on them a level, so that you do not have to mark them while you read.',
    next: () => 'You can also find this in Vocabulary: open the menu ⋯ and choose Import from Anki.',
  },
  other: {
    heading: "HiLight can't open this file",
    what: () => 'HiLight opens EPUB and PDF books, Kindle books (MOBI, AZW3) without a lock, plain text files (.txt) and subtitles (.srt, .vtt).',
    next: () => 'If the same book exists as an EPUB, open that one.',
  },
};

/**
 * No room, for a reader with no book stored to remove (often a brand-new reader on a full phone): "Remove a book you
 * have finished" and "Your words are safe" meant nothing to them (first-session break test, 17 Dec).
 */
export const FULL_WITH_NO_BOOKS = {
  what: 'There is not enough room left on this device to store this book.',
  next: 'Make room on the device, for example by deleting photos or apps you no longer need, then press Try again.',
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
 * ".epub" is a PDF); a locked book is an EPUB unless its name says Kindle, and a book of pictures is an EPUB.
 */
export function failureKind(name: string, cause: FailureCause): string {
  const kind = fileKind(name);
  if (cause === 'scanned' || cause === 'unreadable' || cause === 'password') return 'PDF';
  if (cause === 'locked') return KINDLE_KINDS.has(kind) ? kind : 'EPUB';
  if (cause === 'pictures') return 'EPUB';
  return kind;
}

/** What a file chosen as a book is. */
export type FileKind = 'epub' | 'kindle' | 'pdf' | 'text' | 'subtitles' | 'other';

const TEXT_EXTENSIONS = new Set(['txt', 'text']);
const SUBTITLE_EXTENSIONS = new Set(['srt', 'vtt']);

/**
 * A copy of the reader's words saved from HiLight ("HiLight words, iPhone, 9 Dec 2026, 20.15.json"), dropped on the
 * window or chosen as a book: it begins `{"app":"hilight"`. Readers drag it in as they would a book (red team, 21 Dec).
 */
export async function isCopyOfWords(file: Blob): Promise<boolean> {
  const head = await file
    .slice(0, 64)
    .text()
    .catch(() => '');
  return /^\ufeff?\s*\{\s*"app"\s*:\s*"hilight"/u.test(head);
}

/**
 * What a file chosen as a book is, by its first bytes (a renamed file says what it is there) and else its name:
 * an epub (a zip archive), a Kindle file, a PDF, subtitles, a plain text file, or something else.
 */
export async function fileCause(file: Blob & { name: string }): Promise<FileKind> {
  const head = new Uint8Array(await file.slice(0, 68).arrayBuffer().catch(() => new ArrayBuffer(0)));
  const text = String.fromCharCode(...head);
  if (text.startsWith('%PDF')) return 'pdf';
  if (text.slice(60, 68) === 'BOOKMOBI') return 'kindle';
  if (text.startsWith('PK')) return 'epub';
  if (/^(\ufeff|\xef\xbb\xbf)?WEBVTT/u.test(text)) return 'subtitles';
  const extension = /\.([a-z0-9]{1,5})$/iu.exec(file.name)?.[1]?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  if (extension in KINDLE_EXTENSIONS) return 'kindle';
  if (SUBTITLE_EXTENSIONS.has(extension)) return 'subtitles';
  if (TEXT_EXTENSIONS.has(extension)) return 'text';
  return extension === 'epub' ? 'epub' : 'other';
}
