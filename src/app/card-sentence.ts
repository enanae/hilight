/**
 * The example sentence a practice card shows under its word. A saved word is
 * often a dictionary form ("comer") while the text prints another form
 * ("comí"), so every place a sentence can come from is searched for the word
 * and for the forms that show its level, in this order:
 *
 * 1. the sentences where the word or one of its forms was last looked up
 *    (src/app/encounters.ts), the newest first: the sentence where the reader
 *    met and marked the word wins (R22, Ruth). One from the open book counts
 *    only when it is on pages read (pagesRead): a word looked up
 *    further on, before going back, would give the story away (Ane, 11 Dec: a
 *    warm-up after story 2 showed a sentence from story 6). One kept before its
 *    section was (11 Dec) is not taken from the open book, whose read pages
 *    give a sentence anyway;
 * 2. the section of the book open now;
 * 3. the pages read of the book open now (vocab/word-examples.ts), the nearest first; only when the word is not there, a warm-up's
 *    pages; never a sentence from further on, which the reader has not read
 *    and which may give the story away (Ane, 10 Dec).
 *
 * None is an entry of the book's glossary or index, unless the story has the
 * word nowhere. As a last resort, when
 * there is no other, a sentence is taken where the word is only part of a name
 * ("Nick Casi Decapitado" for casi; Ane, 10 Dec: "el Apagador" always has a
 * capital, and the card said the book had no sentence with apagador), or one
 * of only two words ("Estoy cantando."), looked-up first, then from the book. A word
 * in no sentence at all is shown in the line it stands in, such as a heading
 * (Ane, 27 Dec: "المستوى 1"), looked-up first, then from the book. A long
 * sentence is cut to the stretch around the word (clipAroundWord), so that the
 * card's definition and answer stay in view.
 */
import type { Book } from '../types';
import { clipAroundWord, exampleQuality, isGoodExample, onlyInNames } from '../text/examples';
import { printedOnlyAsName } from '../text/book-names';
import { readBook } from '../vocab/book-scan';
import { examplesInBook, type FormExamples, type SectionExample, type WordExamples } from '../vocab/word-examples';
import { levelForms } from '../vocab/level-forms';
import { standsFor } from '../vocab/stands-for';
import { reader } from './book-reader';
import { readingOf } from './book-reading';
import { sectionsReadToTheEnd } from './contents';
import { lastEncounter, type Encounter } from './encounters';
import { exampleAround } from './sentence';
import { sortedIn } from './sort';
import { bookSplitting } from './state';
import { isListLike, tokenize, wordKey } from '../text/tokenizer';
import type { FormMet } from '../practice/form-rotation';

/** How good a sentence is looked for: a whole one, one of the last resort, or the line the word stands in (word-examples.ts). */
type Kind = 'examples' | 'lastResort' | 'lines';

/** Some sections of the open book, by their number. */
type Pages = (section: number) => boolean;

/**
 * The pages of the open book the reader has read, the first to look in first: up to the section open now, then the
 * chapters further on that were read to their end. The one answer to what "the chapters you have read" are on a card: a
 * reader who had gone back to an earlier story was told that a word of the story just read was in none of them (heuristic
 * walkthrough, 28 Dec 2026).
 */
function pagesRead(): Pages[] {
  const now = reader.sectionIndex.peek();
  const book = reader.book.peek();
  const toTheEnd = book ? sectionsReadToTheEnd(book, new Set(readingOf(book).read)) : new Set<number>();
  return [(section) => section <= now, (section) => toTheEnd.has(section)];
}

/** The pages read, then, for a warm-up, those up to the section it is for. */
function pagesToLookIn(warmUpTo?: number): Pages[] {
  return warmUpTo === undefined ? pagesRead() : [...pagesRead(), (section) => section <= warmUpTo];
}

/**
 * The sentence for a card: found at once when it can be, else by reading the pages read of the open book, then up to
 * section `warmUpTo` (the pages a warm-up is for), when given. Null when none is found.
 */
export function cardSentence(word: string, language: string, signal: AbortSignal, warmUpTo?: number): string | null | Promise<string | null> {
  const isWord = (key: string) => standsFor(key, word, language);
  const clip = (sentence: string | null) => sentence && clipAroundWord(sentence, language, isWord);
  const now = encounterSentence(word, language, isWord, 'examples') ?? sectionSentence(word, language, isWord);
  if (now !== null) return clip(now);
  const places = pagesToLookIn(warmUpTo);
  const inBook = (kind: Kind) => bookSentence(word, language, signal, places, kind);
  const lookedUpOrInBook = (kind: Kind) => encounterSentence(word, language, isWord, kind) ?? inBook(kind);
  return inBook('examples')
    .then((found) => found ?? lookedUpOrInBook('lastResort'))
    .then((found) => found ?? lookedUpOrInBook('lines'))
    .then(clip);
}

