/**
 * The sorting pile (stories SP3 to SP7): which words wait to be sorted, and one sort from its first pass to its end.
 * Pure rules only; the app keeps a sort and saves what it decides (src/app/sort.ts).
 *
 * A sort goes: the first pass, one word at a time, answered Know it, Not sure, A name or Not for me; the check, where
 * every answer can still be changed and nothing is saved before it; the Not sure cards, each given a level; the end,
 * where every word can still be changed, or the whole sort undone.
 */
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { Around } from './scan';

/** Where the words of a sort come from (SP3), in the order the start screen lists them. */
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

/** "Marked while reading" (story QM6): the words a tap gave the first level, named as the reader calls that level. */
export function tappedDetail(firstLevel: string): string {
  return `Words you marked ${firstLevel} while reading, still waiting for you to choose their level`;
}

/** A sort from "Before you read" takes this many words, whatever the reader's 5, 12 or 20 (SF2). */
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
  /** Only these words (one sitting's, story SP10), when given. */
  only?: ReadonlySet<string>;
  /** Words a sort has already given a level by hand: "Marked all at once" no longer offers them. */
  sorted?: ReadonlySet<string>;
  /**
   * The dictionary form a word's level follows ("apareciesen" → "aparecer"): the forms of one word are one card, counted
   * together, since a level given to one is given to all. Each word is its own when not given.
   */
  family?: (word: string) => string;
  /** The reader is at the book's start (its first chapter, or under 5% read): "Before you read" is listed first (SF1). */
  early?: boolean;
  /** The words of this book a tap marked, still waiting for their own level (QM4), in the order they were met. */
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
  switch (source) {
    case 'tapped':
      return oncePerForm(facts.tapped ?? []).filter(open).map(candidate);
    case 'before':
      // Most used first, round after round, until the reader stops (Ane, 7 Dec: the next page's words in reading order,
      // once the 20 most used were sorted, read as rare words under "Most common"). The next page has its own source.
      return all.filter(unknown).sort(byBook).map(candidate);
    case 'came-back':
      return all
        // One sitting's words (SP10) were all met in it: each counts, however few times, and its lookups come first.
        .filter((w) => unknown(w) && counts(w).met >= (facts.only ? 1 : CAME_BACK_MIN))
        .sort((a, b) => (facts.only ? looked(b) - looked(a) : 0) || counts(b).met - counts(a).met || byBook(a, b))
        .map(candidate);
    case 'looked-up':
      return all
        .filter((w) => unknown(w) && looked(w) >= LOOKED_UP_MIN)
        .sort((a, b) => looked(b) - looked(a) || counts(b).met - counts(a).met || byBook(a, b))
        .map(candidate);
    case 'coming-up':
      return all
        .filter((w) => unknown(w) && counts(w).soon > 0)
        .sort((a, b) => counts(b).soon - counts(a).soon || byBook(a, b))
        .map(candidate);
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
  // "Marked while reading" always leads (QM6); "Before you read" follows it at the book's start, and comes last after it (SF1).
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

/** In the last answers of a pass, at least this many of so many were Not sure: the words are getting harder (SF3). */
export const HARDER = { unsure: 4, of: 6 } as const;

/** The pass's last answers were mostly Not sure: the round end says the rest are best met in the book (SF3). */
export function gettingHarder(sort: Pick<Sort, 'answers'>): boolean {
  const last = sort.answers.slice(-HARDER.of);
  return last.length >= HARDER.of && last.filter((a) => a === 'unsure').length >= HARDER.unsure;
}

// ─── One sort ────────────────────────────────────────────────────────

/** An answer in the first pass. */
export type Answer = 'know' | 'unsure' | 'name' | 'skip';
export const ANSWERS: readonly Answer[] = ['know', 'unsure', 'name', 'skip'];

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
  /** The sentence it was last met in before the reader's place, else its first; null when none was found. */
  sentence: string | null;
  /**
   * How many times it is met in each stretch of the bar (stretchCounts), and where the reader is, 0 to 1. Not every
   * place: a sort is kept anew at each answer, and a common word is met thousands of times in a long book.
   */
  stretches: number[];
  readTo: number | null;
  /** Where the sentence shown is in the book, 0 to 1: its place is ringed on the bar (R21 C). */
  at?: number;
  /**
   * A sentence for each stretch of the bar where the word is met, in reading order, so that a finger along the bar
   * reads the word in other places (R21 C). Sorts kept from before have none: their bar shows, and does not follow.
   */
  samples?: PlaceSample[];
  /**
   * The card's heading when it differs from the key: a name keeps its capital (Walter, not walter), and a form whose
   * dictionary form is known is headed with that form (miró: mirar), since the level is saved there.
   */
  shown?: string;
}

