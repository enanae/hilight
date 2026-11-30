/**
 * A phrase: a run of neighbouring words in one block of text (paragraph),
 * chosen by a drag, Shift+click or Shift+arrow (see gestures.ts and
 * popup-keys.ts). The words are the reader's word spans; a word cut by markup
 * into several spans counts once, by its first piece.
 */
import { effect, signal } from '@preact/signals';
import { blockOf, textRuns } from '../text/blocks';
import { definition } from '../app/state';
import type { SavedPhrase } from './db';
import { clearOutline, drawOutline, quietOutline } from './outline';

/** The most words a phrase holds. */
export const MAX_PHRASE_WORDS = 12;

/** Why a phrase is shorter than what was dragged over: the word limit, or the end of the block. */
export type PhraseLimit = 'words' | 'block';

export interface Phrase {
  /** The word the selection started from; it stays when the other end moves. */
  anchor: HTMLElement;
  /** The word at the other end. */
  focus: HTMLElement;
  /** The words in reading order, each by its first piece. */
  words: HTMLElement[];
  /** Set when the phrase was cut short. */
  limit: PhraseLimit | null;
  /** The phrase as printed, spaces collapsed. */
  text: string;
  /** The box around its words on screen when it was chosen; the sheet is placed next to it. */
  anchorRect: DOMRect;
  vertical: boolean;
  /** One of its words' definitions is open from the sheet, which comes back when that closes with "Back". */
  viewing: boolean;
  /** A saved phrase opened from the vocabulary panel: it is not tied to words on the page (`words` is empty), and the sheet shows what was saved. */
  saved?: SavedPhrase;
  /** A chunk (a saved phrase on the page) opened by a long press on one of its words: that word, which the sheet offers on its own. */
  pressed?: HTMLElement;
  /** The id of the saved phrase a chunk shows, which may differ from its words' (another inflection). */
  savedId?: string;
  /** A stop of the word-by-word mode (a chunk it stepped onto): the sheet has the mode's moves. */
  stop?: boolean;
  /** A whole sentence taken at once ("Whole sentence"): not cut at MAX_PHRASE_WORDS, and possibly of one word. */
  sentence?: boolean;
}

/** The phrase whose sheet is open (or that a word's definition was opened from), or null. */
export const phrase = signal<Phrase | null>(null);

/** The phrase whose sheet is shown: none while one of its words' definitions is open. */
export function shownPhrase(): Phrase | null {
  const p = phrase.value;
  return p && !p.viewing ? p : null;
}

const PHRASE_CLASS = 'hl-phrase';

/** Whether a span continues the word of the span before it (a word cut by markup). */
const continues = (span: HTMLElement) => span.dataset.cont !== undefined;

/** The first piece of the word a span belongs to. */
export function firstPiece(span: HTMLElement): HTMLElement {
  if (!continues(span)) return span;
  const pieces = blockPieces(blockOf(span));
  let at = pieces.indexOf(span);
  while (at > 0 && continues(pieces[at]!) && pieces[at - 1]!.dataset.word === span.dataset.word) at--;
  return pieces[at] ?? span;
}

/** Every word span of the block, pieces included, in document order; not those of blocks inside it. */
function blockPieces(block: Element): HTMLElement[] {
  return [...block.querySelectorAll<HTMLElement>('.hl-word')].filter((span) => blockOf(span) === block);
}

/** The words of a block, each by its first piece. */
export function blockWords(block: Element): HTMLElement[] {
  return blockPieces(block).filter((span) => !continues(span));
}

/** All the pieces of the given words, in order. */
export function piecesOf(words: HTMLElement[]): HTMLElement[] {
  if (words.length === 0) return [];
  const pieces = blockPieces(blockOf(words[0]!));
  const set = new Set(words);
  const out: HTMLElement[] = [];
  let inside = false;
  for (const piece of pieces) {
    if (!continues(piece)) inside = set.has(piece);
    if (inside) out.push(piece);
  }
  return out;
}

/**
 * The words from `from` to `to`, in reading order, either way round. They stay
 * in `from`'s block: a `to` outside it ends the phrase at the block's first or
 * last word, and limit says 'block'. More than MAX_PHRASE_WORDS are cut to
 * those nearest `from`, and limit says 'words'.
 */
