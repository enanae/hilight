/**
 * A book read with both Japanese language packs: its marked words stay as the reader saw them.
 *
 * The packs disagree on about 1 word in 12, and on some of these no rule can tell which saved word is meant: 遊び is
 * the noun to one pack and a form of 遊ぶ to the other, two words that both have. Where the device still has how the
 * other pack read the same book (kept-splits.ts), nothing needs telling: at each place where the packs differ, the
 * reading is shown in which the reader marked a word. All else is read as the pack in use reads it.
 *
 * Which words were marked with which pack decides (MarkedWith), in the order they were marked: a place where a word was
 * marked goes on showing that word however often the pack is changed, and whatever is marked with the other pack later.
 */
import type { Token } from '../tokenizer';
import type { JapaneseWordData } from './index';
import type { ReadPart } from './kept-splits';
import { tokensBetween } from './tokens-between';

/** The words marked while one pack was in use. */
export interface MarkedWith {
  pack: JapaneseWordData;
  words: ReadonlySet<string>;
}

/** The words of a text as the pack not in use split it; undefined for a text it never split. */
export type OtherReading = (text: string) => Token[] | undefined;

const isSpace = (token: Token): boolean => token.text.trim() === '';
const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();
const lengthOf = (token: Token): number => token.text.replace(/\s/g, '').length;
const textOf = (tokens: readonly Token[]): string => tokens.map((token) => token.text).join('');
const printed = (tokens: readonly Token[]): string => textOf(tokens).replace(/\s/g, '');
const holds = (tokens: readonly Token[], words: ReadonlySet<string>): boolean => tokens.some((token) => token.isWord && words.has(token.lemma ?? token.text));

/** Reads a stretch where neither pack has a marked word, by the rules for the saved `words`; `followsWord`: a word stands right before it. */
export type Otherwise = (stretch: readonly Token[], words: ReadonlySet<string>, followsWord: boolean) => Token[];

/** Only a sentence is looked for inside the book's paragraphs: a word alone (a dictionary form) is asked for thousands of times. */
const ENDS_SENTENCE = /[。！？!?…」』）]$/u;

/** The other pack's reading of a book, from what was kept of it. A paragraph is made into words when it is first asked for. */
export function otherReadingOf<Piece>(parts: readonly ReadPart<Piece>[], toTokens: (text: string, pieces: readonly Piece[]) => Token[]): OtherReading | null {
  const pieces = new Map<string, () => readonly Piece[]>();
  for (const part of parts) if (!part.forms) part.texts.forEach((text, i) => pieces.set(text, () => part.piecesOf(i)));
  if (pieces.size === 0) return null;
  const made = new Map<string, Token[]>();
  const whole = (text: string): Token[] | undefined => {
    const known = made.get(text);
    const kept = pieces.get(text);
    if (known || !kept) return known;
    const tokens = toTokens(text, kept());
    made.set(text, tokens);
    return tokens;
  };
  return (text) => {
    const wanted = collapse(text);
    const tokens = whole(wanted);
    if (tokens || !ENDS_SENTENCE.test(wanted)) return tokens;
    for (const paragraph of pieces.keys()) {
      const at = paragraph.indexOf(wanted);
      if (at >= 0) return tokensBetween(whole(paragraph)!, at, at + wanted.length);
    }
    return undefined;
  };
}

/** A place where both packs' words begin and end together, as each pack reads it. */
type Place = Record<JapaneseWordData, readonly Token[]>;

/** A stretch of the text: the words it shows, or the places where no marked word was found yet. */
type Stretch = { shown: readonly Token[] } | { open: readonly Place[] };

/** Two divisions of the same text cut where both have a boundary: the parts of each between one cut and the next. */
function cutTogether<A, B>(first: readonly A[], second: readonly B[], lengthOfFirst: (part: A) => number, lengthOfSecond: (part: B) => number): [A[], B[]][] {
  const cuts: [A[], B[]][] = [];
  for (let i = 0, j = 0; i < first.length && j < second.length; ) {
    const [a, b] = [i, j];
    let ahead = lengthOfFirst(first[i++]!) - lengthOfSecond(second[j++]!);
    while (ahead !== 0) ahead += ahead < 0 ? lengthOfFirst(first[i++]!) : -lengthOfSecond(second[j++]!);
    cuts.push([first.slice(a, i), second.slice(b, j)]);
  }
  return cuts;
}

