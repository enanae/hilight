/**
 * Stepping word by word through a section still being marked (reader.ts, wordBeside). The section's words are wrapped
 * in spans a few blocks at a time after it opens; a step of the word-by-word mode finished all of it at once, and a
 * chapter of 30,000 words then held the page for seconds at the first press (Ane, 21 Dec 2026: Next word must never
 * lag). Instead the next word is walked to along the page, and only the blocks between it and the word in focus that
 * are not marked yet are marked first.
 */
import type { TextRun } from '../text/blocks';
import { runSliced, type SlicedJob, type SliceOptions } from './slices';
import { stopsAt, type StopRule } from './word-stops';

/** What a section's marking job has left to mark (reader.ts, markWords). */
export interface Marking {
  /** The runs to mark, in the order they are marked: those after the screen, then those before it, each in reading order. */
  rest: TextRun[];
  /** How many of `rest` come after the screen. */
  afterScreen: number;
  /** How many of `rest` the job has reached. */
  next: number;
  /** Runs marked before the job reached them (a step needed them). */
  early: Set<TextRun>;
  /** The section is marked anew (another analyser, the reader's corrections): its old spans are still on the page. */
  again: boolean;
  /** The section is one part (no contents entry divides it). */
  onePart: boolean;
  /** Mark one run of `rest` now, ahead of the job. */
  markNow(run: TextRun): void;
}

/**
 * Mark `rest` with `mark`, run by run, in slices (runSliced), skipping a run a step marked ahead of the job. Returns
 * the job and what it has left, for stepWhileMarking.
 */
export function markInSlices(
  rest: TextRun[],
  section: { afterScreen: number; again: boolean; onePart: boolean },
  mark: (run: TextRun) => void,
  options: SliceOptions,
): { job: SlicedJob; left: Marking } {
  const left: Marking = {
    rest,
    ...section,
    next: 0,
    early: new Set(),
    markNow: (run) => {
      left.early.add(run);
      mark(run);
    },
  };
  const job = runSliced(
    rest.length,
    (i) => {
      left.next = i + 1;
      const run = rest[i]!;
      if (!left.early.delete(run)) mark(run);
    },
    options,
  );
  return { job, left };
}

/**
 * The word a step of the word-by-word mode reaches while the section is still being marked, found without finishing
 * the marking: walked to along the page from `from`, and any block between them not marked yet is marked first.
 * Undefined when this way cannot tell (the section is marked anew, it has several parts, or the stop is far off): the
 * caller then finishes the marking and looks in the list of words. A word in a block still left out of the layout
 * (`held`) is put back first, with the blocks before it, as they would be (`putBack`, until it says none are left).
 */
export function stepWhileMarking(
  left: Marking,
  content: Element,
  from: HTMLElement,
  dir: 1 | -1,
  rule: StopRule,
  held: (node: Node) => boolean,
  putBack: () => boolean,
): HTMLElement | null | undefined {
  if (left.again || !left.onePart || !content.contains(from)) return undefined;
  for (let marked = 0; marked <= MAX_MARKED_AHEAD; marked++) {
    const found = walkToStop(content, from, dir, rule);
    if (found === undefined) return undefined;
    const unmarked = nearestUnmarked(left, from, found, dir);
    if (!unmarked) {
      while (found && held(found) && putBack());
      return found;
    }
    left.markNow(unmarked);
  }
  return undefined;
}

/** The longest walk along the page to the next stop; past it the caller looks in the list of words instead. */
const MAX_WALK = 2000;
/** The most blocks marked ahead of the job for one step (a long stretch of known words): past it the marking is finished instead. */
export const MAX_MARKED_AHEAD = 50;

/**
 * The first word span after (dir 1) or before (dir -1) `from` that the mode stops at, along the page: null at the
 * section's end, undefined when none is found within MAX_WALK words.
 */
export function walkToStop(content: Element, from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null | undefined {
  const walker = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) =>
      (node as Element).classList.contains('hl-word') && !(node as Element).hasAttribute('data-cont') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
  });
  walker.currentNode = from;
  for (let walked = 0; walked < MAX_WALK; walked++) {
    const span = (dir === 1 ? walker.nextNode() : walker.previousNode()) as HTMLElement | null;
    if (!span) return null;
    if (stopsAt(span, rule)) return span;
  }
  return undefined;
}

/** Whether node `a` comes after node `b` in the page. */
const comesAfter = (a: Node, b: Node): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;

/**
 * The run not marked yet nearest to `from` in direction dir, that comes before `to` (anywhere up to the section's end
 * when `to` is null); null when there is none. What is left is two stretches in reading order, after the screen and
 * before it, so each is searched by halving: a long chapter's thousands of blocks are not each compared.
 */
export function nearestUnmarked(left: Marking, from: Node, to: Node | null, dir: 1 | -1): TextRun | null {
  const stretches: [number, number][] = [
    [left.next, left.afterScreen],
    [Math.max(left.next, left.afterScreen), left.rest.length],
  ];
  let nearest: TextRun | null = null;
  for (const [start, end] of stretches) {
    if (start >= end) continue;
    // The first run of the stretch after `from`.
    let first = start;
    let last = end;
    while (first < last) {
      const middle = (first + last) >> 1;
      if (comesAfter(left.rest[middle]!.nodes[0]!, from)) last = middle;
      else first = middle + 1;
    }
    // Going on: that run, or the first after it not marked ahead. Going back: the last run before it.
    let at = dir === 1 ? first : first - 1;
    while (at >= start && at < end && left.early.has(left.rest[at]!)) at += dir;
    if (at < start || at >= end) continue;
    const run = left.rest[at]!;
    const node = run.nodes[0]!;
    if (to && (dir === 1 ? !comesAfter(to, node) : !comesAfter(node, to))) continue;
    if (!nearest || (dir === 1 ? comesAfter(nearest.nodes[0]!, node) : comesAfter(node, nearest.nodes[0]!))) nearest = run;
  }
  return nearest;
}
