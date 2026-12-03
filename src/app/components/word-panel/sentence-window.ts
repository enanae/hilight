/**
 * The few words of the sentence around a word that the panel's Here view shows
 * (story R6): about 13 words, the word among them, cut with "…" where the
 * sentence goes on. The panel then never scrolls in its first view.
 */
import { wordPieces } from '../../actions';
import { sentenceAround } from '../../sentence';

/** How many words of the sentence the window shows, the word included. */
export const WINDOW_WORDS = 13;

export interface SentenceWindow {
  before: string;
  word: string;
  after: string;
  /** The whole sentence, for translating it. */
  sentence: string;
}

/**
 * The window over `text` (a sentence) whose words are `words` in order, each as
 * printed; the word in focus runs from word `first` to word `last` (a word cut
 * by markup is several pieces). Null when the words are not found in the text.
 */
export function windowOver(text: string, words: readonly string[], first: number, last: number, size = WINDOW_WORDS): SentenceWindow | null {
  const starts: number[] = [];
  let cursor = 0;
  for (const word of words) {
    const at = text.indexOf(word, cursor);
    if (at < 0) return null;
    starts.push(at);
    cursor = at + word.length;
  }
  const endOf = (i: number) => starts[i]! + words[i]!.length;
  const half = Math.floor((size - (last - first + 1)) / 2);
  let from = Math.max(0, first - half);
  const to = Math.min(words.length - 1, from + size - 1);
  from = Math.max(0, to - size + 1);
  const start = from === 0 ? 0 : starts[from]!;
  const end = to === words.length - 1 ? text.length : endOf(to);
  const before = (start > 0 ? '…' : '') + text.slice(start, starts[first]);
  const after = text.slice(endOf(last), end) + (end < text.length ? '…' : '');
  return { before, word: text.slice(starts[first], endOf(last)), after, sentence: text };
}

/** The window around the word of `span` in the page, or null when its sentence is not found. */
export function sentenceWindow(span: HTMLElement, language: string): SentenceWindow | null {
  const found = sentenceAround(span, language);
  if (!found) return null;
  const pieces = wordPieces(span);
  const first = found.spans.indexOf(pieces[0] ?? span);
  const last = found.spans.indexOf(pieces[pieces.length - 1] ?? span);
  if (first < 0 || last < first) return null;
  // Spaces inside a word's text were made single by sentenceAround; the words' own text is matched the same way.
  const words = found.spans.map((piece) => (piece.textContent ?? '').replace(/\s+/g, ' '));
  return windowOver(found.text, words, first, last);
}
