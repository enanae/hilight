/**
 * A phrase the reader has marked, as its own panel shows it where it stands on the page (Ane, 26 Dec 2026): the phrase
 * with the words it takes in, its words one by one, and its sentence with the phrase's own words told apart.
 */
import { chunkWordsAround, isSavedPattern } from '../phrases/chunks';
import { patternNamed, type GrammarPattern } from '../phrases/grammar-patterns';
import { phraseStore } from '../phrases/store';
import { definitionOf } from '../phrases/definition';
import type { SavedPhrase } from '../phrases/db';
import { unfilledDefinition } from '../phrases/pattern-filling';
import { sentenceBounds } from '../text/tokenizer';
import type { SentencePiece } from '../translate/marked';
import { blockWordsAt, type BlockWord, type BlockWords } from './block-words';
import { expressionHere, patternPiecesHere, slotWordOf, type ExpressionOnPage, type SlotWord } from './expression-here';

/** A word of the phrase's line, to be opened or looked up. */
export interface PhraseWord {
  printed: string;
  span: HTMLElement;
  /** One of the phrase's own words, not one it stands around or before. */
  own: boolean;
  slot: SlotWord;
}

export interface MarkedPhrase {
  /** The phrase as printed, from its first word to its last, with the words between its own, and the next word where it leads to one. */
  line: SentencePiece[];
  words: PhraseWord[];
  /** Its whole sentence. */
  sentence: SentencePiece[];
}

/**
 * The phrase whose own words on the page are `own` (chunkWordsAround). `extent`: the words of the whole phrase, which
 * for a pattern may start before its own words (나가고 싶었어요, marked on 싶었어요). `leadsOn`: see leadsToNextWord.
 */
export function markedPhraseHere(own: readonly HTMLElement[], extent: readonly HTMLElement[], leadsOn: boolean, language: string): MarkedPhrase | null {
  const block = blockWordsAt(own[0]?.firstChild);
  if (!block) return null;
  const isOwn = new Set(own.map((span) => block.indexOf(span)).filter((at) => at >= 0));
  if (isOwn.size === 0) return null;
  const places = [...isOwn, ...extent.map((span) => block.indexOf(span)).filter((at) => at >= 0)];
  const first = Math.min(...places);
  let last = Math.max(...places);
  if (leadsOn && last - first + 1 === isOwn.size && standsBefore(block, last)) last++;
  const at = block.words[first]!.start;
  const bounds = sentenceBounds(block.text, language).find(({ start, end }) => start <= at && at < end) ?? { start: 0, end: block.text.length };
  const words = block.words.slice(first, last + 1);
  return {
    line: trimmed(piecesOf(block, { start: at, end: words.at(-1)!.end }, isOwn)),
    words: words.map((word, i) => ({ printed: word.printed, span: word.spans[0]!, own: isOwn.has(first + i), slot: slotWordOf(word.spans[0]!) })),
    sentence: trimmed(piecesOf(block, bounds, isOwn)),
  };
}

/** Whether the word at `at` is followed by another with at most a space between them. */
function standsBefore({ text, words }: BlockWords, at: number): boolean {
  const next = words[at + 1];
  return next !== undefined && text.slice(words[at]!.end, next.start).trim() === '';
}

/** A stretch of the block's text cut where the phrase's own words start and end; own words side by side are one piece. */
function piecesOf({ text, words }: BlockWords, { start, end }: { start: number; end: number }, isOwn: ReadonlySet<number>): SentencePiece[] {
  const pieces: SentencePiece[] = [];
  let from = start;
  for (let at = 0; at < words.length; at++) {
    if (!isOwn.has(at) || words[at]!.start < start || words[at]!.end > end) continue;
    const ownStart = words[at]!.start;
    while (isOwn.has(at + 1)) at++;
    const ownEnd = Math.min(words[at]!.end, end);
    pieces.push({ text: text.slice(from, ownStart), own: false }, { text: text.slice(ownStart, ownEnd), own: true });
    from = ownEnd;
  }
  pieces.push({ text: text.slice(from, end), own: false });
  return pieces;
}

/** The pieces with their spaces collapsed, and none at either end, as a sentence is read everywhere (sentence.ts). */
function trimmed(pieces: readonly SentencePiece[]): SentencePiece[] {
  const kept = pieces.map(({ text, own }) => ({ text: text.replace(/\s+/gu, ' '), own })).filter(({ text }) => text !== '');
  if (kept[0]) kept[0] = { ...kept[0], text: kept[0].text.trimStart() };
  const last = kept.length - 1;
  if (kept[last]) kept[last] = { ...kept[last], text: kept[last].text.trimEnd() };
  return kept.filter(({ text }) => text !== '');
}

export const textOf = (pieces: readonly SentencePiece[]): string => pieces.map(({ text }) => text).join('');

