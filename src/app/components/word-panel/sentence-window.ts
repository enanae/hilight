/**
 * The few words of the sentence around a word that the panel's Here view shows
 * (story R6): about 13 words, the word among them, cut with "…" where the
 * sentence goes on. The panel then never scrolls in its first view.
 */
import { findByKey, wordKeyOf } from '../../../text/word-key';
import { wordPieces } from '../../actions';
import { sentenceAround } from '../../sentence';
import { classFromWordBefore } from '../../../text/degree-words';
import { grammarWords } from '../../../phrases/grammar-words';

/** How many words of the sentence the window shows, the word included. */
export const WINDOW_WORDS = 13;

/**
 * Whether the window shows the whole sentence (story V1): in Japanese and Chinese the verb and what the sentence turns
 * on often come at its end, and a word there is a character or two, so thirteen of them leave the sentence cut short.
 */
export function wholeSentence(language: string): boolean {
  const base = language.toLowerCase().split('-')[0];
  return base === 'ja' || base === 'zh';
}

export interface SentenceWindow {
  before: string;
  word: string;
  after: string;
  /** The whole sentence, for translating it. */
  sentence: string;
  /** The word's class in this sentence, where the language's analyser gave one (Token.wordClass, the page's data-class). */
  wordClass?: string;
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
  return windowOver(found.text, words, first, last, wholeSentence(language) ? words.length : WINDOW_WORDS);
}

/** The window around a phrase of the page (story R12): its words marked as one, the window as wide as for a word. */
export function phraseWindow(spans: readonly HTMLElement[], language: string): SentenceWindow | null {
  const first = spans[0];
  const last = spans[spans.length - 1];
  if (!first || !last) return null;
  const found = sentenceAround(first, language);
  if (!found) return null;
  const from = found.spans.indexOf(wordPieces(first)[0] ?? first);
  const lastPieces = wordPieces(last);
  const to = found.spans.indexOf(lastPieces[lastPieces.length - 1] ?? last);
  if (from < 0 || to < from) return null;
  const words = found.spans.map((piece) => (piece.textContent ?? '').replace(/\s+/g, ' '));
  return windowOver(found.text, words, from, to, wholeSentence(language) ? words.length : Math.max(WINDOW_WORDS, to - from + 1 + 6));
}

/**
 * The window over a saved sentence around `text` found in it (a saved phrase opened away from its page), cut to about
 * WINDOW_WORDS words; null when the sentence does not hold the text. Found by the word key (src/text/word-key.ts):
 * Turkish İnek is inek, Işık is ışık, Arabic vowel marks and apostrophes set aside.
 */
export function windowInText(sentence: string, text: string, language: string): SentenceWindow | null {
  const found = findByKey(sentence, text, language);
  if (!found) return null;
  const side = Math.max(2, Math.floor((WINDOW_WORDS - text.split(/\s+/).length) / 2));
  const beforeWords = sentence.slice(0, found.start).split(/(?<=\s)/);
  const afterWords = sentence.slice(found.end).split(/(?=\s)/);
  const before = (beforeWords.length > side ? '…' : '') + beforeWords.slice(-side).join('');
  const after = afterWords.slice(0, side).join('') + (afterWords.length > side ? '…' : '');
  return { before, word: sentence.slice(found.start, found.end), after, sentence };
}

/** How many words Recall's hint shows on each side of the word. */
export const HINT_SIDE_WORDS = 4;

/**
 * Recall's hint (story R7): the few words around the word in a sentence met before, the word as printed there. The
 * word is found by any of `forms` (as printed now, as saved), whole, else at the start of a word ("casas" for
 * "casa"), compared by word key (src/text/word-key.ts: Turkish İnek is inek); null when none is found.
 */
export function hintOver(text: string, forms: readonly string[], language: string, side = HINT_SIDE_WORDS): { before: string; word: string; after: string } | null {
  const words = text.trim().split(/\s+/);
  const bare = (w: string) => wordKeyOf(w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, ''), language);
  const wanted = forms.map((f) => wordKeyOf(f, language)).filter(Boolean);
  let at = words.findIndex((w) => wanted.includes(bare(w)));
  if (at < 0) at = words.findIndex((w) => wanted.some((f) => bare(w).startsWith(f)));
  if (at < 0) return null;
  const from = Math.max(0, at - side);
  const to = Math.min(words.length, at + side + 1);
  const token = words[at]!;
  const lead = token.match(/^[^\p{L}\p{N}]*/u)![0];
  const tail = token.match(/[^\p{L}\p{N}]*$/u)![0];
  const core = token.slice(lead.length, token.length - tail.length);
  return {
    before: `${from > 0 ? '…' : ''}${words.slice(from, at).join(' ')}${at > from ? ' ' : ''}${lead}`,
    word: core,
    after: `${tail}${to > at + 1 ? ' ' : ''}${words.slice(at + 1, to).join(' ')}${to < words.length ? '…' : ''}`,
  };
}

/** The whole sentence around the span's word, as the text before it, the word and the text after it; null when not found. */
export function sentenceParts(span: HTMLElement, language: string): SentenceWindow | null {
  const found = sentenceAround(span, language);
  if (!found) return null;
  const pieces = wordPieces(span);
  const first = found.spans.indexOf(pieces[0] ?? span);
  const last = found.spans.indexOf(pieces[pieces.length - 1] ?? span);
  if (first < 0 || last < first) return null;
  const words = found.spans.map((piece) => (piece.textContent ?? '').replace(/\s+/g, ' '));
  const parts = windowOver(found.text, words, first, last, Number.MAX_SAFE_INTEGER);
  const wordClass = pieces.find((piece) => piece.dataset.class)?.dataset.class ?? (parts ? classFromWordBefore(parts.before, language, grammarWords(language)(parts.word.toLowerCase()), parts.word.toLowerCase()) : undefined);
  return parts && wordClass ? { ...parts, wordClass } : parts;
}