const lengthOfPlace = (place: Place): number => place.ipadic.reduce((sum, token) => sum + lengthOf(token), 0);

/** The places of a text. Its spaces are those of `here`, the page's text; the other pack was given the text without them. */
function placesOf(here: readonly Token[], there: readonly Token[], pack: JapaneseWordData): Place[] {
  const both = (inUse: readonly Token[], other: readonly Token[]): Place => (pack === 'ipadic' ? { ipadic: inUse, sudachi: other } : { ipadic: other, sudachi: inUse });
  const places: Place[] = [];
  const cuts = cutTogether(here.filter((token) => !isSpace(token)), there, lengthOf, lengthOf);
  let at = 0;
  for (const [words, others] of cuts) {
    for (; isSpace(here[at]!); at++) places.push(both([here[at]!], [here[at]!]));
    const from = at;
    for (let left = words.length; left > 0; at++) if (!isSpace(here[at]!)) left--;
    const place = here.slice(from, at);
    // The page's text stays as it is: where a pack took a space into a word, the other's words would leave it out or add one.
    places.push(both(place, textOf(place) === textOf(others) ? others : place));
  }
  for (; at < here.length; at++) places.push(both([here[at]!], [here[at]!]));
  return places;
}

/**
 * An open stretch as it was shown while the words of one list were being marked, cut into the parts that showed a
 * marked word, or would have with the other pack, and the places still open.
 */
function withMarksOf(open: readonly Place[], pack: JapaneseWordData, page: readonly Token[], words: ReadonlySet<string>): Stretch[] {
  const other = pack === 'ipadic' ? 'sudachi' : 'ipadic';
  const stretches: Stretch[] = [];
  let left: Place[] = [];
  for (const [shown, places] of cutTogether(page, open, lengthOf, lengthOfPlace)) {
    const elsewhere = places.flatMap((place) => place[other]);
    const marked = [shown, elsewhere].find((tokens) => holds(tokens, words));
    if (!marked) {
      left.push(...places);
      continue;
    }
    if (left.length > 0) stretches.push({ open: left });
    left = [];
    stretches.push({ shown: marked });
  }
  return left.length > 0 ? [...stretches, { open: left }] : stretches;
}

const endsInWord = (tokens: readonly Token[]): boolean => tokens.at(-1)?.isWord === true;

/**
 * The words of a text: `here` as the pack in use reads it, with the reading of `there`, the other pack's, at the places
 * where the reader marked a word in it. The page is gone through as it was at each change of pack, so that a place that
 * showed a marked word then shows it still. `otherwise` reads what has none, by the words marked until then.
 */
export function readAsShownBefore(here: readonly Token[], there: readonly Token[], pack: JapaneseWordData, marked: readonly MarkedWith[], otherwise: Otherwise): Token[] {
  const others = there.filter((token) => !isSpace(token));
  const words = new Set<string>();
  if (printed(here) !== printed(others)) {
    for (const some of marked) for (const word of some.words) words.add(word);
    return otherwise(here, words, false);
  }
  let stretches: Stretch[] = [{ open: placesOf(here, others, pack) }];
  const pageOf = (open: readonly Place[], readBy: JapaneseWordData, index: number): Token[] => {
    const before = stretches[index - 1];
    return otherwise(open.flatMap((place) => place[readBy]), words, before !== undefined && 'shown' in before && endsInWord(before.shown));
  };
  for (const { pack: markedWith, words: more } of marked) {
    const pages = stretches.map((stretch, i) => ('open' in stretch ? pageOf(stretch.open, markedWith, i) : []));
    for (const word of more) words.add(word);
    stretches = stretches.flatMap((stretch, i) => ('open' in stretch ? withMarksOf(stretch.open, markedWith, pages[i]!, words) : [stretch]));
  }
  return stretches.flatMap((stretch, i) => ('open' in stretch ? pageOf(stretch.open, pack, i) : stretch.shown));
}
