/**
 * The sorting pile: which words wait to be sorted, and one sort from its first pass to its end. Pure rules only; the
 * app keeps a sort and saves what it decides (src/app/sort.ts).
 *
 * A sort goes: one word at a time, each given a level or ignored and saved at once; then the end, where every word can
 * still be changed, or the whole sort undone.
 */
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { Around } from './scan';

/** Where the words of a sort come from, in the order the start screen lists them. */
export type SourceId = 'tapped' | 'before' | 'came-back' | 'looked-up' | 'coming-up' | 'marked';
export const SOURCES: readonly { id: SourceId; name: string; detail: string }[] = [
  // Its detail names the reader's first level: see tappedDetail.
  { id: 'tapped', name: 'Marked New', detail: 'Words you marked New while reading, still waiting for you to choose their level' },
  { id: 'before', name: 'Most common in this book', detail: 'The words this book uses most, most used first' },
  { id: 'came-back', name: 'Seen most often', detail: 'Words that appear three times or more in the part of the book you have read' },
  { id: 'looked-up', name: 'Looked up again', detail: 'Words you looked up in more than one reading session that are still unknown' },
  { id: 'coming-up', name: 'In the next pages', detail: 'Words that come up most in the next pages' },
  { id: 'marked', name: 'Marked Known all at once', detail: 'Words you marked Known all at once: at a chapter end, with the K key or by reading past them' },
];

/** "Marked while reading": the words a tap gave the first level, named as the reader calls that level. */
export function tappedDetail(firstLevel: string): string {
  return `Words you marked ${firstLevel} while reading, still waiting for you to choose their level`;
}

/** A sort from "Before you read" takes this many words, whatever the reader's 5, 12 or 20. */
export const BEFORE_ROUND = 20;

/** Met at least this many times in the pages read, a word "came back". */
export const CAME_BACK_MIN = 3;
/** Looked up in at least this many sittings, a word was "looked up again". */
const LOOKED_UP_MIN = 2;

/** What the pile knows of the open book and the reader's words. */
export interface PileFacts {
  /** Each word's counts around the reader's place (scan.ts). */
  counts: ReadonlyMap<string, Around>;
  /** In how many sittings each word was looked up (diary/sittings.ts, metIn). */
  looked: (word: string) => number;
  level: (word: string) => Level;
  /** A name, or put outside the levels with Not for me. */
  outside: (word: string) => boolean;
  /** The words of this book's "Mark the rest known", newest first. */
  marked: readonly string[];
  /** Only these words (one sitting's), when given. */
  only?: ReadonlySet<string>;
  /**
   * Words a sort has already given a level by hand: "Marked all at once" no longer offers them, and the other sources
   * offer those that are Unknown after all the rest, so that a reader is not asked the same words again the next day.
   */
  sorted?: ReadonlySet<string>;
  /**
   * The book's names (Rahim, Khalai): offered after everything else, as they are nothing to learn (walkthrough, 29 Dec
   * 2026: 3 of 12 cards). Never left out: capitals cannot always tell a name from a word (Ane, 28 Dec 2026).
   */
  names?: ReadonlySet<string>;
  /**
   * The dictionary form a word's level follows ("apareciesen" → "aparecer"): the forms of one word are one card, counted
   * together, since a level given to one is given to all. Each word is its own when not given.
   */
  family?: (word: string) => string;
  /** The reader is at the book's start (its first chapter, or under 5% read): "Before you read" is listed first. */
  early?: boolean;
  /** The words of this book a tap marked, still waiting for their own level, in the order they were met. */
  tapped?: readonly string[];
}

/** A word waiting to be sorted, with what the cards say of it. */
export interface Candidate {
  word: string;
  met: number;
  ahead: number;
  looked: number;
}

/** The words of one dictionary form, counted together: the form shown for them all, and their summed counts. */
interface Family {
  shown: string;
  counts: Around;
  looked: number;
  /** Where in the book any of its forms is first met: its place among the book's words in reading order. */
  first: number;
}

/**
 * The book's words as the pile offers them: one per dictionary form, shown as the form used most in the book among
 * those the reader can sort here, with every form's counts added up (Ane, 7 Dec: "apareciesen", met once, came before
 * "aparecer"'s other forms, each counted alone).
 */
