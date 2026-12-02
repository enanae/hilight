/** The sentence around a word: its text as printed, and its words. */
import { blockOf, textRuns } from '../text/blocks';
import { isGoodExample, tidyExample } from '../text/examples';
import { sentenceBounds } from '../text/tokenizer';

export interface Sentence {
  text: string;
  /** The word spans inside the sentence. */
  spans: HTMLElement[];
}

/** The sentence that holds the span's word, found in the word's own block of text. Null when the text is not found. */
export function sentenceAround(span: HTMLElement, language: string): Sentence | null {
  const node = span.firstChild;
  if (!(node instanceof Text)) return null;
  const run = textRuns(blockOf(span)).find((r) => r.nodes.includes(node));
  if (!run) return null;
  const at = run.offsets[run.nodes.indexOf(node)]!;
  let start = 0;
  let end = run.text.length;
  for (const bound of sentenceBounds(run.text, language)) {
    if (bound.start <= at && at < bound.end) {
      ({ start, end } = bound);
      break;
    }
  }
  const text = run.text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const spans: HTMLElement[] = [];
  run.nodes.forEach((textNode, i) => {
    const offset = run.offsets[i]!;
    const parent = textNode.parentElement;
    if (offset >= start && offset < end && parent?.classList.contains('hl-word')) spans.push(parent);
  });
  return { text, spans };
}

/** Not running text: a heading, the book's own contents, a table. */
const NOT_RUNNING_TEXT = 'h1, h2, h3, h4, h5, h6, nav, table, [epub|type~="toc"], [role="doc-toc"]';

/**
 * The sentence around the span's word as an example for a practice card (src/text/examples.ts), tidied;
 * null when it is not running text or not a whole sentence.
 */
export function exampleAround(span: HTMLElement, language: string): string | null {
  if (closestOutside(span, NOT_RUNNING_TEXT)) return null;
  const sentence = sentenceAround(span, language)?.text;
  return sentence && isGoodExample(sentence, language) ? tidyExample(sentence) : null;
}

/** span.closest(selector), with a selector the browser may not parse (a namespaced attribute) left out. */
function closestOutside(span: HTMLElement, selector: string): boolean {
  try {
    return span.closest(selector) !== null;
  } catch {
    return span.closest(selector.split(', [')[0]!) !== null;
  }
}
