/**
 * Where the word-by-word mode stops (src/app/word-mode.ts): which words, and
 * the word on the next or previous line.
 */
import { KNOWN, UNKNOWN } from '../types';
import { linePosition } from './axis';
import { isVocabularySpan } from './highlighter';
import { CHUNK_CLASS } from '../phrases/chunks';

/** Word centres closer than this across the lines are on the same line. */
const LINE_TOLERANCE_PX = 5;

/**
 * Which words Next and Previous stop at: every word, the words not known (the default), or only the highlighted words,
 * those at one of the reader's levels between Unknown and Known (Ane, 17 Dec: "only highlighted words when you press
 * next and previous").
 */
export type StopRule = 'every' | 'not-known' | 'highlighted';

/**
 * Whether the mode stops at a word span: names and grammar words never, known words only with the rule 'every',
 * unknown words not with 'highlighted'. Every word of a saved phrase (a chunk) the rule takes is a stop too, even when
 * the word itself is known, a name or a grammar word ("sin embargo"); the stop opens the phrase.
 */
export function stopsAt(span: HTMLElement, rule: StopRule): boolean {
  const chunk = span.closest<HTMLElement>(`.${CHUNK_CLASS}`);
  if (chunk !== null && chunk.dataset.level !== String(KNOWN)) return true;
  return isVocabularySpan(span) && takes(rule, span.dataset.level);
}

/** Whether a rule takes a word at this level (data-level). */
function takes(rule: StopRule, level: string | undefined): boolean {
  if (rule === 'every') return true;
  if (level === String(KNOWN)) return false;
  return rule === 'not-known' || (level !== undefined && level !== String(UNKNOWN));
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

/** The first word to stop at in spans from index `start` on, in direction dir (stopsAt), or null. */
export function stopIn(spans: readonly HTMLElement[], start: number, dir: 1 | -1, rule: StopRule): HTMLElement | null {
  for (let i = start; i >= 0 && i < spans.length; i += dir) {
    if (stopsAt(spans[i]!, rule)) return spans[i]!;
  }
  return null;
}
