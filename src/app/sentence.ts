/** The sentence around a word: its text as printed, and its words. */
import { blockOf, textRuns } from '../text/blocks';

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
  let segmenter: Intl.Segmenter;
  try {
    segmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  } catch {
    segmenter = new Intl.Segmenter('und', { granularity: 'sentence' });
  }
  let start = 0;
  let end = run.text.length;
  for (const part of segmenter.segment(run.text)) {
    if (part.index <= at && at < part.index + part.segment.length) {
      start = part.index;
      end = part.index + part.segment.length;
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