export function phraseRange(from: HTMLElement, to: HTMLElement): { words: HTMLElement[]; focus: HTMLElement; limit: PhraseLimit | null } {
  const start = firstPiece(from);
  const block = blockOf(start);
  const words = blockWords(block);
  const a = words.indexOf(start);
  let limit: PhraseLimit | null = null;
  let b: number;
  if (blockOf(to) === block) {
    b = words.indexOf(firstPiece(to));
  } else {
    limit = 'block';
    // Before the block or after it, in document order.
    b = to.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING ? 0 : words.length - 1;
  }
  if (a < 0 || b < 0) return { words: [start], focus: start, limit: null };
  if (Math.abs(b - a) >= MAX_PHRASE_WORDS) {
    limit = 'words';
    b = a + Math.sign(b - a) * (MAX_PHRASE_WORDS - 1);
  }
  const chosen = words.slice(Math.min(a, b), Math.max(a, b) + 1);
  return { words: chosen, focus: words[b]!, limit };
}

/** Which end of a phrase moves: the first word or the last. */
export type PhraseEnd = 'start' | 'end';

/**
 * The first and last words of a phrase with one word more (1) or fewer (-1)
 * at one end, within its block and MAX_PHRASE_WORDS, and two words at least;
 * null where that cannot be.
 */
export function phraseEndStep(words: HTMLElement[], end: PhraseEnd, change: 1 | -1): { first: HTMLElement; last: HTMLElement } | null {
  const head = words[0];
  const tail = words.at(-1);
  if (!head || !tail) return null;
  const all = blockWords(blockOf(head));
  let a = all.indexOf(head);
  let b = all.indexOf(tail);
  if (a < 0 || b < 0) return null;
  if (end === 'start') a -= change;
  else b += change;
  const count = b - a + 1;
  if (a < 0 || b >= all.length || count < 2 || count > MAX_PHRASE_WORDS) return null;
  return { first: all[a]!, last: all[b]! };
}

/**
 * The phrase as printed: the block's text from the start of its first word to
 * the end of its last, spaces collapsed, so that punctuation inside it stays.
 */
export function phraseText(words: HTMLElement[]): string {
  const pieces = piecesOf(words);
  const first = pieces[0]?.firstChild;
  const last = pieces.at(-1)?.lastChild;
  const fallback = () => pieces.map((piece) => piece.textContent ?? '').join(' ');
  if (!(first instanceof Text) || !(last instanceof Text)) return fallback();
  const run = textRuns(blockOf(pieces[0]!)).find((r) => r.nodes.includes(first));
  const end = run?.nodes.indexOf(last) ?? -1;
  if (!run || end < 0) return fallback();
  const start = run.offsets[run.nodes.indexOf(first)]!;
  return run.text.slice(start, run.offsets[end]! + last.data.length).replace(/\s+/g, ' ').trim();
}

