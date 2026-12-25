/** The words of a block of the page's text, each with its pieces and the text around it. */
import type { TextRun } from '../text/blocks';
import { blockMemo, blockRuns, runPlace } from '../text/block-model';
import type { WordContext } from './state';

/** How much of the block's text around a word WordContext keeps. */
const CONTEXT_CHARS = 40;

/** A word of a block (see blockWords): its text, where it starts and ends in the block's text, and its spans. */
export interface BlockWord {
  printed: string;
  start: number;
  end: number;
  nodes: Text[];
  spans: HTMLElement[];
}

/** The words of a block's run of text, each with its pieces, in order, with the run's text (see blockWordsAt). */
export interface BlockWords {
  text: string;
  words: BlockWord[];
  /** The place in `words` of the word a span is a piece of; -1 for a span not among them. */
  indexOf(span: HTMLElement): number;
}

/**
 * The words of the block a text node is in (see textRuns), each with its pieces, in order, with the block's text;
 * null when the node is not in a block's text. Worked out once for each block, until its words change
 * (src/text/block-model.ts): the word panel asks for them many times for each word it shows.
 */
export function blockWordsAt(firstNode: Node | null | undefined): BlockWords | null {
  if (!(firstNode instanceof Text) || !firstNode.parentElement) return null;
  // Only the word's own block is walked, so a long section costs no more than a short one.
  const place = runPlace(firstNode);
  if (!place) return null;
  const { run } = place;
  return blockMemo(firstNode, `words:${blockRuns(firstNode).indexOf(run)}`, () => wordsOfRun(run));
}

function wordsOfRun(run: TextRun): BlockWords {
  const words: BlockWord[] = [];
  const index = new Map<HTMLElement, number>();
  let lastSpan: HTMLElement | null = null;
  run.nodes.forEach((node, i) => {
    const span = node.parentElement;
    if (!span?.classList.contains('hl-word')) return;
    const start = run.offsets[i]!;
    const last = words.at(-1);
    const continues = span.dataset.cont !== undefined && lastSpan?.dataset.word === span.dataset.word;
    lastSpan = span;
    if (last && continues) {
      last.printed += node.data;
      last.end = start + node.data.length;
      last.nodes.push(node);
      last.spans.push(span);
    } else {
      words.push({ printed: node.data, start, end: start + node.data.length, nodes: [node], spans: [span] });
    }
    if (!index.has(span)) index.set(span, words.length - 1);
  });
  return { text: run.text, words, indexOf: (span) => index.get(span) ?? -1 };
}

/**
 * The word's place in its block of text (see textRuns): the text around it
 * and the words before and after it. Null when its text is not found there.
 */
export function wordContext(pieces: HTMLElement[]): WordContext | null {
  const firstNode = pieces[0]?.firstChild;
  const block = blockWordsAt(firstNode);
  if (!block) return null;
  const { text, words } = block;
  const index = block.indexOf(pieces[0]!);
  const word = words[index];
  if (!word) return null;
  const context: WordContext = {
    printed: word.printed,
    before: text.slice(Math.max(0, word.start - CONTEXT_CHARS), word.start),
    after: text.slice(word.end, word.end + CONTEXT_CHARS),
  };
  const previous = words[index - 1];
  const next = words[index + 1];
  if (previous) context.previous = { printed: previous.printed, between: text.slice(previous.end, word.start) };
  if (next) context.next = { printed: next.printed, between: text.slice(word.end, next.start) };
  const afterNext = words[index + 2];
  if (next && afterNext) context.afterNext = { printed: afterNext.printed, between: text.slice(next.end, afterNext.start) };
  return context;
}
