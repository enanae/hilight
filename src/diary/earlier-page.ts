/**
 * Which sessions a reader can read a page from again, and which page of one: the stretch of its text with the most
 * words looked up. The text itself comes from the book (app/earlier-page.ts).
 */
import type { Sitting } from './sittings';

/** A page is offered once it was read this long ago: sooner, reading it again is mostly remembering it. */
export const EARLIER_AFTER_MS = 14 * 24 * 60 * 60 * 1000;
/** A page with fewer different words looked up was not a hard one. */
export const LEAST_LOOKED_UP = 3;
/** A session with fewer words read says little about how hard its text was. */
const LEAST_READ = 100;
/** Pages are taken from at most this many sessions, the hardest first. */
const HARDEST = 10;
/** About this many words make a page: a paragraph or two, which fit a phone with the buttons under it. */
const PAGE_WORDS = 40;

export const lookedUpIn = (sitting: Sitting): string[] => sitting.words.filter((word) => word.looked).map(({ word }) => word);

/** How much of what was read had to be looked up, for putting sessions in order. */
const hardness = (sitting: Sitting): number => lookedUpIn(sitting).length / sitting.read!;

/** The sessions long enough ago to read a page from again, the one with the most look-ups for the words read first. */
export function hardestSittings(sittings: readonly Sitting[], now: number): Sitting[] {
  return sittings
    .filter((sitting) => now - sitting.end >= EARLIER_AFTER_MS && (sitting.read ?? 0) >= LEAST_READ && lookedUpIn(sitting).length >= LEAST_LOOKED_UP)
    .sort((a, b) => hardness(b) - hardness(a))
    .slice(0, HARDEST);
}

/** A piece of a page's text; `word` is the word its level is kept under, absent for spaces, punctuation and names. */
export interface PagePiece {
  text: string;
  word?: string;
  /** What the language pack gives for looking the word up. */
  lookup?: string;
  gloss?: string;
}

/** One sentence of the text a session went through. Sentences of one paragraph share `paragraph`. */
export interface PageSentence {
  paragraph: number;
  pieces: PagePiece[];
}

const wordsOf = (sentence: PageSentence): string[] => sentence.pieces.flatMap(({ word }) => word ?? []);

/** The sentences from `start` on that make one page. */
function pageFrom(sentences: readonly PageSentence[], start: number): PageSentence[] {
  let words = 0;
  const after = sentences.slice(start).findIndex((sentence) => (words += wordsOf(sentence).length) >= PAGE_WORDS);
  return sentences.slice(start, after < 0 ? undefined : start + after + 1);
}

/** The page with the most different words of `lookedUp`; null when none has LEAST_LOOKED_UP of them. */
export function hardestPage(sentences: readonly PageSentence[], lookedUp: ReadonlySet<string>): PageSentence[] | null {
  let hardest: PageSentence[] | null = null;
  let most = LEAST_LOOKED_UP - 1;
  for (let start = 0; start < sentences.length; start++) {
    const page = pageFrom(sentences, start);
    const found = new Set(page.flatMap(wordsOf).filter((word) => lookedUp.has(word))).size;
    if (found <= most) continue;
    most = found;
    hardest = page;
  }
  return hardest;
}

/** A page's pieces, paragraph by paragraph. */
export function paragraphsOf(page: readonly PageSentence[]): PagePiece[][] {
  const paragraphs = new Map<number, PagePiece[]>();
  for (const { paragraph, pieces } of page) paragraphs.set(paragraph, [...(paragraphs.get(paragraph) ?? []), ...pieces]);
  return [...paragraphs.values()];
}
