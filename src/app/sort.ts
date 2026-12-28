/**
 * The sorting pile in the app (stories SP2 to SP8): opens Sort from the desk, reads which words wait in the open
 * book, starts a sort, saves what each step decides at once (so the page shows it, SP8), and keeps a sort that was
 * closed half done so that the start screen can offer "Carry on". The rules of a sort are in pile/pile.ts.
 */
import { signal } from '@preact/signals';
import { keptSetting } from '../kept-setting';
import { bulkMarksOf, metIn } from '../diary/sittings';
import { readSessionSize, type SessionSize } from '../practice/settings';
import { readStored, writeStored } from '../storage';
import { UNKNOWN, type Book, type Level } from '../types';
import { readBook } from '../vocab/book-scan';
import { findOccurrences, type Occurrence } from '../vocab/occurrences';
import { isNotForMe, notForMe, setNotForMe } from '../vocab/not-for-me';
import { putBack, vocabulary } from '../vocab/vocabulary';
import { answer, carriedOn, cutOut, roundTake, undo, sourcesWithWords, stretchCounts, stretchOf, writtenAs, type Before, type PlaceSample, type Candidate, type Outcome, type PileFacts, type Sort, type SortItem, type SourceId } from '../pile/pile';
import { countsAround, type PilePlace } from '../pile/scan';
import { storedSort, type StoredSort } from '../pile/stored-sort';
import { charsPerPage } from './chapter-place';
import { levelForms } from '../vocab/level-forms';
import { reader } from './book-reader';
import { blockOf, NOT_TEXT } from '../text/blocks';
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import { isVocabularySpan } from '../reader/highlighter';
import { addName, isNameKey, removeName } from './corrections';
import { bookIdOf, sittings } from './diary';
import { language, languagePackLoading, levels, modal, bookSplitting } from './state';
import { waitingMarks, type QuickMark } from '../vocab/quick-marks';
import { PLACE_NAMES } from './place-names';

const SORT_KEY = 'hilight-sort';
export const SORT_SIZE_KEY = 'hilight-sort-size';

/** How many words a sort takes: 5, 12 or 20, as in Practice, 5 unless the reader chose otherwise (Ane, 10 Dec). */
export const sortSize = keptSetting<SessionSize>(SORT_SIZE_KEY, { read: readSessionSize, write: String });

/** Read before the sort itself, which is written down in this version's way as soon as it is read. */
const unsavedAnswers = readSort(readStored(SORT_KEY)).unsaved;

/**
 * The sort under way, or the one closed half done; null when there is none. A sort closed or finished in another tab is
 * this tab's too (it offered to carry on with one already finished there), but never in place of the one on screen.
 */
export const sort = keptSetting<Sort | null>(SORT_KEY, {
  read: (stored) => readSort(stored).sort,
  write: (value) => (value ? JSON.stringify(value) : ''),
  followsTabs: () => modal.peek() !== 'sort',
});

/** Only these words (one sitting's, from the diary, story SP10) while Sort is open; null for every word. */
export const sortOnly = signal<ReadonlySet<string> | null>(null);
/** The name of that sitting, as the diary heads it ("Friday 4 December, evening"), for the start screen. */
export const sortSitting = signal<string | null>(null);

function readSort(stored: string | null): StoredSort {
  try {
    return storedSort(JSON.parse(stored || 'null'));
  } catch {
    return storedSort(null);
  }
}

/**
 * Run `open` now, or once the shown language's pack is ready: words sorted before it has split them would be the
 * wrong words (see languagePackLoading). A pack that fails stops the wait too; Sort then works with the rougher split.
 */
function whenWordsReady(open: () => void): void {
  if (!languagePackLoading.peek()) return open();
  const stop = languagePackLoading.subscribe((loading) => {
    if (loading) return;
    queueMicrotask(() => stop());
    open();
  });
}

/** Open Sort (the desk's tray), at its start screen, or at the sort closed half done; with `only`, one sitting's words. */
export function openSort(only: ReadonlySet<string> | null = null, sitting: string | null = null, note: string | null = null): void {
  whenWordsReady(() => showSort(only, sitting, note));
}

/** What Sort's start says the words are, when opened with only some (Vocabulary's "Sort this book's unknown words"). */
export const sortOnlyNote = signal<string | null>(null);

function showSort(only: ReadonlySet<string> | null, sitting: string | null, note: string | null = null): void {
  sortStraight.value = false;
  sortOnly.value = only;
  sortSitting.value = only ? sitting : null;
  sortOnlyNote.value = only ? note : null;
  modal.value = 'sort';
}

