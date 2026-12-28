/** Where each book was left, kept in localStorage. */
import { readStored, writeStored } from '../storage';
import { titleInKey } from './book-key';
import type { KeptPlace } from './kept-place';

export const BOOK_POSITIONS_KEY = 'hilight-book-positions';
export const BOOK_POSITIONS_MAX = 200;

export interface ReadingPosition {
  sectionIndex: number;
  scrollFraction: number;
  /** The first word on screen, as the characters of the section's text before it (see reader/text-place.ts); restores the place exactly. */
  textOffset?: number;
  /** How far that word's line sat from the top of the page, in lines (reader.ts ReadingPlace.lineShift). */
  lineShift?: number;
  /** The mark in the section where the chapter chosen starts, when the reader left before it was shown (reader.ts headedFor). */
  fragment?: string;
  /** The place left by a jump the reader has not read on from: still their place, with the way back (kept-place.ts). */
  left?: KeptPlace;
}

export interface BookPosition extends ReadingPosition {
  book: string;
  /**
   * The edition the place is in (editions.ts, editionOf): two files of one book with the same title and author keep a
   * place each (R22, graham-1). Absent for places kept before editions were told apart.
   */
  edition?: string;
  /** The text at the place, from its first word on (editions.ts, placeText): it finds the place in another edition. */
  sentence?: string;
  /** The chapter the place is in, as Contents names it. */
  chapter?: string;
}

/** What a place keeps besides where it is: its edition, its text and its chapter. */
export type PlaceAnchor = Pick<BookPosition, 'edition' | 'sentence' | 'chapter'>;

/** A book key, a whole section index of 0 or more and a fraction from 0 to 1 (and, when there is one, a whole text offset of 0 or more). */
export function isBookPosition(value: unknown): value is BookPosition {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.book === 'string' &&
    e.book !== '' &&
    Number.isSafeInteger(e.sectionIndex) &&
    (e.sectionIndex as number) >= 0 &&
    typeof e.scrollFraction === 'number' &&
    e.scrollFraction >= 0 &&
    e.scrollFraction <= 1 &&
    (e.textOffset === undefined || (Number.isSafeInteger(e.textOffset) && (e.textOffset as number) >= 0)) &&
    (e.lineShift === undefined || (typeof e.lineShift === 'number' && Math.abs(e.lineShift) <= 3)) &&
    (e.fragment === undefined || typeof e.fragment === 'string') &&
    (e.edition === undefined || typeof e.edition === 'string') &&
    (e.sentence === undefined || typeof e.sentence === 'string') &&
    (e.chapter === undefined || typeof e.chapter === 'string')
  );
}

/** The stored place left by a jump, or undefined when there is none or it is damaged: the book then opens without it. */
function leftPlace(value: unknown): KeptPlace | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { place, label, path, done, progress } = value as Record<string, unknown>;
  if (typeof place !== 'object' || place === null || !isBookPosition({ ...place, book: 'left' })) return undefined;
  const { sectionIndex, scrollFraction, textOffset, lineShift } = place as ReadingPosition;
  return {
    place: { sectionIndex, scrollFraction, ...(textOffset !== undefined && { textOffset }), ...(lineShift !== undefined && { lineShift }) },
    label: typeof label === 'string' ? label : null,
    path: Array.isArray(path) && path.every((i) => Number.isSafeInteger(i) && i >= 0) ? path : null,
    done: shareOrNull(done),
    progress: shareOrNull(progress),
  };
}

function shareOrNull(value: unknown): number | null {
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : null;
}

/** Most recently read first. */
function storedBookPositions(): BookPosition[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_POSITIONS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isBookPosition) : [];
  } catch {
    return [];
  }
}

/**
 * Where the reader left a book (see bookKey), or null: in the edition given, or the place kept before editions were
 * told apart when none is given.
 */
export function rememberedPosition(key: string, edition?: string): ReadingPosition | null {
  const entry = storedBookPositions().find((e) => e.book === key && e.edition === edition);
  if (!entry) return null;
  const { sectionIndex, scrollFraction, textOffset, lineShift, fragment } = entry;
  const left = leftPlace(entry.left);
  const place = { sectionIndex, scrollFraction, ...(left && { left }) };
  if (fragment !== undefined) return { ...place, fragment };
  if (textOffset === undefined) return place;
  return lineShift === undefined ? { ...place, textOffset } : { ...place, textOffset, lineShift };
}

/** The titles of the books a place is kept for, also of those no longer on the shelf. */
export const titlesWithAPlace = (): string[] => storedBookPositions().map((e) => titleInKey(e.book));

/** Every place kept for a book's key, in every edition, most recently read first. */
export function positionsOf(key: string): BookPosition[] {
  return storedBookPositions().filter((e) => e.book === key);
}

/**
 * Remember where a book was left, in its edition (anchor.edition; another edition's place stays as it is); the books
 * read longest ago beyond 200 are dropped. A place given without its text keeps the text kept for it, when it is the
 * same place (a look that left the place as it was, R21 graham-7).
 */
export function rememberPosition(key: string, { sectionIndex, scrollFraction, textOffset, lineShift, fragment, left }: ReadingPosition, anchor: PlaceAnchor = {}): void {
  const stored = storedBookPositions();
  const edition = anchor.edition;
  const before = stored.find((e) => e.book === key && e.edition === edition);
  const rest = stored.filter((e) => e !== before);
  // Clamped here, as a stored fraction outside 0 to 1 is dropped when read.
  const entry: BookPosition = { book: key, sectionIndex, scrollFraction: Math.min(1, Math.max(0, scrollFraction)) };
  if (textOffset !== undefined) entry.textOffset = textOffset;
  if (textOffset !== undefined && lineShift !== undefined && lineShift !== 0) entry.lineShift = lineShift;
  if (fragment !== undefined) entry.fragment = fragment;
  if (left !== undefined) entry.left = left;
  if (edition !== undefined) entry.edition = edition;
  const samePlace = before !== undefined && before.sectionIndex === sectionIndex && before.textOffset === textOffset && before.fragment === fragment;
  const sentence = anchor.sentence ?? (samePlace ? before.sentence : undefined);
  const chapter = anchor.chapter ?? (samePlace ? before.chapter : undefined);
  if (sentence) entry.sentence = sentence;
  if (chapter) entry.chapter = chapter;
  const entries = [entry, ...rest].slice(0, BOOK_POSITIONS_MAX);
  // Not kept when there is no space: the book opens at its start next time.
  writeStored(BOOK_POSITIONS_KEY, JSON.stringify(entries));
}