function familiesOf(facts: PileFacts, open: (word: string) => boolean): Map<string, Family> {
  const familyOf = facts.family ?? ((word: string) => word);
  const members = new Map<string, string[]>();
  const place = new Map([...facts.counts.keys()].map((word, i) => [word, i]));
  for (const word of facts.counts.keys()) {
    const key = familyOf(word);
    const known = members.get(key);
    if (known) known.push(word);
    else members.set(key, [word]);
  }
  const used = (w: string) => (facts.counts.get(w)?.met ?? 0) + (facts.counts.get(w)?.ahead ?? 0);
  const families = new Map<string, Family>();
  for (const words of members.values()) {
    const shown = words.filter(open).sort((a, b) => used(b) - used(a) || byWord(a, b))[0];
    if (shown === undefined) continue;
    const counts: Around = { met: 0, ahead: 0, soon: 0 };
    for (const word of words) {
      const c = facts.counts.get(word)!;
      counts.met += c.met;
      counts.ahead += c.ahead;
      counts.soon += c.soon;
    }
    families.set(shown, { shown, counts, looked: Math.max(...words.map((w) => facts.looked(w))), first: Math.min(...words.map((w) => place.get(w)!)) });
  }
  return families;
}

const byWord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Whether the reader can sort a word here: not put outside the levels, and among the words asked for, if any. */
const openIn = (facts: PileFacts) => (word: string) => !facts.outside(word) && (!facts.only || facts.only.has(word));

/** The words the reader has not sorted yet, then those that a sort has left Unknown, then the book's names, each in the order they had. */
function newWordsFirst(words: readonly string[], facts: PileFacts): string[] {
  const familyOf = facts.family ?? ((word: string) => word);
  const formsOf = (some: ReadonlySet<string> | undefined) => new Set([...(some ?? [])].map(familyOf));
  const sorted = formsOf(facts.sorted);
  const names = formsOf(facts.names);
  const turn = (word: string) => (names.has(familyOf(word)) ? 2 : sorted.has(familyOf(word)) ? 1 : 0);
  return [...words].sort((a, b) => turn(a) - turn(b));
}

/** The words a source offers, best first: one word per dictionary form (`families`: the book's, when worked out already). */
export function wordsOf(source: SourceId, facts: PileFacts, families = familiesOf(facts, openIn(facts))): Candidate[] {
  const open = openIn(facts);
  const counts = (word: string): Around => families.get(word)?.counts ?? facts.counts.get(word) ?? { met: 0, ahead: 0, soon: 0 };
  const looked = (word: string) => families.get(word)?.looked ?? facts.looked(word);
  const candidate = (word: string): Candidate => {
    const c = counts(word);
    return { word, met: c.met, ahead: c.ahead, looked: looked(word) };
  };
  const unknown = (word: string) => open(word) && facts.level(word) === UNKNOWN;
  const all = [...families.keys()];
  const used = (w: string) => counts(w).met + counts(w).ahead;
  // Ties go to the word used most in the whole book, then to the one met first (Ane, 10 Dec: "there is hardly any time
  // we want to sort the cards by a-z"); the alphabet decides only between words that are the same on both.
  const firstAt = (w: string) => families.get(w)?.first ?? Infinity;
  const byBook = (a: string, b: string) => used(b) - used(a) || firstAt(a) - firstAt(b) || byWord(a, b);
  /** Words named one by one (tapped, marked at once): each dictionary form once, where it first comes. */
  const oncePerForm = (words: readonly string[]) => {
    const familyOf = facts.family ?? ((word: string) => word);
    const seen = new Set<string>();
    return words.filter((w) => !seen.has(familyOf(w)) && seen.add(familyOf(w)));
  };
  const offered = (words: readonly string[]) => newWordsFirst(words, facts).map(candidate);
  switch (source) {
    case 'tapped':
      return oncePerForm(facts.tapped ?? []).filter(open).map(candidate);
    case 'before':
      // Most used first, round after round, until the reader stops (Ane, 7 Dec: the next page's words in reading order,
      // once the 20 most used were sorted, read as rare words under "Most common"). The next page has its own source.
      return offered(all.filter(unknown).sort(byBook));
    case 'came-back':
      return offered(
        all
          // One sitting's words were all met in it: each counts, however few times, and its lookups come first.
          .filter((w) => unknown(w) && counts(w).met >= (facts.only ? 1 : CAME_BACK_MIN))
          .sort((a, b) => (facts.only ? looked(b) - looked(a) : 0) || counts(b).met - counts(a).met || byBook(a, b)),
      );
    case 'looked-up':
      return offered(all.filter((w) => unknown(w) && looked(w) >= LOOKED_UP_MIN).sort((a, b) => looked(b) - looked(a) || counts(b).met - counts(a).met || byBook(a, b)));
    case 'coming-up':
      return offered(all.filter((w) => unknown(w) && counts(w).soon > 0).sort((a, b) => counts(b).soon - counts(a).soon || byBook(a, b)));
    case 'marked': {
      // Most met first, as Came back most: the words that matter most to check.
      return oncePerForm([...new Set(facts.marked)])
        .filter((w) => open(w) && facts.level(w) === KNOWN && !facts.sorted?.has(w))
        .sort((a, b) => counts(b).met - counts(a).met || byBook(a, b))
        .map(candidate);
    }
  }
}