/** The box around the words' pieces on screen. */
export function phraseRect(words: HTMLElement[]): DOMRect | null {
  const rects = piecesOf(words)
    .filter((piece) => piece.isConnected)
    .map((piece) => piece.getBoundingClientRect());
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

let marked: HTMLElement[] = [];

/**
 * Mark the words on the page: each piece gets the class .hl-phrase (which
 * draws nothing by itself) and the whole run one outline (outline.ts). An
 * empty list removes both.
 */
export function markPhrase(words: HTMLElement[]): void {
  for (const span of marked) span.classList.remove(PHRASE_CLASS);
  marked = piecesOf(words);
  for (const span of marked) span.classList.add(PHRASE_CLASS);
  const first = marked[0];
  const last = marked.at(-1);
  if (first && last && first.isConnected) drawOutline(first, last);
  else clearOutline();
}

/** Whether a word is set in vertical text. */
const isVertical = (word: HTMLElement) => word.ownerDocument.defaultView?.getComputedStyle(word).writingMode?.startsWith('vertical') ?? false;

/** Build the phrase from `from` to `to` (see phraseRange). */
export function makePhrase(from: HTMLElement, to: HTMLElement): Phrase {
  const { words, focus, limit } = phraseRange(from, to);
  const anchor = firstPiece(from);
  return { anchor, focus, words, limit, text: phraseText(words), anchorRect: phraseRect(words) ?? anchor.getBoundingClientRect(), vertical: isVertical(anchor), viewing: false };
}

/**
 * Show the sheet for a whole sentence ("Whole sentence", S in the word-by-word
 * mode): the words of `spans` (pieces count once), however many, and `text`,
 * the sentence as printed with its punctuation and quotes. A sentence of one
 * word is shown too. The definition that was open closes. Null when there are no words.
 */
export function openSentence(spans: HTMLElement[], text: string): Phrase | null {
  const words = [...new Set(spans.map(firstPiece))];
  const first = words[0];
  const last = words.at(-1);
  if (!first || !last) return null;
  const next: Phrase = {
    anchor: first,
    focus: last,
    words,
    limit: null,
    text,
    anchorRect: phraseRect(words) ?? first.getBoundingClientRect(),
    vertical: isVertical(first),
    viewing: false,
    sentence: true,
  };
  definition.value = null;
  markPhrase(words);
  phrase.value = next;
  return next;
}

/**
 * Show the sheet for the phrase from `from` to `to`; the definition of a word
 * that was open closes. Returns the phrase, or null when it is a single word
 * (nothing is shown then, and an open phrase closes).
 */
export function openPhrase(from: HTMLElement, to: HTMLElement, extra: Pick<Phrase, 'pressed' | 'stop' | 'savedId'> = {}): Phrase | null {
  const next = { ...makePhrase(from, to), ...extra };
  if (next.words.length < 2) {
    closePhrase();
    return null;
  }
  definition.value = null;
  markPhrase(next.words);
  phrase.value = next;
  return next;
}

/**
 * Show the sheet of a saved phrase, from the vocabulary panel. It has no words
 * on the page; the card is placed in the middle of the screen (a phone's sheet
 * is at the bottom whatever the anchor).
 */
export function openSavedPhrase(row: SavedPhrase): Phrase {
  const anchor = document.createElement('span');
  const middle = new DOMRect(window.innerWidth / 2, window.innerHeight / 3, 0, 0);
  const next: Phrase = { anchor, focus: anchor, words: [], limit: null, text: row.text, anchorRect: middle, vertical: false, viewing: false, saved: row };
  definition.value = null;
  markPhrase([]);
  phrase.value = next;
  return next;
}

/**
 * Add a word at one end of the shown phrase, or drop one (phraseEndStep). The
 * other end stays the selection's anchor. Returns whether the phrase changed.
 */
export function moveShownPhraseEnd(end: PhraseEnd, change: 1 | -1): boolean {
  const shown = shownPhrase();
  if (!shown || shown.saved) return false;
  const step = phraseEndStep(shown.words, end, change);
  if (!step) return false;
  return end === 'start' ? openPhrase(step.last, step.first) !== null : openPhrase(step.first, step.last) !== null;
}

/** While a drag is under way: the words are tinted, no sheet yet. */
export function previewPhrase(from: HTMLElement, to: HTMLElement): void {
  if (phrase.value) phrase.value = null;
  markPhrase(phraseRange(from, to).words);
}

export function closePhrase(): void {
  phrase.value = null;
  markPhrase([]);
}

/** Close the definition popup and the phrase sheet, whichever is open. */
export function closePopup(): void {
  definition.value = null;
  closePhrase();
}

/** Open one of the phrase's words from its sheet: `define` opens the definition popup for it. */
export function viewPhraseWord(word: HTMLElement, define: (span: HTMLElement) => void): void {
  const p = phrase.value;
  if (!p) return;
  phrase.value = { ...p, viewing: true };
  define(word);
}

/** Back from a word's definition to the phrase's sheet. */
export function backToPhrase(): void {
  const p = phrase.value;
  if (!p) return;
  phrase.value = { ...p, viewing: false };
  definition.value = null;
}

// While one of the phrase's words is open, the phrase's outline steps back for the word's ring.
effect(() => quietOutline(phrase.value?.viewing === true));

// A word's definition opened from the sheet that closes any other way than "Back" closes the phrase too.
effect(() => {
  if (definition.value === null && phrase.peek()?.viewing) closePhrase();
});
