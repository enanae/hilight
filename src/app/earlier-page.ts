/**
 * An earlier page to read again, from the Reading log: found in the book by the lines and words its session kept. The
 * book is the one open, or another still on this device, whose file is read for it and let go again.
 */
import { signal } from '@preact/signals';
import type { Book } from '../types';
import type { Sitting } from '../diary/sittings';
import { hardestPage, lookedUpIn, paragraphsOf, type PagePiece, type PageSentence } from '../diary/earlier-page';
import { slicePauses } from '../reader/slices';
import { analyserFor } from '../text/analysers/index';
import { tokenizeBlock } from '../text/book-text';
import { sentenceBounds, wordKey, type Token } from '../text/tokenizer';
import { vocabulary } from '../vocab/vocabulary';
import { shelfLoader } from './compare-books';
import { bookIdOf } from './diary';
import { shelf } from './shelf';
import { shownBook } from './state';

export interface EarlierPage {
  sitting: Sitting;
  firstSentence: string;
  paragraphs: PagePiece[][];
  /** The words of the page that were looked up in the session, as its pieces name them. */
  lookedUp: ReadonlySet<string>;
}

/** The letters of a line it is found by: enough to be the only such line, and before any place where a kept line was cut. */
const LINE_START = 40;
/** The last line kept is the one at the top of the screen: about this much more text was on screen under it. */
const SCREEN_CHARS = 500;
/** A very long session is searched this far, so that a phone answers soon. */
const MOST_CHARS = 40_000;

const isOpen = (sitting: Sitting): boolean => shownBook.value !== null && bookIdOf(shownBook.value) === sitting.book;

const onShelf = (sitting: Sitting) => shelf.value.find(({ id }) => id === sitting.book);

/**
 * Whether the text of the session's book can be read here. A book in a language with a language pack only while it is
 * open: its text is divided into words then, and the pack takes too much memory on a phone to start it for one page.
 */
export function hasItsBook(sitting: Sitting): boolean {
  return isOpen(sitting) || (onShelf(sitting) !== undefined && analyserFor(sitting.language) === null);
}

async function bookOf(sitting: Sitting): Promise<Book | null> {
  if (isOpen(sitting)) return shownBook.peek();
  const kept = onShelf(sitting);
  return kept ? shelfLoader(kept)() : null;
}

const oneSpaced = (text: string): string => text.replace(/\s+/g, ' ').trim();

const holds = (line: string) => (block: string): boolean => oneSpaced(block).includes(oneSpaced(line).slice(0, LINE_START));

/** The paragraphs the session went through; none when its lines are not in the book, as in another edition of it. */
async function blocksRead(book: Book, sitting: Sitting): Promise<string[]> {
  const { firstLine, lastLine, startSection, endSection } = sitting;
  if (!firstLine || !lastLine) return [];
  const blocks = await book.textBlocks(startSection);
  const first = blocks.findIndex(holds(firstLine));
  if (first < 0) return [];
  const read = blocks.slice(first);
  for (let section = startSection + 1; section <= endSection; section++) read.push(...(await book.textBlocks(section)));
  const last = read.map(holds(lastLine)).lastIndexOf(true);
  return last < 0 ? [] : upTo(read, last);
}

/** The paragraphs up to `last` and the rest of its screen, and never more than MOST_CHARS. */
function upTo(blocks: readonly string[], last: number): string[] {
  let all = 0;
  let below = 0;
  return blocks.filter((block, i) => {
    const wanted = all < MOST_CHARS && below < SCREEN_CHARS;
    all += block.length;
    if (i > last) below += block.length;
    return wanted;
  });
}

function pieceOf(token: Token, language: string): PagePiece {
  const { text, isWord, isName, lookup, gloss } = token;
  if (!isWord || isName) return { text };
  return { text, word: vocabulary.levelWord(language, wordKey(token, language)), ...(lookup && { lookup }), ...(gloss && { gloss }) };
}

/** A few words with no full stop or other mark after them: a chapter's title, not a paragraph of its text. */
const isHeading = (block: string, tokens: readonly Token[]): boolean => !/\p{P}\s*$/u.test(block) && tokens.filter(({ isWord }) => isWord).length < 6;

/** The sentences of a paragraph, each with its pieces; none for a heading. */
function sentencesOf(block: string, paragraph: number, language: string): PageSentence[] {
  const tokens = tokenizeBlock(block, language);
  if (isHeading(block, tokens)) return [];
  const sentences = sentenceBounds(block, language).map(({ end }) => ({ end, paragraph, pieces: [] as PagePiece[] }));
  let at = 0;
  for (const token of tokens) {
    sentences.find(({ end }) => at < end)?.pieces.push(pieceOf(token, language));
    at += token.text.length;
  }
  return sentences;
}

const textOf = ({ pieces }: PageSentence): string => pieces.map(({ text }) => text).join('').trim();

async function find(sitting: Sitting): Promise<EarlierPage | null> {
  const book = await bookOf(sitting);
  if (!book) return null;
  const { language } = sitting;
  const pause = slicePauses();
  const sentences: PageSentence[] = [];
  for (const [paragraph, block] of (await blocksRead(book, sitting)).entries()) {
    sentences.push(...sentencesOf(block, paragraph, language));
    await pause();
  }
  const lookedUp = new Set(lookedUpIn(sitting).map((word) => vocabulary.levelWord(language, word)));
  const page = hardestPage(sentences, lookedUp);
  return page && { sitting, firstSentence: textOf(page[0]!), paragraphs: paragraphsOf(page), lookedUp };
}

/** The pages found since HiLight was opened, by session: the log is often opened again, and an old session stays as it is. */
const found = new Map<string, EarlierPage>();

/** The hardest page of a session; null when its book cannot be read or no longer has the text. */
async function earlierPageOf(sitting: Sitting): Promise<EarlierPage | null> {
  const page = found.get(sitting.id) ?? (await find(sitting).catch(() => null));
  if (page) found.set(sitting.id, page);
  return page;
}

/** The next page there is after the one of `current`, going round; the first with none. Null when no session has one. */
export async function pageAfter(sittings: readonly Sitting[], current: Sitting | null): Promise<EarlierPage | null> {
  const from = sittings.findIndex(({ id }) => id === current?.id) + 1;
  for (const sitting of [...sittings.slice(from), ...sittings.slice(0, from)]) {
    const page = await earlierPageOf(sitting);
    if (page) return page;
  }
  return null;
}

/** The page being read again in the Reading log, and the sessions "Another page" goes through; null when none is. */
export const readingAgain = signal<{ page: EarlierPage; sittings: readonly Sitting[] } | null>(null);
