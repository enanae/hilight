/**
 * The fixed expression a word on the page is read inside (src/phrases/expressions.ts): "través" in "a través del
 * vidrio" is "a través de", "through". Words of one clause only: an expression never runs across a comma or a full stop.
 * Else the grammar pattern the word is one of the own words of (src/phrases/grammar-patterns.ts): ならない in
 * 行かなければならない is 〜なければならない, "must". A pattern stays inside its sentence, and some run across a comma
 * (虽然……，但是……).
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { expressionAt, inOneClause, knownExpressions, withElided, type ExpressionAt } from '../phrases/expressions';
import { formsForPatterns, knownPatterns, patternAt, patternEndAt, patternsIn, type GrammarPattern, type PatternWord } from '../phrases/grammar-patterns';
import { holdsStop } from '../text/sentence-stops';
import { blockMemo } from '../text/block-model';
import { forms } from '../phrases/forms';
import { blockWordsAt, type BlockWord, type BlockWords } from './block-words';


/** An expression on the page: the words it takes, first and last. */
export interface ExpressionOnPage extends ExpressionAt {
  firstSpan: HTMLElement;
  lastSpan: HTMLElement;
}

/** Counts every change to the dictionary forms words follow: an expression or pattern found before may not be the one now. */
let formsChanged = 0;
forms.subscribe(() => {
  formsChanged++;
});

/**
 * The expression the word `span` is read inside, as far as the language's expressions have arrived; null for none.
 * Found once for each word until its block, the language's expressions and patterns or the dictionary forms change:
 * the panel asks at each drawing, and the matching reads the whole clause against every expression its words start.
 */
export function expressionHere(span: HTMLElement | null, language: string): ExpressionOnPage | null {
  if (!span?.firstChild) return null;
  // Read at every call: a screen that asks draws again when either arrives.
  const expressions = knownExpressions(language);
  const patterns = knownPatterns(language);
  const found = blockMemo(span.firstChild, `expressions:${language}`, () => new Map<HTMLElement, { expressions: unknown; patterns: unknown; forms: number; at: ExpressionOnPage | null }>());
  const kept = found.get(span);
  if (kept && kept.expressions === expressions && kept.patterns === patterns && kept.forms === formsChanged) return kept.at;
  const at = findExpressionHere(span, language);
  found.set(span, { expressions, patterns, forms: formsChanged, at });
  return at;
}

function findExpressionHere(span: HTMLElement, language: string): ExpressionOnPage | null {
  const block = blockWordsAt(span.firstChild);
  const index = block?.indexOf(span) ?? -1;
  if (!block || index < 0) return null;
  const expression = fixedExpressionHere(block, index, language);
  const pattern = patternHere(block, index, language);
  // The one that takes more of the words: "holder på å lese" is "holde på å" (be doing), not "holde på" (keep at).
  if (!pattern) return expression;
  if (!expression) return pattern.at;
  return pattern.own > expression.last - expression.first + 1 ? pattern.at : expression;
}

/** The first span of every word of an expression on the page, from its first word to its last. */
export function expressionWords(at: ExpressionOnPage): HTMLElement[] {
  const block = blockWordsAt(at.firstSpan.firstChild);
  if (!block) return [at.firstSpan];
  return block.words.slice(block.indexOf(at.firstSpan), block.indexOf(at.lastSpan) + 1).flatMap((word) => word.spans);
}

type Block = BlockWords;

function fixedExpressionHere(block: Block, index: number, language: string): ExpressionOnPage | null {
  const expressions = knownExpressions(language);
  if (!expressions || expressions.size === 0) return null;
  // The word's clause: the words around it with nothing but spaces between them.
  const gapBefore = (at: number) => block.text.slice(at > 0 ? block.words[at - 1]!.end : 0, block.words[at]!.start);
  let start = index;
  while (start > 0 && inOneClause(gapBefore(start), language)) start--;
  let end = index;
  while (end < block.words.length - 1 && inOneClause(gapBefore(end + 1), language)) end++;
  const words = block.words.slice(start, end + 1);
  // Each word with the elided article or pronoun before it, as expressions are written ("l'origine", "s'est").
  const printed = words.map((word, i) => withElided(gapBefore(start + i), word.printed, language));
  const found = expressionAt(printed, index - start, language, expressions);
  if (!found) return null;
  const firstSpan = words[found.first]!.spans[0];
  const lastSpan = words[found.last]!.spans.at(-1);
  return firstSpan && lastSpan ? { ...found, firstSpan, lastSpan } : null;
}

