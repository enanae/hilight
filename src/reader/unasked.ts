/**
 * Which words the app may give a level to on its own, without the reader asking for that word: "Mark the rest"
 * (Mark them Known at a chapter's end, and the count it shows) and "Words I read past become Known" (R20 finding L12,
 * root 6: what counts as a word for these is decided here once, so that the count shown is the count marked).
 *
 * Left out, besides names, grammar words and skipped text (isVocabularySpan):
 * - a word that looks like a name in this chapter: printed with a capital letter wherever it appears, at least once
 *   inside a sentence (a capital at a sentence's start says nothing), in a language whose capitals can show a name,
 *   and not an ordinary word of the language (Luis, Buby, the I of Buby I);
 * - a piece of a word glued to a picture: a book that prints a chapter's first letter as a picture leaves the rest of
 *   the word ("ntre" of "Entre") as text of its own;
 * - a word inside a saved phrase where the phrase is drawn: the page shows the phrase's mark there, not the word's, so
 *   the reader cannot see that the word itself has no level (Ane, 8 Dec: "3 words in this chapter are still unknown"
 *   while every word on the page wore a mark). The same word met outside the phrase still counts.
 */
import { capitalsShowNames, startsWithCapital } from '../text/name-guess';
import { scratchRange } from '../text/scratch-range';
import { CHUNK_CLASS } from '../phrases/chunks';
import { isVocabularySpan } from './highlighter';
import { runSliced, type SliceOptions } from './slices';
import { KNOWN, UNKNOWN, type Level } from '../types';

export interface UnaskedContext {
  language: string;
  /** Whether the word (a span's data-word) is printed in lower case somewhere in the chapter. */
  seenInLowerCase(word: string): boolean;
  /** Whether the word is printed with a capital inside a sentence somewhere in the chapter (see insideSentence). */
  capitalInsideSentence(word: string): boolean;
  /** Whether a printed word is an ordinary word of the language (common, in the table of forms, or with a definition). */
  ordinary(language: string, printed: string): boolean;
}

/** The context for a chapter whose spans are spansByWord, each answer worked out once (case looked up by word). */
export function unaskedContextFor(language: string, ordinary: UnaskedContext['ordinary'], spansByWord: ReadonlyMap<string, HTMLElement[]>): UnaskedContext {
  const lower = new Map<string, boolean>();
  const inside = new Map<string, boolean>();
  return {
    language,
    ordinary,
    capitalInsideSentence(word) {
      let seen = inside.get(word);
      if (seen === undefined) {
        seen = (spansByWord.get(word) ?? []).some((span) => /^\p{Lu}/u.test(span.textContent ?? '') && insideSentence(span));
        inside.set(word, seen);
      }
      return seen;
    },
    seenInLowerCase(word) {
      let seen = lower.get(word);
      if (seen === undefined) {
        seen = (spansByWord.get(word) ?? []).some((span) => !/^\p{Lu}/u.test(span.textContent ?? ''));
        lower.set(word, seen);
      }
      return seen;
    },
  };
}

/** Whether the app may mark the word of this span on its own. */
export function markableUnasked(span: HTMLElement, context: UnaskedContext): boolean {
  const word = span.dataset.word;
  if (!word || !isVocabularySpan(span)) return false;
  if (gluedToPicture(span) || insidePhrase(span)) return false;
  return !looksLikeName(span, word, context);
}

function looksLikeName(span: HTMLElement, word: string, { language, seenInLowerCase, capitalInsideSentence, ordinary }: UnaskedContext): boolean {
  const printed = span.textContent ?? '';
  if (!capitalsShowNames(language) || !startsWithCapital(printed)) return false;
  return !seenInLowerCase(word) && capitalInsideSentence(word) && !ordinary(language, printed);
}

/** Whether the span is one of the words of a saved phrase drawn on the page (src/phrases/chunks.ts). */
export function insidePhrase(span: HTMLElement): boolean {
  return span.closest(`.${CHUNK_CLASS}`) !== null;
}

const BLOCKS = 'p, li, dd, dt, td, th, blockquote, h1, h2, h3, h4, h5, h6, figcaption, pre';