/** A round from a chapter's (or a tale's) Mark the rest (SF5): the round's end offers to mark the rest there too (study R3). */
export interface RoundAtEnd {
  /** The chapter (true) or the tale's index, as markChapterKnown takes it. */
  part: true | number;
  /** "in this chapter", "in Una donnina". */
  where: string;
}
export const roundAtEnd = signal<RoundAtEnd | null>(null);

/** The reader's own "Go on to …" under the chapter, when it shows one (null at a tale's or the book's end). */
export function goOnHere(): string | null {
  const root = (reader.firstWordOnScreen()?.getRootNode() ?? document) as ParentNode;
  const button = root.querySelector<HTMLElement>('.hl-end-banner') ?? document.querySelector<HTMLElement>('.hl-end-banner');
  if (!button || button.closest('[hidden]')) return null;
  return button.textContent?.trim() || null;
}

/** Go on to the next chapter from a round's end (study R3): Sort closes as Start reading closes it. */
export function goOnFromRound(): void {
  startReading();
  void reader.nextSection();
}

/** Sort was opened straight into a round of "Before you read", with no start screen (SF4, SF5). */
export const sortStraight = signal(false);

/**
 * Open Sort straight into a round of "Before you read" (SF4 from before page one, SF5 from a chapter end with that
 * chapter's words). A sort closed half done is dropped: the reader asked for a new one.
 */
export function sortBeforeReading(only: ReadonlySet<string> | null = null, atEnd: RoundAtEnd | null = null): void {
  whenWordsReady(() => sortStraightAway(only, atEnd));
}

function sortStraightAway(only: ReadonlySet<string> | null, atEnd: RoundAtEnd | null): void {
  sort.value = null;
  sortOnly.value = only;
  roundAtEnd.value = atEnd;
  sortSitting.value = null;
  sortStraight.value = true;
  modal.value = 'sort';
}

/** The words sorted in earlier rounds since Sort was opened (story RK6): a round's end says the total, then the round's own. */
export const sortedEarlier = signal(0);

/** Close Sort. A sort left half done is kept for Carry on; one at its end is over. The total starts again. */
export function closeSort(): void {
  sortedEarlier.value = 0;
  if (sort.peek()?.step === 'end') sort.value = null;
  if (modal.peek() === 'sort') modal.value = null;
  sortStraight.value = false;
  roundAtEnd.value = null;
}

/**
 * HiLight was updated in the middle of a sort whose answers the earlier version had not saved yet (stored-sort.ts): they
 * are saved at the start of the new version.
 */
export async function saveAnswersFromEarlierVersion(): Promise<void> {
  if (!unsavedAnswers) return;
  await vocabulary.load(unsavedAnswers.language);
  await saveOutcomes(unsavedAnswers.language, unsavedAnswers.outcomes);
}

/** Start reading, from a round's end (SF2): Sort closes and the offer before page one goes (SF4). */
export const readingStarted = signal(0);
export function startReading(): void {
  closeSort();
  readingStarted.value++;
}

/** Go on with the sort closed half done. */
export function carryOn(): void {
  const left = sort.peek();
  if (left) sort.value = carriedOn(left, (word) => outcomeNow(left.language, word), (word) => beforeOf(left.language, word));
}

/** The word on the card gets its answer, saved at once, and the next word comes. */
export function answerWord(given: Outcome): void {
  answerWith(given, (current, before) => answer(current, given, before));
}

/** The word on the card is no word: it is ignored, and called Not a word. */
export function cutWordOut(): void {
  answerWith('skip', cutOut);
}

/** The word on the card stays as it is, still waiting for the reader to choose a level. */
export function leaveWord(): void {
  const current = sort.peek();
  const word = current?.items[current.at]?.word;
  if (current && word !== undefined) sort.value = answer(current, outcomeNow(current.language, word), beforeOf(current.language, word));
}

function answerWith(outcome: Outcome, next: (current: Sort, before: Before) => Sort): void {
  const current = sort.peek();
  const word = current?.items[current.at]?.word;
  if (!current || word === undefined) return;
  sort.value = next(current, beforeOf(current.language, word));
  void saveOutcomes(current.language, { [word]: outcome });
}

