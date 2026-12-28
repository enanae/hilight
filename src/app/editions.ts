/**
 * Two editions of one book (R22, graham-1): a newer download of a novel has the same title and author, so it is kept
 * under the same bookKey, but its chapters may be renamed, split or preceded by a foreword. A place kept by section
 * number then lands in another chapter. Each edition is told apart by its spine and contents (editionOf) and keeps its
 * own place; a place is carried from one edition to another by its text (findText), never by its section number.
 *
 * The text of a section is counted as the reader counts it (reader/text-place.ts): the characters of the section's
 * HTML put into an element, so that a text offset found here is one the reader can scroll to.
 */
import { CHAPTER_WORDS, PART_WORDS } from '../text/chapter-words';
import type { Book, TocItem } from '../types';

/** A short name for a book's edition: the number of its spine sections and its contents' labels and sections. */
export function editionOf(book: Pick<Book, 'sectionCount' | 'toc'>): string {
  const parts: string[] = [String(book.sectionCount)];
  const walk = (items: readonly TocItem[]) => {
    for (const item of items) {
      parts.push(`${item.label.trim()}@${item.location?.sectionIndex ?? '-'}`);
      walk(item.children);
    }
  };
  walk(book.toc);
  // FNV-1a, 32 bits, twice with different seeds: short enough to store with every place, long enough not to clash.
  return `${hash(parts.join('\n'), 0x811c9dc5)}${hash(parts.join('\r'), 0x01000193)}`;
}

function hash(text: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

/** How many characters of text a kept place keeps, from its first word on. */
export const PLACE_TEXT_CHARS = 100;
/** The shortest piece of a place's text looked for: shorter pieces are found in too many places. */
const SHORTEST_PIECE = 24;

/** Characters that editions set in different ways, each taken to one; one character for one, so offsets stay. */
const SAME_CHARS: Record<string, string> = { '’': "'", '‘': "'", '“': '"', '”': '"', '«': '"', '»': '"', '„': '"', '—': '-', '–': '-', ' ': ' ' };

/** The text with its spaces run together and its quotation marks and dashes made alike, with where each of its characters came from. */
function normalised(raw: string): { text: string; from: number[] } {
  let text = '';
  const from: number[] = [];
  let space = true;
  for (let i = 0; i < raw.length; i++) {
    const c = SAME_CHARS[raw[i]!] ?? raw[i]!;
    if (/\s/.test(c)) {
      if (!space) {
        text += ' ';
        from.push(i);
      }
      space = true;
      continue;
    }
    text += c;
    from.push(i);
    space = false;
  }
  return { text, from };
}

/** The place's text, as kept with a place: the text from `offset` on, its spaces run together, cut at a word's end. */
export function placeText(raw: string, offset = 0): string {
  const text = normalised(raw.slice(offset, offset + PLACE_TEXT_CHARS * 3)).text.trim();
  return cutAtWord(text, PLACE_TEXT_CHARS);
}

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return space >= SHORTEST_PIECE ? cut.slice(0, space) : cut;
}

/** A section's text, as the reader counts it. */
export function sectionText(html: string): string {
  const copy = document.implementation.createHTMLDocument('').createElement('div');
  copy.innerHTML = html;
  return copy.textContent ?? '';
}

/** Where a text was found: its section and the characters of that section's text before it. */
export interface FoundText {
  sectionIndex: number;
  textOffset: number;
}

/**
 * Where `text` (a place's text, or a line kept in History) is in the book: the section nearest `near` that holds it,
 * looking first for the whole text, then for its first 60 and 30 characters. Null when it is not there.
 */
export async function findText(book: Pick<Book, 'sectionCount' | 'section'>, text: string, near = 0): Promise<FoundText | null> {
  const wanted = normalised(text.replace(/[…]+$/u, '')).text.trim();
  if (wanted.length < Math.min(SHORTEST_PIECE, text.trim().length) || !wanted) return null;
  const order = [...Array(book.sectionCount).keys()].sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || a - b);
  const texts = new Map<number, { text: string; from: number[] }>();
  const textOf = async (index: number) => {
    let kept = texts.get(index);
    if (!kept) {
      kept = normalised(sectionText((await book.section(index).catch(() => null))?.html ?? ''));
      texts.set(index, kept);
    }
    return kept;
  };
  const pieces = [...new Set([wanted, cutAtWord(wanted, 60), cutAtWord(wanted, 30)])].filter((p) => p.length >= Math.min(SHORTEST_PIECE, wanted.length));
  for (const piece of pieces) {
    for (const index of order) {
      const section = await textOf(index);
      const at = section.text.indexOf(piece);
      if (at >= 0) return { sectionIndex: index, textOffset: section.from[at]! };
    }
  }
  return null;
}

/** A label's accents off, as chapterCore compares them. */
const withoutAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');
/** "Chapter 7." or "VII." at the start of a label whose accents are off. */
const LEADING_NUMBER = new RegExp(`^\\s*(?:(?:${withoutAccents(`${CHAPTER_WORDS}|${PART_WORDS}`)})\\s*)?(?:\\p{N}+|[ivxlcdm]+)(?![\\p{L}\\p{N}])\\s*[.:)\\-–—]?\\s*`, 'u');

/** A chapter's name without its number and part: "VII. El camino a la montaña" and "Capítulo 7. El camino a la montaña (1.ª parte)" are both "el camino a la montana". */
export function chapterCore(label: string): string {
  return withoutAccents(label)
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]\s*$/u, '')
    .replace(LEADING_NUMBER, '')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first contents entry with the chapter's name (numbers and parts left aside), or null. */
export function chapterByName(toc: readonly TocItem[], label: string | null | undefined): TocItem | null {
  const wanted = label ? chapterCore(label) : '';
  if (!wanted) return null;
  const all: TocItem[] = [];
  const walk = (items: readonly TocItem[]) => {
    for (const item of items) {
      all.push(item);
      walk(item.children);
    }
  };
  walk(toc);
  return all.find((item) => item.location && chapterCore(item.label) === wanted) ?? null;
}

/** The deepest contents entry that starts at or before the section, or null. */
export function chapterEntryAt(toc: readonly TocItem[], sectionIndex: number): TocItem | null {
  let found: TocItem | null = null;
  const walk = (items: readonly TocItem[]) => {
    for (const item of items) {
      const at = item.location?.sectionIndex;
      if (at !== undefined && at <= sectionIndex && (found?.location?.sectionIndex ?? -1) <= at) found = item;
      walk(item.children);
    }
  };
  walk(toc);
  return found;
}

/** The label of that entry, or null. */
export const chapterAt = (toc: readonly TocItem[], sectionIndex: number): string | null => chapterEntryAt(toc, sectionIndex)?.label.trim() || null;
