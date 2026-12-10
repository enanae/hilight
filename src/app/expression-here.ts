/**
 * The fixed expression a word on the page is read inside (src/phrases/expressions.ts): "través" in "a través del
 * vidrio" is "a través de", "through". Words of one clause only: an expression never runs across a comma or a full stop.
 */
import { expressionAt, knownExpressions, ONLY_SPACES, type ExpressionAt } from '../phrases/expressions';
import { blockWordsAt } from './actions';


/** An expression on the page: the words it takes, first and last. */
export interface ExpressionOnPage extends ExpressionAt {
  firstSpan: HTMLElement;
  lastSpan: HTMLElement;
}

/** The expression the word `span` is read inside, as far as the language's expressions have arrived; null for none. */
export function expressionHere(span: HTMLElement | null, language: string): ExpressionOnPage | null {
  const expressions = knownExpressions(language);
  if (!span || !expressions || expressions.size === 0) return null;
  const block = blockWordsAt(span.firstChild);
  const index = block?.words.findIndex((word) => word.spans.includes(span)) ?? -1;
  if (!block || index < 0) return null;
  // The word's clause: the words around it with nothing but spaces between them.
  let start = index;
  while (start > 0 && ONLY_SPACES.test(block.text.slice(block.words[start - 1]!.end, block.words[start]!.start))) start--;
  let end = index;
  while (end < block.words.length - 1 && ONLY_SPACES.test(block.text.slice(block.words[end]!.end, block.words[end + 1]!.start))) end++;
  const words = block.words.slice(start, end + 1);
  const found = expressionAt(words.map((word) => word.printed), index - start, language, expressions);
  if (!found) return null;
  const firstSpan = words[found.first]!.spans[0];
  const lastSpan = words[found.last]!.spans.at(-1);
  return firstSpan && lastSpan ? { ...found, firstSpan, lastSpan } : null;
}