/** One word back: its answer is taken back, and it is asked again. */
export function undoAnswer(): void {
  const current = sort.peek();
  const back = current && undo(current);
  if (!back) return;
  sort.value = back.sort;
  void restoreWords(current.language, current.before, [back.word]);
}

/** The sort closed half done in the open book, which the start screen offers to carry on. */
export function draftHere(): Sort | null {
  const kept = sort.value;
  const book = reader.book.value;
  if (!kept || !book || kept.step === 'end' || kept.language !== language.value || kept.book !== bookIdOf(book)) return null;
  return kept;
}

// ─── What waits ──────────────────────────────────────────────────────

/** Where the reader is in the open book, and the characters on one of their pages (for the next pages, as the warm-up's). */
function readerPlace(): PilePlace {
  return { sectionIndex: reader.sectionIndex.peek(), fraction: reader.position().scrollFraction, pageChars: charsPerPage() };
}

/**
 * How many words a round of "Before you read" takes in the open book now (roundTake), the number the setup page offers
 * ("Sort 14 common words" when only 14 are left unknown); null without a book.
 */
export async function beforeRoundTake(): Promise<number | null> {
  const pile = await readPile();
  if (!pile) return null;
  const before = pile.find((source) => source.id === 'before');
  return before ? roundTake(before, sortSize.peek()) : 0;
}

/** The open book's waiting words, by source; null without a book. */
export async function readPile(): Promise<{ id: SourceId; words: Candidate[] }[] | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const lang = language.peek();
  const id = bookIdOf(book);
  const { sections } = await readBook({ book, language: lang, splitting: bookSplitting.peek() });
  const records = metIn(sittings.peek(), lang, id);
  const place = readerPlace();
  const outside = notForMe(lang);
  const facts: PileFacts = {
    counts: countsAround(sections, place),
    family: (word) => levelForms.formOf(lang, word),
    early: atTheStart(book, place),
    looked: (word) => records.get(word)?.looked ?? 0,
    level: (word) => vocabulary.level(lang, word),
    // Read once for the whole book, not from storage for each of its words.
    outside: (word) => isNameKey(lang, word) || outside.has(word),
    marked: bulkMarksOf(sittings.peek(), lang, id).flatMap(({ mark }) => mark.words),
    ...(sortOnly.peek() && { only: sortOnly.peek()! }),
    sorted: sortedIn(lang),
    tapped: tappedIn(lang, id).map((mark) => mark.word),
  };
  return sourcesWithWords(facts);
}

/** More levels than this and the words a tap marked wait for their own level (QM5, QM6): with three, nothing is left to give. */
export const LEVELS_TO_GIVE_ABOVE = 3;

/**
 * The words of a book a tap marked, still at the level the tap gave, in the order they were met (QM4); none when
 * the reader has three levels or fewer.
 */
export function tappedIn(lang: string, book: string): QuickMark[] {
  if (levels.peek().length <= LEVELS_TO_GIVE_ABOVE) return [];
  return waitingMarks(lang, (word) => vocabulary.level(lang, word))
    .filter((mark) => mark.book === book)
    .sort((a, b) => a.section - b.section || a.at - b.at);
}

/** What Sort's title says: "Set levels" while it gives levels to words a tap marked (QM5, QM6). */
export const sortTitle = signal<string>(PLACE_NAMES.sort);

/** Under this share of the book read, the reader is at its start (SF1). */
const START_SHARE = 0.05;

/** The reader is in the book's first chapter, or has read under 5% of it: "Before you read" leads the sources (SF1). */
function atTheStart(book: Book, place: PilePlace): boolean {
  const progress = reader.progress.peek();
  if (progress !== null && progress < START_SHARE) return true;
  const first = book.toc.find((item) => item.location)?.location?.sectionIndex;
  return first !== undefined && place.sectionIndex <= first;
}

/**
 * The words a tap marked as a sort's items (QM5, QM6): each with the sentence it was tapped in, when one was noted,
 * in place of the one the book search finds.
 */
export async function tappedItems(book: Book, lang: string, words: readonly Candidate[]): Promise<SortItem[]> {
  const noted = new Map(waitingMarks(lang, (word) => vocabulary.level(lang, word)).map((mark) => [mark.word, mark.sentence]));
  return (await itemsFor(book, lang, words)).map((item) => ({ ...item, sentence: noted.get(item.word) || item.sentence }));
}

/**
 * The word a card is headed with when it is not the word as printed: its dictionary form, which is where the level
 * goes (Ane, 8 Dec: Sort asked about "miró" and saved the answer on "mirar"). The sentence keeps the printed form.
 * Undefined when the app knows no dictionary form for the word.
 */