/** A sentence with the word from the open book's shown section, or null. */
function sectionSentence(word: string, language: string, isWord: (key: string) => boolean): string | null {
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  const spans = root?.querySelectorAll<HTMLElement>('.hl-word') ?? [];
  for (const span of spans) {
    if (span.dataset.word === undefined || !standsFor(span.dataset.word, word, language)) continue;
    const sentence = exampleAround(span, language);
    if (sentence && !onlyInNames(sentence, language, isWord)) return sentence;
  }
  return null;
}

/** The newest sentence on pages read where the word or one of its forms was looked up, or null. */
function encounterSentence(word: string, language: string, isWord: (key: string) => boolean, kind: Kind): string | null {
  const encounters = [word, ...levelForms.formsOf(language, word)]
    .map((form) => lastEncounter(language, form))
    .filter((encounter): encounter is Encounter => encounter !== null && onPagesRead(encounter));
  encounters.sort((a, b) => b.at - a.at);
  const fits: Record<Kind, (sentence: string) => boolean> = {
    examples: (sentence) => isGoodExample(sentence, language) && !onlyInNames(sentence, language, isWord),
    lastResort: (sentence) => exampleQuality(sentence, language) !== null,
    // One saved before R22 may be a page of the book's glossary, taken then as one sentence.
    lines: (sentence) => !isListLike(sentence),
  };
  return encounters.find(({ sentence }) => fits[kind](sentence))?.sentence ?? null;
}

/**
 * Whether a lookup's sentence is on pages the reader has read: one from another book is (it was read to be looked up);
 * one from the open book only when its section is known and among the pages read (pagesRead).
 */
function onPagesRead(encounter: Encounter): boolean {
  const book = reader.book.peek();
  if (!book?.title || encounter.book !== book.title) return true;
  const { section } = encounter;
  return section !== undefined && pagesRead().some((pages) => pages(section));
}

/** Per book, the examples of each word asked about, by language, word splitting and word. */
let wordExamples = new WeakMap<Book, Map<string, Promise<WordExamples>>>();
// Which forms a word has changes as dictionary forms are learned or their table arrives: its examples are found again.
levelForms.subscribe?.(() => (wordExamples = new WeakMap()));

/** The word's examples in the book (vocab/word-examples.ts), found once; not kept while a section could not be read, so that the next card looks again. */
function examplesOf(book: Book, language: string, word: string): Promise<WordExamples> {
  const splitting = bookSplitting.peek();
  const ofBook = wordExamples.get(book) ?? new Map<string, Promise<WordExamples>>();
  wordExamples.set(book, ofBook);
  const key = `${language}\n${splitting}\n${word}`;
  const kept = ofBook.get(key);
  if (kept) return kept;
  const found = examplesInBook({ book, language, splitting }, (form) => standsFor(form, word, language));
  ofBook.set(key, found);
  found.then(({ whole }) => whole || ofBook.delete(key), () => ofBook.delete(key));
  return found;
}

/**
 * A sentence of the open book with the word or one of its forms, from the first of `places` that has one, the nearest
 * first. Null when there is none (no book open, or the word not met yet).
 */
async function bookSentence(word: string, language: string, signal: AbortSignal, places: readonly Pages[], kind: Kind): Promise<string | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const scan = await examplesOf(book, language, word);
  if (signal.aborted) return null;
  for (const pages of places) {
    const found = sentenceIn(scan[kind], word, pages);
    if (found !== null) return found;
  }
  return null;
}

/** The word's sentence (or a form's) from `pages`, the nearest first; its own before a form's. */
function sentenceIn(examples: FormExamples, word: string, pages: Pages): string | null {
  const own = lastIn(examples.get(word) ?? [], pages);
  if (own) return own.sentence;
  let nearest: SectionExample | null = null;
  for (const found of examples.values()) {
    const example = lastIn(found, pages);
    if (example && (!nearest || example.section > nearest.section)) nearest = example;
  }
  return nearest?.sentence ?? null;
}

