/**
 * The books of the shelf in a backup file, with their bytes, for moving to
 * another place that has none of them: the Home Screen app on an iPhone (see
 * home-screen.ts), or another browser. Only a backup made for moving holds
 * them, so that the everyday backup stays small. The bytes are kept as base64
 * text, since a backup is a JSON file.
 */
import { addShelfBooks, shelfBookFile, shelfBooks, type ShelfBook } from '../vocab/db';

/** A shelf book as a backup holds it. */
export interface BackupBook extends ShelfBook {
  /** The epub file, base64. */
  data: string;
}

/** Bytes as base64, a slice at a time so that a large book does not overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  const SLICE = 0x8000;
  let text = '';
  for (let i = 0; i < bytes.length; i += SLICE) text += String.fromCharCode(...bytes.subarray(i, i + SLICE));
  return btoa(text);
}

/** Base64 as bytes; null for text that is not base64. */
export function fromBase64(data: string): Uint8Array | null {
  try {
    const text = atob(data);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** The books on the shelf, most recently opened first, each with its bytes; a book whose bytes are gone is left out. */
export async function backupBooks(): Promise<BackupBook[]> {
  const books: BackupBook[] = [];
  for (const book of await shelfBooks()) {
    const file = await shelfBookFile(book.id);
    if (file) books.push({ ...book, data: toBase64(new Uint8Array(await file.arrayBuffer())) });
  }
  return books;
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

/** The well-formed books of a file, in `isLanguage`; others are dropped. */
export function cleanBackupBooks(value: unknown, isLanguage: (code: unknown) => boolean): BackupBook[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown): BackupBook[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const b = entry as Record<string, unknown>;
    const wellFormed =
      isText(b.id) && b.id !== '' && isText(b.name) && isText(b.title) && isText(b.author) && isLanguage(b.language) &&
      isCount(b.sectionIndex) && typeof b.scrollFraction === 'number' && b.scrollFraction >= 0 && b.scrollFraction <= 1 &&
      (b.sectionCount === undefined || isCount(b.sectionCount)) && typeof b.openedAt === 'number' && isText(b.data) && b.data !== '';
    if (!wellFormed) return [];
    const book: BackupBook = {
      id: b.id as string,
      name: b.name as string,
      title: b.title as string,
      author: b.author as string,
      language: b.language as string,
      sectionIndex: b.sectionIndex as number,
      scrollFraction: b.scrollFraction as number,
      openedAt: b.openedAt as number,
      data: b.data as string,
    };
    if (b.sectionCount !== undefined) book.sectionCount = b.sectionCount as number;
    // How far through it the reader was, so that the start page says what it said before the restore and not a guess
    // from the count of the book's files (55% read on the start page, 47% in the book).
    if (isShare(b.progress)) book.progress = b.progress;
    if (isShare(b.story)) book.story = b.story;
    if (isText(b.pageText)) book.pageText = b.pageText;
    if (b.pasted === true) book.pasted = true;
    return [book];
  });
}

/**
 * Put the books on the shelf after those already there (see addShelfBooks): how many were added, and the books of the
 * file that are not on the shelf after it, as the shelf keeps the files of SHELF_MAX books only. Their words are
 * restored all the same (words belong to a language, not to a book); their places are kept by the caller.
 */
export async function restoreBackupBooks(books: readonly BackupBook[]): Promise<{ added: number; left: ShelfBook[] }> {
  const withBytes = books.flatMap(({ data, ...entry }) => {
    const bytes = fromBase64(data);
    return bytes ? [{ ...entry, bytes: bytes.buffer as ArrayBuffer }] : [];
  });
  if (withBytes.length === 0) return { added: 0, left: [] };
  const added = await addShelfBooks(withBytes);
  const onShelf = new Set((await shelfBooks()).map((b) => b.id));
  const seen = new Set<string>();
  const left = withBytes.filter((b) => !onShelf.has(b.id) && !seen.has(b.id) && seen.add(b.id)).map(({ bytes: _, ...entry }) => entry);
  return { added, left };
}