export function cardHeading(lang: string, word: string): string | undefined {
  const form = vocabulary.levelWord(lang, word);
  return form !== word ? form : undefined;
}

/**
 * The items of a round read ahead, while the start screen is shown (surprise probe, 10 Dec): reading the whole book
 * for each word's sentences took 2 to 4 s on a slowed phone, with nothing on screen changing after "Sort 6 words" (now 5) was
 * pressed. The start screen asks for the round it offers (readAhead); the press takes it (itemsSoon), read by then or
 * on its way. Only the last round asked for is kept, and only for its book, language and words.
 */
let ahead: { key: string; items: Promise<SortItem[]> } | null = null;

const aheadKey = (book: Book, lang: string, words: readonly Candidate[]) => `${bookIdOf(book)}\n${lang}\n${words.map((w) => w.word).join('\n')}`;

/** Start reading a round's items now, for a press to come. */
export function readAhead(book: Book, lang: string, words: readonly Candidate[]): void {
  if (words.length === 0) return;
  const key = aheadKey(book, lang, words);
  if (ahead?.key === key) return;
  const items = itemsFor(book, lang, words);
  // A read that fails is read again on the press.
  items.catch(() => {
    if (ahead?.items === items) ahead = null;
  });
  ahead = { key, items };
}

/** A round's items: the ones read ahead for exactly these words, else read now. Taken once. */
export function itemsSoon(book: Book, lang: string, words: readonly Candidate[]): Promise<SortItem[]> {
  const key = aheadKey(book, lang, words);
  if (ahead?.key === key) {
    const { items } = ahead;
    ahead = null;
    return items;
  }
  return itemsFor(book, lang, words);
}

/** The words of a sort, with each one's sentence and places in the book, read in one pass. */
export async function itemsFor(book: Book, lang: string, words: readonly Candidate[]): Promise<SortItem[]> {
  const wanted = new Set(words.map((w) => w.word));
  const wordOf = (key: string) => {
    if (wanted.has(key)) return key;
    const levelWord = vocabulary.levelWord(lang, key);
    return wanted.has(levelWord) ? levelWord : '';
  };
  // Two words of a sort can share a sentence: each keeps it (the second card had none).
  const { occurrences, sectionStarts } = await findOccurrences({ book, language: lang, splitting: bookSplitting.peek() }, (key) => wordOf(key) !== '', undefined, wordOf);
  const place = readerPlace();
  const start = sectionStarts[place.sectionIndex] ?? 0;
  const readTo = start + place.fraction * ((sectionStarts[place.sectionIndex + 1] ?? 1) - start);
  const occurrencesOf = byWordStoodFor(occurrences, lang);
  return words.map((candidate) => {
    const mine = occurrencesOf.get(candidate.word) ?? [];
    const read = mine.filter((o) => o.at <= readTo);
    const capital = writtenAs(candidate.word, mine.map((o) => o.sentence));
    // A word shown in lower case (rosa) takes a sentence where it is printed so, not one where it is a name (doña Rosa).
    const fitting = (list: Occurrence[]) => (capital ? list : list.filter((o) => !o.capital));
    const lastRead = fitting(read).at(-1) ?? fitting(mine)[0] ?? read.at(-1) ?? mine[0];
    // The card's counts come from the same places as its strip, so the line and the dots agree.
    const counted = mine.length > 0 ? { met: read.length, ahead: mine.length - read.length } : {};
    const shown = capital ?? cardHeading(lang, candidate.word);
    return {
      ...candidate,
      ...counted,
      sentence: lastRead?.sentence ?? null,
      stretches: stretchCounts(mine.map((o) => o.at)),
      readTo,
      ...(lastRead && { at: lastRead.at, samples: samplesOf(fitting(mine).length > 0 ? fitting(mine) : mine, lastRead) }),
      ...(shown && { shown }),
    };
  });
}

/**
 * The occurrences of each word they stand for (vocab/stands-for.ts), in reading order: the word as the text keys it, and the saved word whose level
 * it shows. Asked once for each different word of the text: a common word comes thousands of times in a long book.
 */
