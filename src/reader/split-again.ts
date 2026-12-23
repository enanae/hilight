/**
 * Which blocks of a shown section are split into words again: those that hold a correction made or undone ("Ginny
 * Ahora" given back as Ginny and ahora), and those a language pack split otherwise than the page first guessed.
 */
import type { TextRun } from '../text/blocks';

/** Text compared without case, accents or spaces: a correction's text against a block's. */
function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/\s+/gu, '');
}

/** A text longer than this (folded) that is a whole block is one a pack sent, not a correction's words, which other blocks may hold too. */
const LONGEST_CORRECTION = 60;

/**
 * The runs that hold one of `texts`, in their order. A pack sends whole blocks, up to a chapter's thousands: the long
 * ones are found by a lookup, and only the other texts are looked for inside every block.
 */
export function runsHolding(runs: readonly TextRun[], texts: readonly string[]): TextRun[] {
  const blocks = runs.map((run) => folded(run.text));
  const all = new Set(blocks);
  const wanted = new Set(texts.map(folded).filter(Boolean));
  const inside = [...wanted].filter((text) => text.length <= LONGEST_CORRECTION || !all.has(text));
  return runs.filter((_, i) => wanted.has(blocks[i]!) || inside.some((text) => blocks[i]!.includes(text)));
}