/** The sources that have words now, each with its words. */
export function sourcesWithWords(facts: PileFacts): { id: SourceId; words: Candidate[] }[] {
  // "Marked while reading" always leads; "Before you read" follows it at the book's start, and comes last after it.
  const [tapped, before, ...rest] = SOURCES;
  const order = facts.early ? SOURCES : [tapped!, ...rest, before!];
  // The book's words by dictionary form, worked out once for every source.
  const families = familiesOf(facts, openIn(facts));
  return order.map(({ id }) => ({ id, words: wordsOf(id, facts, families) })).filter((s) => s.words.length > 0);
}

/** How many words a sort from a source takes: a round of 20 from "Before you read", else the reader's choice. */
export function roundSize(source: SourceId, chosen: number): number {
  return source === 'before' ? BEFORE_ROUND : chosen;
}

/**
 * How many words a sort of `source` takes now: its round, or fewer when it has fewer words. The one number Sort's
 * start ("Sort 14 words"), the setup page ("Sort 14 common words") and the sort itself go by.
 */
export function roundTake(source: { id: SourceId; words: readonly unknown[] }, chosen: number): number {
  return Math.min(roundSize(source.id, chosen), source.words.length);
}

/** When at least this many of the last answers of a round were levels below Known, the words are getting harder. */
export const HARDER = { notKnown: 4, of: 6 } as const;

/**
 * How many of a round's last words are Known, when so few are that the words are getting harder: the round's end says so,
 * and that the others are easier to learn in the book. Else null.
 */
export function knownWhenHarder(outcomes: readonly Outcome[]): number | null {
  const levels = outcomes.slice(-HARDER.of).flatMap((outcome) => (typeof outcome === 'object' ? [outcome.level] : []));
  const known = levels.filter((level) => level === KNOWN).length;
  return outcomes.length >= HARDER.of && levels.length - known >= HARDER.notKnown ? known : null;
}

// ─── One sort ────────────────────────────────────────────────────────

/** Where a word ends up: a level, a name, or outside the levels (Not for me). */
export type Outcome = { level: Level } | 'name' | 'skip';

/** What a word was before the sort, for Undo. */
export interface Before {
  level: Level;
  /** When that level was set, when known: Undo puts the date back too. */
  changed?: number;
  name: boolean;
  skip: boolean;
}

/** A word in a sort, with what its card shows. */
export interface SortItem extends Candidate {
  /** The sentence the card opens with (cardSentences); null when none was found. */
  sentence: string | null;
  /** The sentences "Another sentence" shows after it, one at each press. */
  moreSentences: string[];
  /**
   * The card's heading when it differs from the key: a name keeps its capital (Walter, not walter), and a form whose
   * dictionary form is known is headed with that form (miró: mirar), since the level is saved there.
   */
  shown?: string;
}

/** The most sentences a card has. A sort is kept anew at each answer, and a common word is met thousands of times in a long book. */
const MOST_SENTENCES = 5;

/**
 * The sentences of a word's card, given its places in reading order and where the reader is (0 to 1): first those
 * already read, the last one read before the others, then those further on. A sentence comes once.
 */
export function cardSentences(places: readonly { at: number; sentence: string }[], readTo: number): string[] {
  const read = places.filter(({ at }) => at <= readTo).reverse();
  const ahead = places.filter(({ at }) => at > readTo);
  return [...new Set([...read, ...ahead].map(({ sentence }) => sentence))].slice(0, MOST_SENTENCES);
}

/** How often the reader will still meet the word in this book, as its card says it. */
export function timesAhead(ahead: number): string {
  if (ahead === 0) return 'Not used again in this book';
  return `${ahead} more ${ahead === 1 ? 'time' : 'times'} in this book`;
}