function byWordStoodFor(occurrences: readonly Occurrence[], lang: string): Map<string, Occurrence[]> {
  const grouped = new Map<string, Occurrence[]>();
  const stoodFor = new Map<string, Occurrence[][]>();
  const listOf = (word: string) => grouped.get(word) ?? grouped.set(word, []).get(word)!;
  const listsOf = (key: string) => [...new Set([key, vocabulary.levelWord(lang, key)])].map(listOf);
  for (const occurrence of occurrences) {
    const lists = stoodFor.get(occurrence.word) ?? stoodFor.set(occurrence.word, listsOf(occurrence.word)).get(occurrence.word)!;
    for (const list of lists) list.push(occurrence);
  }
  return grouped;
}

/** One sentence for each stretch of the bar the word is met in; in the stretch of the card's own sentence, that one. */
export function samplesOf(occurrences: readonly Pick<Occurrence, 'at' | 'sentence'>[], own: Pick<Occurrence, 'at' | 'sentence'>): PlaceSample[] {
  const byStretch = new Map<number, PlaceSample>();
  for (const { at, sentence } of occurrences) if (!byStretch.has(stretchOf(at))) byStretch.set(stretchOf(at), { at, sentence });
  byStretch.set(stretchOf(own.at), { at: own.at, sentence: own.sentence });
  return [...byStretch.entries()].sort(([a], [b]) => a - b).map(([, sample]) => sample);
}

/** The next page's preview takes at least this many paragraphs, and this many characters, and at most this many paragraphs (SF2). */
const PREVIEW_BLOCKS = 2;
const PREVIEW_CHARS = 320;
const PREVIEW_MAX_BLOCKS = 4;

/** The start of the reader's next page, about two paragraphs from the place on screen, for a round's end (SF2). */
export async function nextPageBlocks(): Promise<PageSegment[][]> {
  const first = reader.firstWordOnScreen();
  const book = reader.book.peek();
  if (!first || !book) return [];
  const root = first.getRootNode() as ParentNode;
  // At a chapter's end (a round from its Mark the rest, SF5), the next page is the next chapter's first.
  const end = root.querySelector('.hl-chapter-end-row');
  const next = reader.sectionIndex.peek() + 1;
  // At the end of the book there is no next page to show.
  const box = end?.getBoundingClientRect();
  // On screen, whichever way the lines run (in vertical text the end is to the left).
  const endInView = box !== undefined && box.width > 0 && box.top < window.innerHeight && box.bottom > 0 && box.left < window.innerWidth && box.right > 0;
  if (endInView) return next < book.sectionCount ? nextSectionBlocks(book, next) : [];
  const blocks: Element[] = [];
  let chars = 0;
  for (const span of root.querySelectorAll<HTMLElement>('[data-word]')) {
    if (blocks.length === 0 && span !== first && !(first.compareDocumentPosition(span) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    if (span.closest('.hl-chapter-end-row')) continue;
    const block = blockOf(span, root as Node);
    if (blocks.at(-1) === block) continue;
    if (blocks.length >= PREVIEW_MAX_BLOCKS || (blocks.length >= PREVIEW_BLOCKS && chars >= PREVIEW_CHARS)) break;
    blocks.push(block);
    chars += block.textContent?.length ?? 0;
  }
  return blocks.map(segmentsOf);
}

/** The first paragraphs of a chapter not on the page, split as the tokenizer splits them. */
async function nextSectionBlocks(book: Book, index: number): Promise<PageSegment[][]> {
  const lang = language.peek();
  const texts = (await book.textBlocks(index).catch(() => [] as string[])).map((t) => t.trim()).filter(Boolean);
  const out: PageSegment[][] = [];
  let chars = 0;
  for (const text of texts) {
    if (out.length >= PREVIEW_MAX_BLOCKS || (out.length >= PREVIEW_BLOCKS && chars >= PREVIEW_CHARS)) break;
    out.push(tokenizeBlock(text, lang).map((token) => (isVocabulary(token) ? { text: token.text, word: wordKey(token, lang) } : { text: token.text })));
    chars += text.length;
  }
  return out;
}

/** A piece of a block's text: a word as the reader split it (its key), or what lies between words. */
export interface PageSegment {
  text: string;
  word?: string;
}

/** A block's text as the page shows it, its words as the reader split them (so Chinese and Japanese too, SF7). */
function segmentsOf(block: Element): PageSegment[] {
  const out: (PageSegment & { span: Element | null })[] = [];
  const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest(NOT_TEXT)) continue;
    const span = parent.closest<HTMLElement>('[data-word]');
    const word = span && isVocabularySpan(span) ? span.dataset.word : undefined;
    const last = out.at(-1);
    // A word cut by markup is one piece.
    if (word && last?.word === word && last.span === span) last.text += node.textContent ?? '';
    else out.push({ text: node.textContent ?? '', ...(word && { word }), span });
  }
  return out.map(({ text, word }) => ({ text, ...(word && { word }) }));
}