/** The grammar pattern the word at `index` is one of the own words of, within its sentence, and how many own words it has; null for none. */
function patternHere(block: Block, index: number, language: string): { at: ExpressionOnPage; own: number } | null {
  const patterns = knownPatterns(language);
  if (!patterns || patterns.length === 0) return null;
  const { start, words, read } = sentenceOf(block, index, language);
  const found = patternAt(read, index - start, patterns);
  if (!found) return null;
  const firstSpan = words[found.first]!.spans[0];
  const lastSpan = words[found.last]!.spans.at(-1);
  if (!firstSpan || !lastSpan) return null;
  const { shown, definition, setPhrase } = found.pattern;
  // A set phrase (어이가 없다) opens as the phrase of its words, as a fixed expression does; a pattern as the pattern.
  const at = { text: shown, definition, first: found.first, last: found.last, printed: found.printed, firstSpan, lastSpan };
  return { at: setPhrase ? at : { ...at, pattern: shown }, own: found.own.length };
}

/** The words of the sentence the word at `index` stands in, as the pattern matcher reads them, and where they start. */
function sentenceOf(block: Block, index: number, language: string): { start: number; words: BlockWord[]; read: PatternWord[] } {
  const between = (k: number) => (k === 0 ? '' : block.text.slice(block.words[k - 1]!.end, block.words[k]!.start));
  let start = index;
  while (start > 0 && !holdsStop(between(start))) start--;
  let end = index;
  while (end < block.words.length - 1 && !holdsStop(between(end + 1))) end++;
  const words = block.words.slice(start, end + 1);
  const read: PatternWord[] = words.map((word, k) => ({ printed: word.printed, forms: formsOf(word, language), before: k === 0 ? '' : between(start + k) }));
  return { start, words, read };
}

/** A grammar pattern a Japanese word carries the end of on the page: its name, definition and that end ("なければ"). */
export interface PatternEnd {
  shown: string;
  definition: string;
  end: string;
}

/**
 * The grammar pattern whose end the Japanese word `span` carries (変えなければ of 変えなければならない: 〜なければならない,
 * "must"), for the row of endings to name instead of the end's pieces, 〜ない + 〜ば, "if not" (17 Dec 2026). The word
 * stays its own word when tapped (Ane, 12 Dec 2026). Null for other languages, and as long as the patterns have not arrived.
 */
export function patternEndHere(span: HTMLElement | null, language: string): PatternEnd | null {
  if (!span || readingDescriptionOf(language)?.phrases?.patternEndsInsideWord !== 'yes') return null;
  const patterns = knownPatterns(language);
  if (!patterns || patterns.length === 0) return null;
  const block = blockWordsAt(span.firstChild);
  const index = block?.indexOf(span) ?? -1;
  if (!block || index < 0) return null;
  const { start, read } = sentenceOf(block, index, language);
  const found = patternEndAt(read, index - start, patterns);
  return found ? { shown: found.at.pattern.shown, definition: found.at.pattern.definition, end: found.end } : null;
}

/**
 * The grammar pattern a phrase the reader picked by hand is the words of: one with an own word among the picked words,
 * whose words take in every picked word. Ane, 13 Dec 2026: "vuelto a perder", picked by a drag, was a phrase of its
 * own ("lost again") and not volver a + infinitive; the pattern's words are then the phrase, "he" of "he vuelto a
 * perder" too. Null when the picked words are no pattern's, or run past one ("he vuelto a perder mi sapo").
 */
export function patternPicked(from: HTMLElement, to: HTMLElement, language: string): ExpressionOnPage | null {
  const block = blockWordsAt(from.firstChild);
  if (!block) return null;
  const at = (span: HTMLElement) => block.indexOf(span);
  const [first, last] = [at(from), at(to)].sort((a, b) => a - b) as [number, number];
  if (first < 0) return null;
  for (let index = first; index <= last; index++) {
    const found = patternHere(block, index, language)?.at;
    if (found && at(found.firstSpan) <= first && last <= at(found.lastSpan)) return found;
  }
  return null;
}

/** A word's dictionary forms, as patterns read them everywhere (formsForPatterns). */
function formsOf(word: BlockWord, language: string): string[] {
  return readForms(word.spans[0]?.dataset.word, word.printed, language);
}