/** A part of a phrase that has no definition: one word, or several the app knows as a phrase or a pattern of their own. */
export interface PhrasePart {
  printed: string;
  span: HTMLElement;
  /** What several words mean together; null for one word, which is looked up. */
  definition: string | null;
  slot: SlotWord;
}

/** The marked phrase in the parts that have a definition of their own: volvió a (do again), quedar, sola, otra vez (again). */
export function partsOfPhrase(words: readonly PhraseWord[], language: string): PhrasePart[] {
  const block = blockWordsAt(words[0]?.span.firstChild);
  if (!block) return [];
  const places = new Set(words.map(({ span }) => block.indexOf(span)));
  const parts: PhrasePart[] = [];
  for (let i = 0; i < words.length; ) {
    const { printed, span, slot } = words[i]!;
    const known = knownPart(block, span, places, words.length, language);
    parts.push(known ? { printed: known.printed, span, definition: known.definition, slot } : { printed, span, definition: null, slot });
    i += known?.length ?? 1;
  }
  return parts;
}

/** The smaller phrase that starts at the word: all its own words side by side in the marked phrase, and not all of it. */
function knownPart(block: BlockWords, span: HTMLElement, places: ReadonlySet<number>, whole: number, language: string): { printed: string; definition: string; length: number } | null {
  const at = expressionHere(span, language);
  if (!at) return null;
  const own = ownWordsOf(at, block, language);
  if (own.length < 2 || own.length >= whole || own[0]!.spans[0] !== span) return null;
  if (!own.every((word) => places.has(block.indexOf(word.spans[0]!)))) return null;
  return { printed: block.text.slice(own[0]!.start, own.at(-1)!.end), definition: at.definition, length: own.length };
}

/** The expression's own words, when they stand side by side; none when something else stands between them. */
function ownWordsOf(at: ExpressionOnPage, block: BlockWords, language: string): BlockWord[] {
  const words = block.words.slice(block.indexOf(at.firstSpan), block.indexOf(at.lastSpan) + 1);
  if (!at.pattern) return words;
  const pieces = patternPiecesHere(at, language);
  const own = pieces.flatMap((piece) => ('own' in piece ? [piece.own] : []));
  if (own.length !== 1 || pieces.length > 2) return [];
  const { length } = own[0]!;
  const start = 'own' in pieces[0]! ? words[0]!.start : words.at(-1)!.end - length;
  return words.filter((word) => word.start >= start && word.end <= start + length);
}

/** A saved phrase, and how it stands on the page. */
export interface SavedPhraseHere {
  row: SavedPhrase;
  phrase: MarkedPhrase;
}

/** The saved phrase drawn around a word of the page, for the word's own panel; null when it is in none. */
export function savedPhraseAround(span: HTMLElement | null, language: string): SavedPhraseHere | null {
  const chunk = span && chunkWordsAround(span);
  const row = chunk && phraseStore.get(language, chunk.id);
  if (!row) return null;
  const phrase = markedPhraseHere(chunk.words, [], leadsToNextWord(row), language);
  return phrase && { row, phrase };
}

/** The grammar pattern a saved phrase is, once its language's patterns have arrived; null for any other phrase. */
export const savedPattern = (row: SavedPhrase): GrammarPattern | null => (isSavedPattern(row) ? patternNamed(row.language, row.text) : null);

/**
 * Whether the word after the phrase is shown with it: a pattern or a dictionary's expression says little without the
 * word it leads to (me gusta leer). A phrase the reader put together ends where the reader ended it.
 */
export const leadsToNextWord = (row: SavedPhrase): boolean => isSavedPattern(row) || row.definition?.from === 'dictionary';

/** A saved phrase's definition as its panel shows it: a pattern's first sense, without examples and notes. */
export function shortDefinitionOf(row: SavedPhrase): string {
  const definition = definitionOf(row)?.shown ?? '';
  return savedPattern(row) ? mainSense(definition) : definition;
}

/** A pattern's definition without the senses, examples, notes and "(!)" that its page in Vocabulary has. */
export function mainSense(definition: string): string {
  const first = unfilledDefinition(definition).parts.map((part) => ('text' in part ? part.text : part.gap)).join('').trim();
  return first.replace(/\s*\((?:[^()]*:[^()]*|!)\)$/u, '').trim() || first;
}

/** A definition cut to its first sense, for the line under a word, or to two where both are short: "to look after", "his, her". */
export function briefly(definition: string): string {
  const senses = mainSense(definition).split(/[;,]\s+(?![^(]*\))/u);
  const two = senses.slice(0, 2).join(', ');
  return two.length <= BRIEF_CHARS ? two : senses[0]!;
}

/** Two senses longer than this together make a word's column wider than the word. */
const BRIEF_CHARS = 10;