/** The word as a card shows it. */
export const shownWord = (item: Pick<SortItem, 'word' | 'shown'>): string => item.shown ?? item.word;

/**
 * The word as the book writes it: with a capital when every time it is met inside a sentence (not first) it has one,
 * as a name has. Else undefined, and the card shows its key.
 */
export function writtenAs(word: string, sentences: readonly string[]): string | undefined {
  const first = word.charAt(0);
  const upper = first.toLocaleUpperCase();
  if (first === upper) return undefined;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`, 'giu');
  let inside = 0;
  for (const sentence of sentences) {
    for (const match of sentence.matchAll(pattern)) {
      if (sentence.slice(0, match.index).trim().replace(/[\p{P}\s]/gu, '') === '') continue;
      if (match[0].charAt(0) !== upper) return undefined;
      inside += 1;
    }
  }
  return inside > 0 ? upper + word.slice(1) : undefined;
}

export type Step = 'pass' | 'end';

export interface Sort {
  language: string;
  book: string;
  source: SourceId;
  items: SortItem[];
  step: Step;
  /** The word shown now, and the answers given to those before it, each saved as it was given. */
  at: number;
  answers: Outcome[];
  /** What each answered word was before its answer, for Undo. */
  before: Record<string, Before>;
  /** Words taken out with Not a word (Chinese, Japanese): kept as Not for me, and called Not a word. */
  cut?: string[];
}

export function startSort(language: string, book: string, source: SourceId, items: SortItem[]): Sort {
  return { language, book, source, items, step: 'pass', at: 0, answers: [], before: {} };
}

/** The word shown now, answered: on to the next word, or to the end after the last. `before`: what the word was. */
export function answer(sort: Sort, given: Outcome, before: Before): Sort {
  const word = sort.items[sort.at]?.word;
  if (sort.step !== 'pass' || word === undefined) return sort;
  const at = sort.at + 1;
  return {
    ...withoutCut(sort, word),
    answers: [...sort.answers.slice(0, sort.at), given],
    before: { ...sort.before, [word]: before },
    at,
    step: at >= sort.items.length ? 'end' : 'pass',
  };
}

/** The word shown now, taken out with Not a word: it goes where Not for me goes, under its own name. */
export function cutOut(sort: Sort, before: Before): Sort {
  const word = sort.items[sort.at]?.word;
  const next = answer(sort, 'skip', before);
  return next === sort || word === undefined ? sort : { ...next, cut: [...(next.cut ?? []), word] };
}

function withoutCut(sort: Sort, word: string): Sort {
  return sort.cut?.includes(word) ? { ...sort, cut: sort.cut.filter((w) => w !== word) } : sort;
}

/** What a word put outside the levels is called: Not a word when it was cut out, else Not for me. */
export function skipName(sort: Sort, word: string): 'Not a word' | 'Ignored' {
  return sort.cut?.includes(word) ? 'Not a word' : 'Ignored';
}

/** The word shown now replaced by another (Not a word: the longer word it was cut from). */
export function replaceShown(sort: Sort, item: SortItem): Sort {
  if (sort.step !== 'pass') return sort;
  return { ...sort, items: sort.items.map((each, i) => (i === sort.at ? item : each)) };
}

/** Undo, one word back: the sort at that word again, and the word whose answer is taken back; null with none to undo. */
export function undo(sort: Sort): { sort: Sort; word: string } | null {
  if (sort.step !== 'pass' || sort.at === 0) return null;
  const at = sort.at - 1;
  return { sort: { ...sort, at, answers: sort.answers.slice(0, at) }, word: sort.items[at]!.word };
}

/**
 * A sort closed half done, carried on. A word the reader has given another level since is that now, so that Undo puts
 * back that level and not the one from before the sort.
 */
export function carriedOn(sort: Sort, now: (word: string) => Outcome, beforeOf: (word: string) => Before): Sort {
  const before = { ...sort.before };
  const answers = sort.answers.map((given, i) => {
    const word = sort.items[i]!.word;
    const current = now(word);
    if (isSameOutcome(given, current)) return given;
    before[word] = beforeOf(word);
    return current;
  });
  return { ...sort, answers, before };
}

function isSameOutcome(a: Outcome, b: Outcome): boolean {
  return typeof a === 'object' && typeof b === 'object' ? a.level === b.level : a === b;
}

/** How many words are left in a sort that was closed half done. */
export const wordsLeft = (sort: Sort): number => sort.items.length - sort.at;
