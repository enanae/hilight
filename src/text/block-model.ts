/**
 * The text of a block (a paragraph, a heading, a list item) read once and kept until its words change.
 *
 * The word panel asks the same questions about the word in focus many times for each word it shows: where its text
 * node is in the block's text, what the block's words are, which sentence and which expression the word stands in.
 * Each answer was found by walking the whole block again (textRuns), so a press of Next word read a long paragraph a
 * dozen times over (Ane, 21 Dec 2026: "the actions users repeat most often are the most key to bring down to zero
 * perceptible lag"). Here each block is read once, and whatever is worked out from it is kept with it (blockMemo).
 *
 * What is kept is let go when the block changes: a MutationObserver watches every block read here, for its nodes and
 * text and the word data the answers are worked out from. Its records are also taken at each question, before
 * anything kept is handed back, so that an answer is never older than the page, even within the task that changed it.
 * A block that leaves the page is let go with it (the cache is a WeakMap on the block).
 */
import { blockOf, textRuns, type TextRun } from './blocks';

/** Where a text node is in its block's text: its run, and its place among the run's nodes. */
export interface RunPlace {
  run: TextRun;
  index: number;
}

interface Kept {
  runs: TextRun[];
  /** Each text node's place, found once. */
  places: Map<Text, RunPlace>;
  /** What callers worked out from the block's text (blockMemo), by their key. */
  memos: Map<string, unknown>;
}

/**
 * The data a block's answers are worked out from: the words a block is cut into and how (src/reader/highlighter.ts),
 * and what the analyser said of each. Not a word's level or its classes, which change as the reader marks words and
 * as the word in focus moves, and which nothing kept here reads.
 */
const WORD_DATA = ['data-word', 'data-cont', 'data-class', 'data-name', 'data-grammar', 'data-lookup', 'data-gloss', 'data-reading', 'data-joined', 'data-parts'];

const kept = new WeakMap<Element, Kept>();
let observer: MutationObserver | null = null;

/** Let go of what was kept for the blocks a change touched: the block the change is in, and the blocks around it. */
function forget(records: MutationRecord[]): void {
  for (const record of records) {
    for (let node: Node | null = record.target; node; node = node.parentNode) {
      if (node instanceof Element) kept.delete(node);
    }
  }
}

function watcher(): MutationObserver | null {
  if (observer || typeof MutationObserver !== 'function') return observer;
  observer = new MutationObserver(forget);
  return observer;
}

/** Changes not yet heard of are taken now: what is kept is never older than the page. */
function catchUp(): void {
  const records = observer?.takeRecords();
  if (records && records.length > 0) forget(records);
}

function keptFor(block: Element): Kept {
  catchUp();
  const found = kept.get(block);
  if (found) return found;
  const runs = textRuns(block);
  const places = new Map<Text, RunPlace>();
  for (const run of runs) run.nodes.forEach((node, index) => places.set(node, { run, index }));
  const fresh: Kept = { runs, places, memos: new Map() };
  kept.set(block, fresh);
  watcher()?.observe(block, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: WORD_DATA });
  return fresh;
}

/** The block a node's text belongs to (blockOf), or null for a node outside any element. */
function blockAround(node: Node): Element | null {
  const element = node instanceof Element ? node : node.parentElement;
  return element ? blockOf(element) : null;
}

/** The runs of the block a node is in (textRuns of its block), read once. */
export function blockRuns(node: Node): readonly TextRun[] {
  const block = blockAround(node);
  return block ? keptFor(block).runs : [];
}

/** Where a text node is in its block's text; null when it is not part of the text (a reading aid, code). */
export function runPlace(node: Text): RunPlace | null {
  const block = blockAround(node);
  return block ? (keptFor(block).places.get(node) ?? null) : null;
}

/**
 * Work something out from the text of the block `node` is in, once: kept under `key` until the block changes. `key`
 * must name everything else the answer depends on (a language, a run). Worked out afresh, unkept, outside a block.
 */
export function blockMemo<T>(node: Node, key: string, compute: () => T): T {
  const block = blockAround(node);
  if (!block) return compute();
  const { memos } = keptFor(block);
  if (memos.has(key)) return memos.get(key) as T;
  const value = compute();
  // Kept only if the work changed nothing in the block (a compute that marks words would leave its answer stale).
  catchUp();
  if (kept.get(block)?.memos === memos) memos.set(key, value);
  return value;
}
