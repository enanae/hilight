/**
 * Where the word-by-word mode stops (src/app/word-mode.ts): which words, and
 * the word on the next or previous line.
 */
import { KNOWN } from '../types';
import { linePosition } from './axis';
import { FAR } from './far-text';
import { isVocabularySpan } from './highlighter';
import { placeInChunk } from '../phrases/chunks';
import { shownAs } from './joined-words';

/**
 * Which words Next and Previous stop at (Ane, 18 Dec): every word, whatever its level, names and grammar words too
 * (M), but not at one shown as part of the word before it (joined-words.ts); or, by default, the Unknown and highlighted words, and once at a saved phrase.
 */
export type StopRule = 'every' | 'not-known';

/**
 * Whether the mode stops at a word span: with the rule 'every', at every word that is shown as one. Otherwise not at names, grammar words or
 * known words, and once at a saved phrase (a chunk) that is not known, at its first word, which opens the whole phrase
 * (Ane, 26 Dec 2026: "Stop once on the phrase"). Its other words are passed over, whatever their own levels, as are all
 * the words of a known phrase. The words in a grammar pattern's gap are outside the chunk, and are stops of their own.
 */
export function stopsAt(span: HTMLElement, rule: StopRule): boolean {
  if (rule === 'every') return shownAs(span) === span;
  const inPhrase = placeInChunk(span);
  if (inPhrase) return inPhrase.first && inPhrase.level !== String(KNOWN);
  return isVocabularySpan(span) && span.dataset.level !== String(KNOWN);
}

/** The part of the section's words that a step stays in: those from index `from` up to `to`; `at` is the word the step starts from. */
interface Range {
  at: number;
  from: number;
  to: number;
}

/** A word's place across the lines and along its own. A word broken over two lines is on the line where it begins. */
function placeOnLine(span: HTMLElement, vertical: boolean): { line: number; along: number; thickness: number } | null {
  const box = span.getClientRects()[0] ?? span.getBoundingClientRect();
  if (box.width + box.height === 0) return null;
  return { ...linePosition(box, vertical), thickness: vertical ? box.width : box.height };
}

/**
 * The word on the next (dir 1) or previous (dir -1) line that has one to stop at, nearest along the line to `column`:
 * the word the reader's moves from line to line began at, so that ↓ and then ↑ come back to it. In vertical text a
 * line is a column, and the next one is to the left.
 *
 * The words are read outward from the one the step starts from, and only as far as the line after the one found. A
 * word in a paragraph left out of the layout, far from the screen (far-text.ts), has no place on a line: it is taken
 * when no line nearer has a word to stop at.
 */
export function wordOnAdjacentLine(
  spans: readonly HTMLElement[],
  { at, from, to }: Range,
  dir: 1 | -1,
  vertical: boolean,
  rule: StopRule,
  column: HTMLElement,
): HTMLElement | null {
  const start = placeOnLine(spans[at]!, vertical);
  if (!start) return null;
  const aim = (placeOnLine(column, vertical) ?? start).along;
  let best: { span: HTMLElement; line: number; thickness: number; distance: number } | null = null;
  for (let i = at + dir; i >= from && i < to; i += dir) {
    const span = spans[i]!;
    if (!stopsAt(span, rule)) continue;
    const place = placeOnLine(span, vertical);
    if (!place) {
      if (span.closest(`[${FAR}]`)) return best?.span ?? span;
      continue;
    }
    if (!isBeyond(place, start, dir)) continue;
    if (best && isBeyond(place, best, dir)) break;
    const distance = Math.abs(place.along - aim);
    if (!best || isBeyond(best, place, dir) || distance < best.distance) best = { span, ...place, distance };
  }
  return best?.span ?? null;
}

/** Whether a word is on a later line than another, in direction dir. Raised or smaller letters on the same line are not. */
function isBeyond(place: { line: number; thickness: number }, other: { line: number; thickness: number }, dir: 1 | -1): boolean {
  return (place.line - other.line) * dir > Math.max(place.thickness, other.thickness) / 2;
}

/**
 * The first word to stop at in spans from index `start` on, in direction dir (stopsAt), or null; only among the spans
 * from index `low` up to `high`, when given (a part of the section), so that no copy of them is made.
 */
export function stopIn(spans: readonly HTMLElement[], start: number, dir: 1 | -1, rule: StopRule, low = 0, high = spans.length): HTMLElement | null {
  for (let i = start; i >= low && i < high; i += dir) {
    if (stopsAt(spans[i]!, rule)) return spans[i]!;
  }
  return null;
}
