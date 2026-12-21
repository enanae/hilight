/**
 * Where the word-by-word mode stops (src/app/word-mode.ts): which words, and
 * the word on the next or previous line.
 */
import { KNOWN } from '../types';
import { linePosition } from './axis';
import { isVocabularySpan } from './highlighter';
import { CHUNK_CLASS } from '../phrases/chunks';

/** Word centres closer than this across the lines are on the same line. */
const LINE_TOLERANCE_PX = 5;

/**
 * Which words Next and Previous stop at (Ane, 18 Dec): every word, whatever its level, names and grammar words too
 * (M); or, by default, the Unknown and highlighted words. Word by word inside saved phrases either way.
 */
export type StopRule = 'every' | 'not-known';

/**
 * Whether the mode stops at a word span: with the rule 'every', at every word. Otherwise not at names, grammar words or
 * known words, except that every word of a saved phrase (a chunk) that is not known is a stop, even when the word itself
 * is known, a name or a grammar word ("sin embargo"): the phrase is highlighted, and the steps go through it word by word.
 */
export function stopsAt(span: HTMLElement, rule: StopRule): boolean {
  if (rule === 'every') return true;
  const chunk = span.closest<HTMLElement>(`.${CHUNK_CLASS}`);
  if (chunk !== null && chunk.dataset.level !== String(KNOWN)) return true;
  return isVocabularySpan(span) && span.dataset.level !== String(KNOWN);
}

/**
 * The word on the next (dir 1) or previous (dir -1) line that is nearest
 * along the line to `from`, among the spans `eligible` accepts. In vertical
 * text a line is a column, and the next one is to the left.
 */
export function wordOnAdjacentLine(
  spans: HTMLElement[],
  from: HTMLElement,
  dir: 1 | -1,
  vertical: boolean,
  eligible: (span: HTMLElement) => boolean,
): HTMLElement | null {
  const start = linePosition(from.getBoundingClientRect(), vertical);
  let best: { span: HTMLElement; line: number; distance: number } | null = null;
  for (const span of spans) {
    if (span === from || !eligible(span)) continue;
    const { line, along } = linePosition(span.getBoundingClientRect(), vertical);
    if ((line - start.line) * dir <= LINE_TOLERANCE_PX) continue;
    const distance = Math.abs(along - start.along);
    if (
      !best ||
      (best.line - line) * dir > LINE_TOLERANCE_PX ||
      (Math.abs(best.line - line) <= LINE_TOLERANCE_PX && distance < best.distance)
    ) {
      best = { span, line, distance };
    }
  }
  return best?.span ?? null;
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