// ─── Saving ──────────────────────────────────────────────────────────

/** Where a word is now: Not for me, a name, or its level. */
export function outcomeNow(lang: string, word: string): Outcome {
  if (isNotForMe(lang, word)) return 'skip';
  if (isNameKey(lang, word)) return 'name';
  return { level: vocabulary.level(lang, word) };
}

/** What a word is now: its level, and whether it is a name or Not for me. */
export function beforeOf(lang: string, word: string): Before {
  const level = vocabulary.level(lang, word);
  const changed = level === 0 ? undefined : vocabulary.changedAt(lang, vocabulary.levelWord(lang, word));
  return { level, ...(changed !== undefined && { changed }), name: isNameKey(lang, word), skip: isNotForMe(lang, word) };
}

// ─── Sorted by hand ──────────────────────────────────────────────────

export const SORTED_KEY = 'hilight-sorted';
/** At most this many words per language are remembered as sorted by hand. */
const MAX_SORTED = 5000;

function sortedWords(): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(readStored(SORTED_KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

/** The words a sort gave an outcome by hand, in this language. */
export function sortedIn(lang: string): ReadonlySet<string> {
  const words = sortedWords()[lang];
  return new Set(Array.isArray(words) ? words.filter((w) => typeof w === 'string') : []);
}

function noteSorted(lang: string, words: readonly string[], sorted: boolean): void {
  const all = sortedWords();
  const now = new Set(Array.isArray(all[lang]) ? all[lang] : []);
  for (const word of words) {
    now.delete(word);
    if (sorted) now.add(word);
  }
  all[lang] = [...now].slice(-MAX_SORTED);
  writeStored(SORTED_KEY, JSON.stringify(all));
}

/** Words sorted by hand from a backup, by language; undefined when none is left. */
export function cleanSorted(value: unknown): Record<string, string[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const kept = Object.entries(value)
    .map(([lang, words]): [string, string[]] => [lang, Array.isArray(words) ? words.filter((w): w is string => typeof w === 'string' && w !== '').slice(-MAX_SORTED) : []])
    .filter(([, words]) => words.length > 0);
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** Restored words join this device's: a word sorted by hand on either device counts as sorted. */
export function mergeSorted(restored: Record<string, string[]>): void {
  for (const [lang, words] of Object.entries(restored)) noteSorted(lang, words, true);
}

/** Save where each word ends up. Levels go in one change, without an undo toast: the sort has its own Undo. */
export async function saveOutcomes(lang: string, outcomes: Record<string, Outcome>): Promise<void> {
  const entries = Object.entries(outcomes);
  const levels = entries.map(([word, outcome]) => ({ word, level: typeof outcome === 'object' ? outcome.level : UNKNOWN }));
  const named = entries.filter(([, o]) => o === 'name').map(([w]) => w);
  const skipped = entries.filter(([, o]) => o === 'skip').map(([w]) => w);
  for (const [word] of entries) if (!named.includes(word)) removeName(lang, word, word, { quiet: true });
  for (const word of named) addName(lang, word, word, { quiet: true });
  setNotForMe(lang, entries.map(([w]) => w).filter((w) => !skipped.includes(w)), false);
  setNotForMe(lang, skipped, true);
  noteSorted(lang, entries.map(([w]) => w), true);
  // Under the word's own key, as level() reads it: a form the tables know goes to its dictionary form (niños, niño).
  await vocabulary.set(lang, levels);
}

/** Put words back as they were before the sort. */
export async function restoreWords(lang: string, before: Record<string, Before>, words: readonly string[]): Promise<void> {
  const levels: { word: string; level: Level; changed?: number }[] = [];
  for (const word of words) {
    const was = before[word];
    if (!was) continue;
    if (was.name) addName(lang, word, word, { quiet: true });
    else removeName(lang, word, word, { quiet: true });
    setNotForMe(lang, [word], was.skip);
    levels.push({ word, level: was.level, ...(was.changed !== undefined && { changed: was.changed }) });
  }
  noteSorted(lang, words, false);
  // Level and date as they were: an undo is not a change the reader made today.
  await putBack(vocabulary, lang, levels, { byWord: true });
}