function readForms(key: string | undefined, printed: string, language: string): string[] {
  return formsForPatterns(key ?? '', printed, language, (word) => forms.formOf(language, word), (word) => forms.candidates(language, word));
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

/**
 * The words a grammar pattern found on the page is built around, by the dictionary form each is saved under: "empujar"
 * when "comenzó" of "comenzó a empujar" is tapped. None for a fixed expression, or a word without a definition of its own.
 */
export function slotWordsHere(at: ExpressionOnPage, language: string): SlotWord[] {
  const pattern = at.pattern ? knownPatterns(language)?.find((known) => known.shown === at.pattern) : undefined;
  const block = pattern ? blockWordsAt(at.firstSpan.firstChild) : null;
  if (!pattern || !block) return [];
  const spans = block.words.slice(block.indexOf(at.firstSpan), block.indexOf(at.lastSpan) + 1).map((word) => word.spans[0]!);
  const slots = patternSlotWords(spans, pattern, language).map(slotWordOf);
  return slots.filter((slot, at) => slots.findIndex((other) => other.word === slot.word) === at);
}

/**
 * A word a grammar pattern is built around, with what its own word panel goes by: the dictionary form it is saved
 * under, the form the text's analyser gives to look it up by (電話 for 电话), and the analyser's own short definition.
 * The pattern's line under the panel shows the word as its own line would (Ane, 17 Dec 2026: 閒逛 said "to stroll" on
 * its own and "No definition found" under 一邊……一邊……).
 */
export interface SlotWord {
  word: string;
  lookup?: string;
  gloss?: string;
}

export function slotWordOf(span: HTMLElement): SlotWord {
  const { word, lookup, gloss } = span.dataset;
  return { word: word!, ...(lookup && lookup !== word && { lookup }), ...(gloss && { gloss }) };
}

const hasOwnDefinition = (span: HTMLElement): boolean => !!span.dataset.word && span.dataset.name === undefined && span.dataset.grammar === undefined;

function formsOfSpan(span: HTMLElement, language: string): string[] {
  return readForms(span.dataset.word, span.textContent ?? '', language);
}

/** A piece of a grammar pattern as printed on the page: its own words, or the words it is built around (a gap). */
export type PatternPiece = { own: string } | GapPiece;

/** The words a pattern is built around in one place, with the rest of their sentence, to translate them where they stand. */
export interface GapPiece {
  gap: string;
  /** The sentence before and after the gap. */
  before: string;
  after: string;
  /** The gap's words that have a definition of their own (not names or grammar words). */
  slots: SlotWord[];
}

/**
 * A grammar pattern on the page in its pieces, in order: 趁 | 河馬從水裡出來吃草 | 的時候. The pattern's card shows them,
 * with the gaps filled in (pattern-filling.ts), instead of a row for each word of the gap (pattern panel round, 17 Dec).
 * Empty when the pattern is not found in the words.
 */
export function patternPiecesHere(at: ExpressionOnPage, language: string): PatternPiece[] {
  const pattern = at.pattern ? knownPatterns(language)?.find((known) => known.shown === at.pattern) : undefined;
  return pattern ? patternPiecesBetween(at.firstSpan, at.lastSpan, pattern, language) : [];
}

/** The pieces of a pattern whose words run from one word span to another (see patternPiecesHere). */
export function patternPiecesBetween(from: HTMLElement, to: HTMLElement, pattern: GrammarPattern, language: string): PatternPiece[] {
  const block = blockWordsAt(from.firstChild);
  if (!block) return [];
  const first = block.indexOf(from);
  const last = block.indexOf(to);
  if (first < 0 || last < first) return [];
  const words = block.words.slice(first, last + 1);
  const read: PatternWord[] = words.map((word, k) => ({ printed: word.printed, forms: formsOf(word, language), before: k === 0 ? '' : block.text.slice(words[k - 1]!.end, word.start) }));
  const found = patternsIn(read, [pattern])[0];
  if (!found) return [];
  const between = (k: number) => (k === 0 ? '' : block.text.slice(block.words[k - 1]!.end, block.words[k]!.start));
  let start = first + found.first;
  while (start > 0 && !holdsStop(between(start))) start--;
  let end = first + found.last;
  while (end < block.words.length - 1 && !holdsStop(between(end + 1))) end++;
  const sentenceStart = block.words[start]!.start;
  const sentenceEnd = block.words[end]!.end;
  const pieces: PatternPiece[] = [];
  for (let k = found.first; k <= found.last; ) {
    const own = found.own.includes(k);
    let stop = k;
    while (stop < found.last && found.own.includes(stop + 1) === own) stop++;
    const text = block.text.slice(words[k]!.start, words[stop]!.end);
    if (own) {
      pieces.push({ own: text });
    } else {
      const spans = words.slice(k, stop + 1).map((word) => word.spans[0]!);
      const slots = spans.filter(hasOwnDefinition).map(slotWordOf);
      pieces.push({ gap: text, before: block.text.slice(sentenceStart, words[k]!.start), after: block.text.slice(words[stop]!.end, sentenceEnd), slots });
    }
    k = stop + 1;
  }
  return pieces;
}
