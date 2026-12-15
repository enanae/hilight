/** The sentence around a word: its text as printed, and its words. */
import { blockOf, textRuns } from '../text/blocks';
import { isGoodExample, tidyExample } from '../text/examples';
import { isListLike, sentenceBounds } from '../text/tokenizer';

export interface Sentence {
  text: string;
  /** The word spans inside the sentence. */
  spans: HTMLElement[];
  /** It is an entry of a list, such as the book's glossary or index (see isListLike), not running text. */
  inList?: true;
}

/**
 * Sentences found in this task, by span. The word panel asks for the same word's sentence several times as it
 * renders (its heading, its sentence, its examples), and each search reads and splits the whole paragraph. Kept
 * until the task ends, and only while the span's text is the same text node.
 */
let found = new WeakMap<HTMLElement, { language: string; node: ChildNode | null; sentence: Sentence | null }>();
let forgetting = false;

/** The sentence that holds the span's word, found in the word's own block of text. Null when the text is not found. */
export function sentenceAround(span: HTMLElement, language: string): Sentence | null {
  const kept = found.get(span);
  if (kept && kept.language === language && kept.node === span.firstChild && (kept.sentence?.spans.every((s) => s.isConnected) ?? true)) {
    return kept.sentence && { ...kept.sentence, spans: [...kept.sentence.spans] };
  }
  const sentence = searchSentence(span, language);
  found.set(span, { language, node: span.firstChild, sentence: sentence && { ...sentence, spans: [...sentence.spans] } });
  if (!forgetting) {
    forgetting = true;
    setTimeout(() => {
      forgetting = false;
      found = new WeakMap();
    }, 0);
  }
  return sentence;
}

function searchSentence(span: HTMLElement, language: string): Sentence | null {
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
  return { text, spans, ...(isListLike(run.text) && { inList: true as const }) };
}

/** Not running text: a heading, the book's own contents, a table. */
const NOT_RUNNING_TEXT = 'h1, h2, h3, h4, h5, h6, nav, table, [epub|type~="toc"], [role="doc-toc"]';

/**
 * The sentence around the span's word as an example for a practice card (src/text/examples.ts), tidied;
 * null when it is not running text (a heading, a table, a glossary) or not a whole sentence.
 */
export function exampleAround(span: HTMLElement, language: string): string | null {
  if (closestOutside(span, NOT_RUNNING_TEXT)) return null;
  const sentence = sentenceAround(span, language);
  // Not an entry of the book's glossary or index (R22): a word's example is a sentence of the story.
  if (!sentence || sentence.inList) return null;
  return isGoodExample(sentence.text, language) ? tidyExample(sentence.text) : null;
}

/** span.closest(selector), with a selector the browser may not parse (a namespaced attribute) left out. */
function closestOutside(span: HTMLElement, selector: string): boolean {
  try {
    return span.closest(selector) !== null;
  } catch {
    return span.closest(selector.split(', [')[0]!) !== null;
  }
}