/** The last of a word's examples (in reading order) in `pages`. */
function lastIn(found: readonly SectionExample[], pages: Pages): SectionExample | null {
  return found.filter((example) => pages(example.section)).at(-1) ?? null;
}

/**
 * The words of the open book, as word keys spell them (lower case), but those it prints only as names; none when no
 * book is open. For Choose's options (story CH3).
 */
export async function bookWords(language: string): Promise<string[]> {
  const book = reader.book.peek();
  if (!book) return [];
  const { words, capitals } = await readBook({ book, language, splitting: bookSplitting.peek() });
  return [...words.keys()].filter((word) => !printedOnlyAsName(capitals, language, word));
}

/**
 * Why a card has no sentence, said under its word instead of nothing (Ane, 10 Dec):
 * - sorted: the reader marked the word in Sort, and the book has it only in chapters not read yet;
 * - ahead:  the book has it only in chapters not read yet (marked some other way);
 * - none:   the open book does not have it at all, not even in a heading (the word may come from another book), said
 *           calmly.
 * Nothing is said when some of the book's chapters could not be read: the word may be in one of them.
 * `later` is the first sentence from the chapters ahead, for the reader to show if they want (it may give the story
 * away, so it is never shown on its own). Null when no book is open: there is nothing to say then.
 */
export interface MissingSentence {
  why: 'sorted' | 'ahead' | 'none';
  later: string | null;
}

export async function missingSentence(word: string, language: string, signal: AbortSignal): Promise<MissingSentence | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const { examples, lastResort, lines, whole } = await examplesOf(book, language, word);
  if (signal.aborted) return null;
  const isWord = (key: string) => standsFor(key, word, language);
  const read = pagesRead();
  const ahead: Pages = (section) => !read.some((pages) => pages(section));
  const later = firstSentenceIn(examples, word, ahead) ?? firstSentenceIn(lastResort, word, ahead) ?? firstSentenceIn(lines, word, ahead);
  if (later === null) return whole ? { why: 'none', later: null } : null;
  const sorted = [...sortedIn(language)].some(isWord);
  return { why: sorted ? 'sorted' : 'ahead', later: clipAroundWord(later, language, isWord) };
}

/** The word's first sentence (or a form's) in `pages`; its own before a form's. */
function firstSentenceIn(examples: FormExamples, word: string, pages: Pages): string | null {
  const own = (examples.get(word) ?? []).find((example) => pages(example.section));
  if (own) return own.sentence;
  let nearest: SectionExample | null = null;
  for (const found of examples.values()) {
    const example = found.find((e) => pages(e.section));
    if (example && (!nearest || example.section < nearest.section)) nearest = example;
  }
  return nearest?.sentence ?? null;
}

/**
 * The forms of the word met in the chapters read, each with its sentence (for Produce's rotating forms,
 * form-rotation.ts): from the open book's scan, each form's nearest sentence on the pages read, else, for a
 * warm-up, on its pages; a form's last looked-up sentence goes before the book's. More recent: a higher `recency`.
 * Empty when no book is open.
 */
export async function formsMet(word: string, language: string, warmUpTo?: number): Promise<FormMet[]> {
  const book = reader.book.peek();
  if (!book) return [];
  const scan = await examplesOf(book, language, word);
  const places = pagesToLookIn(warmUpTo);
  // A word met only in a name (el Apagador), in two-word sentences or in headings still has its forms, from there.
  for (const [examples, pages] of [scan.examples, scan.lastResort, scan.lines].flatMap((found) => places.map((pages) => [found, pages] as const))) {
    const met: FormMet[] = [];
    for (const [form, found] of examples) {
      const example = lastIn(found, pages);
      if (!example) continue;
      const encounter = lastEncounter(language, form);
      const looked = encounter && onPagesRead(encounter) && isGoodExample(encounter.sentence, language) && formIn(encounter.sentence, word, language) === form ? encounter.sentence : null;
      const sentence = looked ?? example.sentence;
      // The card asks for the sentence's first form of the word (use-asked-form.ts): it must be this one.
      if (formIn(sentence, word, language) !== form) continue;
      met.push({ form, sentence: clipAroundWord(sentence, language, (key) => key === form), recency: example.section });
    }
    if (met.length > 0) return met;
  }
  return [];
}

/** The form of the word a sentence has (its first), as a word key spells it; null when it has none. */
export function formIn(sentence: string, word: string, language: string): string | null {
  const token = tokenize(sentence, language).find((t) => t.isWord && standsFor(wordKey(t, language), word, language));
  return token ? wordKey(token, language) : null;
}