/** One place the word is met, with its sentence. */
export interface PlaceSample {
  at: number;
  sentence: string;
}

/** The bar of where a word is met is cut into this many stretches: a tick for each stretch the word is met in. */
export const BAR_STRETCHES = 40;

/** The stretch of the bar a place falls in. */
export function stretchOf(place: number): number {
  return Math.min(Math.max(0, Math.floor(place * BAR_STRETCHES)), BAR_STRETCHES - 1);
}

/** How many of the places fall in each stretch of the bar. */
export function stretchCounts(places: readonly number[]): number[] {
  const counts = new Array<number>(BAR_STRETCHES).fill(0);
  for (const place of places) counts[stretchOf(place)]! += 1;
  return counts;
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

export type Step = 'pass' | 'check' | 'cards' | 'end';

export interface Sort {
  language: string;
  book: string;
  source: SourceId;
  items: SortItem[];
  step: Step;
  /** The pass: the word shown now, and the answers given so far. */
  at: number;
  answers: Answer[];
  /** The Not sure cards: the card shown now, and the level each card was given. */
  card: number;
  cards: Outcome[];
  /** What each word was before the sort, kept when the check is saved. */
  before: Record<string, Before>;
  /** Where each word ended, once saved (the check, a card, a change at the end). */
  saved: Record<string, Outcome>;
  /** Words taken out with Not a word (Chinese, Japanese): kept as Not for me, and called Not a word. */
  cut?: string[];
  /** At the check, words given a level on their level strip other than Known: saved at that level instead (rule 1). */
  levels?: Record<string, Level>;
}

export function startSort(language: string, book: string, source: SourceId, items: SortItem[]): Sort {
  return { language, book, source, items, step: 'pass', at: 0, answers: [], card: 0, cards: [], before: {}, saved: {} };
}

/**
 * A sort of the words a tap marked (QM5, QM6): no first pass, straight to a card per word, each given a level there.
 * `before` keeps what each word was, for Undo this sort at the end.
 */
export function startLevelCards(language: string, book: string, items: SortItem[], before: Record<string, Before>): Sort {
  return { ...startSort(language, book, 'tapped', items), step: 'cards', answers: items.map(() => 'unsure'), before };
}

/** The pass answered: on to the next word, or to the check after the last. */
export function answer(sort: Sort, given: Answer): Sort {
  if (sort.step !== 'pass' || sort.at >= sort.items.length) return sort;
  const answers = [...sort.answers.slice(0, sort.at), given];
  const at = sort.at + 1;
  return { ...withoutCut(sort, sort.items[sort.at]!.word), answers, at, step: at >= sort.items.length ? 'check' : 'pass' };
}

/** The pass's word taken out with Not a word: it goes where Not for me goes, under its own name. */
export function cutOut(sort: Sort): Sort {
  const word = sort.items[sort.at]?.word;
  const next = answer(sort, 'skip');
  return next === sort || word === undefined ? sort : { ...next, cut: [...(next.cut ?? []), word] };
}

function withoutCut(sort: Sort, word: string): Sort {
  return sort.cut?.includes(word) ? { ...sort, cut: sort.cut.filter((w) => w !== word) } : sort;
}

/** What a word put outside the levels is called: Not a word when it was cut out, else Not for me. */
export function skipName(sort: Sort, word: string): 'Not a word' | 'Ignored' {
  return sort.cut?.includes(word) ? 'Not a word' : 'Ignored';
}

/** A pass answer changed on the check screen. */
export function changeAnswer(sort: Sort, index: number, given: Answer): Sort {
  if (sort.step !== 'check' || index < 0 || index >= sort.items.length) return sort;
  const answers = [...sort.answers];
  answers[index] = given;
  const word = sort.items[index]!.word;
  const { [word]: _, ...levels } = sort.levels ?? {};
  return { ...(given === 'skip' ? sort : withoutCut(sort, word)), answers, levels };
}

/**
 * A word's level chosen on its level strip at the check, as on the page (design rule 1): Unknown is Not sure (its card
 * comes next), Known is Know it, and any other level is saved as it is.
 */
export function chooseLevelAtCheck(sort: Sort, index: number, level: Level): Sort {
  const known = outcomeOf('know') as { level: Level };
  const answered = changeAnswer(sort, index, level === UNKNOWN ? 'unsure' : 'know');
  if (answered === sort || level === UNKNOWN || level === known.level) return answered;
  return { ...answered, levels: { ...answered.levels, [sort.items[index]!.word]: level } };
}

/** Where the word at `index` goes at the check: its answer's outcome, or the level chosen on its strip. */
export function outcomeAt(sort: Pick<Sort, 'items' | 'answers' | 'levels'>, index: number): Outcome {
  const given = sort.answers[index] ?? 'unsure';
  const level = sort.levels?.[sort.items[index]?.word ?? ''];
  return given === 'know' && level !== undefined ? { level } : outcomeOf(given);
}

/** The pass's outcome of an answer: Know it is Known, Not sure stays unknown until its card. */
export function outcomeOf(given: Answer): Outcome {
  if (given === 'name') return 'name';
  if (given === 'skip') return 'skip';
  return { level: given === 'know' ? 2 : UNKNOWN };
}

/** The words answered Not sure, in order. */
export function unsure(sort: Sort): SortItem[] {
  return sort.items.filter((_, i) => sort.answers[i] === 'unsure');
}

/** How many of the pass's answers go where, for the check's line. */
export function tally(sort: Sort): Record<Answer, number> {
  const counts: Record<Answer, number> = { know: 0, unsure: 0, name: 0, skip: 0 };
  for (const a of sort.answers) counts[a] += 1;
  return counts;
}

/**
 * The check saved: the answers other than Not sure take effect (`before` keeps what each word was), and the sort
 * goes on to the cards, or to the end when none was Not sure. Returns the sort and what to save.
 */
export function saveCheck(sort: Sort, before: Record<string, Before>): { sort: Sort; save: Record<string, Outcome> } {
  const save: Record<string, Outcome> = {};
  sort.items.forEach((item, i) => {
    const a = sort.answers[i];
    if (a !== undefined && a !== 'unsure') save[item.word] = outcomeAt(sort, i);
  });
  const step: Step = sort.answers.includes('unsure') ? 'cards' : 'end';
  return { sort: { ...sort, step, card: 0, cards: [], before: { ...sort.before, ...before }, saved: { ...sort.saved, ...save } }, save };
}

/**
 * A sort closed during the pass or the check keeps what was answered (R18: closing lost every Know it). In the pass,
 * the words answered are saved as Save on the check would save them, and the sort left half done holds the words not
 * reached yet, for Carry on. At the check every word is answered: closing saves it as Save does. Null when nothing was
 * answered.
 */
export function keepAnswered(sort: Sort, before: Record<string, Before>): { sort: Sort | null; save: Record<string, Outcome> } | null {
  if (sort.step === 'check') return saveCheck(sort, before);
  if (sort.step !== 'pass' || sort.at === 0) return null;
  const answered = saveCheck({ ...sort, items: sort.items.slice(0, sort.at), answers: sort.answers.slice(0, sort.at) }, before);
  const rest = sort.items.slice(sort.at);
  return { sort: rest.length > 0 ? { ...startSort(sort.language, sort.book, sort.source, rest), ...(sort.cut && { cut: sort.cut }) } : null, save: answered.save };
}

/** A Not sure card given its outcome: saved at once, and on to the next card, or the end after the last. */
export function chooseCard(sort: Sort, outcome: Outcome): { sort: Sort; word: string } | null {
  const cards = unsure(sort);
  const item = cards[sort.card];
  if (sort.step !== 'cards' || !item) return null;
  const card = sort.card + 1;
  const next: Sort = {
    ...sort,
    card,
    cards: [...sort.cards.slice(0, sort.card), outcome],
    saved: { ...sort.saved, [item.word]: outcome },
    step: card >= cards.length ? 'end' : 'cards',
  };
  return { sort: next, word: item.word };
}

/** The pass's word at `index` replaced by another (Not a word, SP11: the longer word it was cut from). */
export function replaceItem(sort: Sort, index: number, item: SortItem): Sort {
  if (sort.step !== 'pass' || index < 0 || index >= sort.items.length) return sort;
  const items = [...sort.items];
  items[index] = item;
  return { ...sort, items };
}

/** A word's outcome changed on the end page. */
export function changeAtEnd(sort: Sort, word: string, outcome: Outcome): Sort {
  if (sort.step !== 'end' || !sort.items.some((i) => i.word === word)) return sort;
  return { ...sort, saved: { ...sort.saved, [word]: outcome } };
}

/**
 * Undo, one step back: the last pass answer; from the check, the pass's last word; on a card, the card before (its
 * word goes back to what it was); on the first card, the check (the saved answers go back). Returns the sort and the
 * words whose saving is taken back.
 */
export function undo(sort: Sort): { sort: Sort; restore: string[] } {
  if (sort.step === 'pass') {
    if (sort.at === 0) return { sort, restore: [] };
    const at = sort.at - 1;
    return { sort: { ...sort, at, answers: sort.answers.slice(0, at) }, restore: [] };
  }
  if (sort.step === 'check') {
    const at = sort.items.length - 1;
    return { sort: { ...sort, step: 'pass', at, answers: sort.answers.slice(0, at) }, restore: [] };
  }
  if (sort.step === 'cards' && sort.card > 0) {
    const card = sort.card - 1;
    const word = unsure(sort)[card]!.word;
    const saved = { ...sort.saved };
    delete saved[word];
    return { sort: { ...sort, card, cards: sort.cards.slice(0, card), saved }, restore: [word] };
  }
  if (sort.step === 'cards') {
    const restore = Object.keys(sort.saved);
    return { sort: { ...sort, step: 'check', saved: {}, cards: [] }, restore };
  }
  return { sort, restore: [] };
}

/** The outcome a word ended the sort with (unknown when it was never saved). */
export function endOf(sort: Sort, word: string): Outcome {
  return sort.saved[word] ?? { level: UNKNOWN };
}

/** How many words are left in a sort that was closed half done: the pass's, or the cards'. */
export function wordsLeft(sort: Sort): number {
  if (sort.step === 'pass') return sort.items.length - sort.at;
  if (sort.step === 'check') return sort.items.length;
  if (sort.step === 'cards') return unsure(sort).length - sort.card;
  return 0;
}

/** A stored item, or null when it is none. One kept before 22 Dec 2026 holds every place it is met in instead of its stretches. */
function cleanItem(value: unknown): SortItem | null {
  if (typeof value !== 'object' || value === null) return null;
  const { places, ...item } = value as SortItem & { places?: number[] };
  if (typeof item.word !== 'string') return null;
  if (Array.isArray(item.stretches)) return item;
  return Array.isArray(places) ? { ...item, stretches: stretchCounts(places) } : null;
}

/** A kept sort if it is well formed, else null. */
export function cleanSort(value: unknown): Sort | null {
  const s = value as Partial<Sort> | null;
  if (typeof s !== 'object' || s === null || typeof s.language !== 'string' || typeof s.book !== 'string') return null;
  if (!SOURCES.some((x) => x.id === s.source) || !Array.isArray(s.items) || s.items.length === 0) return null;
  if (!['pass', 'check', 'cards', 'end'].includes(s.step as string)) return null;
  const items = s.items.map(cleanItem).filter((item) => item !== null);
  if (items.length !== s.items.length) return null;
  const answers = Array.isArray(s.answers) ? s.answers.filter((a): a is Answer => ANSWERS.includes(a as Answer)) : [];
  return {
    language: s.language,
    book: s.book,
    source: s.source!,
    items,
    step: s.step!,
    at: Number.isInteger(s.at) ? Math.min(Math.max(0, s.at!), items.length) : 0,
    answers,
    card: Number.isInteger(s.card) ? Math.max(0, s.card!) : 0,
    cards: Array.isArray(s.cards) ? s.cards : [],
    before: typeof s.before === 'object' && s.before !== null ? s.before : {},
    saved: typeof s.saved === 'object' && s.saved !== null ? s.saved : {},
    ...(Array.isArray(s.cut) && { cut: s.cut.filter((w): w is string => typeof w === 'string') }),
  };
}

/** "Met 6 times, 2 more ahead · looked up 2 times". */
export function metLine(item: Pick<Candidate, 'met' | 'ahead' | 'looked'>): string {
  const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
  const met = item.met === 0 ? 'Not seen yet' : `Seen ${times(item.met)}`;
  const ahead = item.ahead === 0 ? 'none in the pages ahead' : `${item.ahead} more in the pages ahead`;
  return `${met}, ${ahead}${item.looked > 1 ? ` · looked up ${times(item.looked)}` : ''}`;
}
