/** The sentence around a word: its text as printed, and its words. */
import { blockMemo, blockRuns, runPlace } from '../text/block-model';
import { exampleQuality, isGoodExample, tidyExample } from '../text/examples';
import { isListLike, sentenceBounds } from '../text/tokenizer';

export interface Sentence {
  text: string;
  /** The word spans inside the sentence. */
  spans: HTMLElement[];
  /** It is an entry of a list, such as the book's glossary or index (see isListLike), not running text. */
  inList?: true;
}

/**
 * The sentence that holds the span's word, found in the word's own block of text. Null when the text is not found.
 * Found once for each word until its block changes (src/text/block-model.ts): the word panel asks for the same word's
 * sentence several times as it renders (its heading, its sentence, its examples).
 */
export function sentenceAround(span: HTMLElement, language: string): Sentence | null {
  const node = span.firstChild;
  if (!(node instanceof Text)) return null;
  const found = blockMemo(node, `sentences:${language}`, () => new Map<HTMLElement, Sentence | null>());
  if (!found.has(span)) found.set(span, searchSentence(node, language));
  const sentence = found.get(span) ?? null;
  return sentence && { ...sentence, spans: [...sentence.spans] };
}

function searchSentence(node: Text, language: string): Sentence | null {
  const place = runPlace(node);
  if (!place) return null;
  const { run } = place;
  const at = run.offsets[place.index]!;
  let start = 0;
  let end = run.text.length;
  const bounds = blockMemo(node, `bounds:${language}:${blockRuns(node).indexOf(run)}`, () => sentenceBounds(run.text, language));
  for (const bound of bounds) {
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

/** Not sentences: the book's own contents, a table. */
const NOT_SENTENCES = 'nav, table, [role="doc-toc"]';
/** The book's own contents as an EPUB marks them: apart from the rest, as a browser may not parse the namespace. */
const EPUB_CONTENTS = '[epub|type~="toc"]';
const HEADINGS = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
/** Not running text: a heading, or what holds no sentences. */
const NOT_RUNNING_TEXT = `${HEADINGS}, ${NOT_SENTENCES}`;

/** The word itself, or for one in a heading its first place in the text of the chapter shown; null when it has none. */
export function inRunningText(span: HTMLElement): HTMLElement | null {
  if (!inHeading(span)) return span;
  const root = span.getRootNode() as ParentNode;
  return [...root.querySelectorAll<HTMLElement>('[data-word]')].find((other) => other.dataset.word === span.dataset.word && !inHeading(other)) ?? null;
}

/** Whether a word is part of a chapter's (or any) heading rather than its text. */
function inHeading(span: HTMLElement): boolean {
  return span.closest(HEADINGS) !== null;
}

/**
 * The sentence around the span's word as an example for a practice card (src/text/examples.ts), tidied;
 * null when it is not running text (a heading, a table, a glossary) or not a whole sentence.
 */
export function exampleAround(span: HTMLElement, language: string): string | null {
  if (isInside(span, NOT_RUNNING_TEXT)) return null;
  const sentence = sentenceAround(span, language);
  // Not an entry of the book's glossary or index (R22): a word's example is a sentence of the story.
  if (!sentence || sentence.inList) return null;
  return isGoodExample(sentence.text, language) ? tidyExample(sentence.text) : null;
}

/**
 * The whole sentence the reader met the word in, tidied, when it makes no good example (exampleAround): one of only two
 * words ("Estoy cantando.") or a title that is a sentence ("¿Qué estás haciendo?"). Null when there is none.
 */
export function lesserExampleAround(span: HTMLElement, language: string): string | null {
  if (isInside(span, NOT_SENTENCES)) return null;
  const sentence = sentenceAround(span, language);
  if (!sentence || sentence.inList) return null;
  return exampleQuality(sentence.text, language) === null ? null : tidyExample(sentence.text);
}

/** The line the reader met the word in, tidied, whole sentence or not: a heading or a short line ("المستوى 1"). Null in a list or a table. */
export function lineAround(span: HTMLElement, language: string): string | null {
  if (isInside(span, NOT_SENTENCES)) return null;
  const sentence = sentenceAround(span, language);
  return sentence && !sentence.inList ? tidyExample(sentence.text) : null;
}

/** Whether the span is inside what the selector names, or inside the book's own contents. */
function isInside(span: HTMLElement, selector: string): boolean {
  if (span.closest(selector) !== null) return true;
  try {
    return span.closest(EPUB_CONTENTS) !== null;
  } catch {
    return false;
  }
}