/**
 * Whether the word of this span stands inside a sentence: some text of its paragraph comes before it, and that text
 * does not end a sentence (a full stop, question or exclamation mark, opening quotes and dashes passed over).
 */
export function insideSentence(span: HTMLElement): boolean {
  const block = span.closest(BLOCKS) ?? span.parentElement;
  if (!block) return false;
  const range = scratchRange(span.ownerDocument);
  range.setStart(block, 0);
  range.setEndBefore(span);
  const before = range.toString().replace(/[\s"'“”‘’«»„‹›¿¡(\[—–-]+$/u, '');
  return before !== '' && !/[.!?…]$/u.test(before);
}

const PICTURES = new Set(['IMG', 'SVG', 'PICTURE', 'IMAGE']);

/**
 * Whether nothing but a picture stands right before the word, with no space between: the word's first letter is
 * that picture. Looks back through empty text and up out of the inline elements the word is the first thing in.
 */
export function gluedToPicture(span: HTMLElement): boolean {
  let node: Node | null = span;
  while (node) {
    let before: Node | null = node.previousSibling;
    while (before && before.nodeType === 3 && before.textContent === '') before = before.previousSibling;
    if (before) {
      if (before.nodeType === 3) return false;
      return before instanceof Element && endsWithPicture(before);
    }
    const parent: Node | null = node.parentNode;
    if (!(parent instanceof Element) || !isInline(parent)) return false;
    node = parent;
  }
  return false;
}

function endsWithPicture(element: Element): boolean {
  let last: Element | null = element;
  while (last) {
    if (PICTURES.has(last.tagName.toUpperCase())) return true;
    if (last.textContent?.trim()) return false;
    last = last.lastElementChild;
  }
  return false;
}

const INLINE = new Set(['SPAN', 'A', 'B', 'I', 'EM', 'STRONG', 'SMALL', 'BIG', 'SUP', 'SUB', 'FONT', 'U', 'S', 'MARK', 'CITE', 'Q', 'ABBR']);

function isInline(element: Element): boolean {
  return INLINE.has(element.tagName.toUpperCase());
}

/** Words read per step while Mark known collects the unknown words of a long part. */
const COLLECT_STEP = 2000;

/** The words of a part still at unknown and those at the reader's own levels, by the word a level belongs to. */
export interface PartWords {
  unknown: Set<string>;
  kept: Set<string>;
  /** The unknown words as printed (niños, not niño). */
  spelled: Set<string>;
}

/**
 * The different words among `spans` that the app may mark unasked, still at unknown, and those at the reader's own
 * levels; read a slice at a time when there are many. Null when the slices were stopped.
 */
export async function wordsByLevel(spans: readonly HTMLElement[], context: UnaskedContext, levels: { levelWord(word: string): string; level(word: string): Level }, slices: SliceOptions): Promise<PartWords | null> {
  const unknown = new Set<string>();
  const kept = new Set<string>();
  const spelled = new Set<string>();
  const collect = (i: number) => {
    for (const span of spans.slice(i * COLLECT_STEP, (i + 1) * COLLECT_STEP)) {
      const word = span.dataset.word;
      if (!word || !markableUnasked(span, context)) continue;
      // Only words never given a level: one at any of the reader's levels stays, even one shown as unknown.
      // Counted by the word a level belongs to (niños and niño are one), so that the count asked is the count marked.
      const key = levels.levelWord(word);
      const level = levels.level(word) || UNKNOWN;
      if (level === UNKNOWN) {
        unknown.add(key);
        spelled.add(word);
      } else if (level !== KNOWN) kept.add(key);
    }
  };
  const steps = Math.ceil(spans.length / COLLECT_STEP);
  if (steps <= 1) collect(0);
  // One slice a frame: this count follows each mark the reader makes, and frames held back for it broke up the
  // mark's own motion in a long chapter (thread "Smooth the word-marking animation", 10 Dec).
  else if (!(await runSliced(steps, collect, slices).done)) return null;
  return { unknown, kept, spelled };
}
