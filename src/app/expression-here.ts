/**
 * The fixed expression a word on the page is read inside (src/phrases/expressions.ts): "través" in "a través del
 * vidrio" is "a través de", "through". Words of one clause only: an expression never runs across a comma or a full stop.
 * Else the grammar pattern the word is one of the own words of (src/phrases/grammar-patterns.ts): ならない in
 * 行かなければならない is 〜なければならない, "must". A pattern stays inside its sentence, and some run across a comma
 * (虽然……，但是……).
 */
import { expressionAt, knownExpressions, ONLY_SPACES, type ExpressionAt } from '../phrases/expressions';
import { knownPatterns, patternAt, patternsIn, type GrammarPattern, type PatternWord } from '../phrases/grammar-patterns';
import { holdsStop } from '../text/sentence-stops';
import { forms } from '../phrases/forms';
import { blockWordsAt, type BlockWord } from './actions';


/** An expression on the page: the words it takes, first and last. */
export interface ExpressionOnPage extends ExpressionAt {
  firstSpan: HTMLElement;
  lastSpan: HTMLElement;
}

/** The expression the word `span` is read inside, as far as the language's expressions have arrived; null for none. */
export function expressionHere(span: HTMLElement | null, language: string): ExpressionOnPage | null {
  if (!span) return null;
  const block = blockWordsAt(span.firstChild);
  const index = block?.words.findIndex((word) => word.spans.includes(span)) ?? -1;
  if (!block || index < 0) return null;
  const expression = fixedExpressionHere(block, index, language);
  const pattern = patternHere(block, index, language);
  // The one that takes more of the words: "holder på å lese" is "holde på å" (be doing), not "holde på" (keep at).
  if (!pattern) return expression;
  if (!expression) return pattern.at;
  return pattern.own > expression.last - expression.first + 1 ? pattern.at : expression;
}

type Block = { text: string; words: BlockWord[] };

function fixedExpressionHere(block: Block, index: number, language: string): ExpressionOnPage | null {
  const expressions = knownExpressions(language);
  if (!expressions || expressions.size === 0) return null;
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

/** The grammar pattern the word at `index` is one of the own words of, within its sentence, and how many own words it has; null for none. */
function patternHere(block: Block, index: number, language: string): { at: ExpressionOnPage; own: number } | null {
  const patterns = knownPatterns(language);
  if (!patterns || patterns.length === 0) return null;
  const between = (k: number) => (k === 0 ? '' : block.text.slice(block.words[k - 1]!.end, block.words[k]!.start));
  let start = index;
  while (start > 0 && !holdsStop(between(start))) start--;
  let end = index;
  while (end < block.words.length - 1 && !holdsStop(between(end + 1))) end++;
  const words = block.words.slice(start, end + 1);
  const read: PatternWord[] = words.map((word, k) => ({ printed: word.printed, forms: formsOf(word, language), before: k === 0 ? '' : between(start + k) }));
  const found = patternAt(read, index - start, patterns);
  if (!found) return null;
  const firstSpan = words[found.first]!.spans[0];
  const lastSpan = words[found.last]!.spans.at(-1);
  if (!firstSpan || !lastSpan) return null;
  const { shown, definition } = found.pattern;
  return { at: { text: shown, definition, first: found.first, last: found.last, printed: found.printed, pattern: shown, firstSpan, lastSpan }, own: found.own.length };
}

/** A word's dictionary forms: the one it is saved under, and those the language's tables give for it as printed. */
function formsOf(word: BlockWord, language: string): string[] {
  const key = word.spans[0]?.dataset.word;
  return [...(key ? [key] : []), ...forms.candidates(language, word.printed.toLocaleLowerCase(language))];
}

/**
 * The words a grammar pattern is built around, among the words of a phrase that is that pattern on the page: "mantener"
 * in "tratando de mantener" (tratar de + infinitive), 行かなければ in 行かなければならない. Only words with a dictionary
 * form of their own, so not names or grammar words; none when the pattern is not found in the words.
 */
export function patternSlotWords(words: readonly HTMLElement[], pattern: GrammarPattern, language: string): HTMLElement[] {
  const read: PatternWord[] = words.map((span, k) => ({ printed: span.textContent ?? '', forms: formsOfSpan(span, language), before: k === 0 ? '' : ' ' }));
  const found = patternsIn(read, [pattern])[0];
  if (!found) return [];
  return words.filter((span, k) => k >= found.first && k <= found.last && !found.own.includes(k) && hasOwnDefinition(span));
}

const hasOwnDefinition = (span: HTMLElement): boolean => !!span.dataset.word && span.dataset.name === undefined && span.dataset.grammar === undefined;

function formsOfSpan(span: HTMLElement, language: string): string[] {
  const key = span.dataset.word;
  return [...(key ? [key] : []), ...forms.candidates(language, (span.textContent ?? '').toLocaleLowerCase(language))];
}
