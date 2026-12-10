/**
 * The example sentence a practice card shows under its word. A saved word is
 * often a dictionary form ("comer") while the text prints another form
 * ("comí"), so every place a sentence can come from is searched for the word
 * and for the forms that show its level, in this order:
 *
 * 1. the sentences where the word or one of its forms was last looked up
 *    (src/app/encounters.ts), the newest first: the sentence where the reader
 *    met and marked the word wins (R22, Ruth);
 * 2. the section of the book open now;
 * 3. the book open now, read once per book and language, up to the section
 *    open now, the nearest first; only when the word is not there, a warm-up's
 *    pages; never a sentence from further on, which the reader has not read
 *    and which may give the story away (Ane, 10 Dec).
 *
 * None is an entry of the book's glossary or index, nor a sentence where the
 * word is only part of a name ("Nick Casi Decapitado" for casi), and a long
 * sentence is cut to the stretch around the word (clipAroundWord), so that the
 * card's definition and answer stay in view.
 */
import type { Book } from '../types';
import { clipAroundWord, isGoodExample, onlyInNames } from '../text/examples';
import { examplesBySection, type SectionExample } from '../vocab/book-scan';
import { levelForms } from '../vocab/level-forms';
import { standsFor } from '../vocab/stands-for';
import { reader } from './actions';
import { lastEncounter } from './encounters';
import { exampleAround } from './sentence';

/**
 * The sentence for a card: found at once when it can be, else by reading the open book up to the section open now,
 * then up to section `warmUpTo` (the pages a warm-up is for), when given. Null when none is found.
 */
export function cardSentence(word: string, language: string, signal: AbortSignal, warmUpTo?: number): string | null | Promise<string | null> {
  const isWord = (key: string) => standsFor(key, word, language);
  const clip = (sentence: string | null) => sentence && clipAroundWord(sentence, language, isWord);
  const now = encounterSentence(word, language, isWord) ?? sectionSentence(word, language, isWord);
  return now !== null ? clip(now) : bookSentence(word, language, signal, [reader.sectionIndex.peek(), ...(warmUpTo === undefined ? [] : [warmUpTo])]).then(clip);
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

/** The newest sentence where the word or one of its forms was looked up, or null. */
function encounterSentence(word: string, language: string, isWord: (key: string) => boolean): string | null {
  const encounters = [word, ...levelForms.formsOf(language, word)]
    .map((form) => lastEncounter(language, form))
    .filter((encounter) => encounter !== null);
  encounters.sort((a, b) => b.at - a.at);
  // One saved before R22 may be a page of the book's glossary, taken then as one sentence.
  return encounters.find((encounter) => isGoodExample(encounter.sentence, language) && !onlyInNames(encounter.sentence, language, isWord))?.sentence ?? null;
}

/** Per book and language: each word key's first example sentence in each section. */
const bookExamples = new WeakMap<Book, Map<string, Promise<Map<string, SectionExample[]>>>>();

/**
 * A sentence of the open book with the word or one of its forms, from the first of `limits` that has one: from that
 * section or before it, the nearest first. Null when there is none (no book open, or the word not met yet).
 */
async function bookSentence(word: string, language: string, signal: AbortSignal, limits: readonly number[]): Promise<string | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const examples = await examplesOf(book, language);
  if (signal.aborted) return null;
  for (const upTo of limits) {
    const found = sentenceUpTo(examples, word, language, upTo);
    if (found !== null) return found;
  }
  return null;
}

/** The word's sentence (or a form's) from section `upTo` or before it, the nearest first; its own before a form's. */
function sentenceUpTo(examples: Map<string, SectionExample[]>, word: string, language: string, upTo: number): string | null {
  const own = lastUpTo(examples.get(word) ?? [], upTo);
  if (own) return own.sentence;
  let nearest: SectionExample | null = null;
  for (const [key, found] of examples) {
    if (!standsFor(key, word, language)) continue;
    const example = lastUpTo(found, upTo);
    if (example && (!nearest || example.section > nearest.section)) nearest = example;
  }
  return nearest?.sentence ?? null;
}

/** The last of a word's examples (in reading order) in section `upTo` or before it. */
function lastUpTo(found: readonly SectionExample[], upTo: number): SectionExample | null {
  for (let i = found.length - 1; i >= 0; i--) if (found[i]!.section <= upTo) return found[i]!;
  return null;
}

function examplesOf(book: Book, language: string): Promise<Map<string, SectionExample[]>> {
  let byLanguage = bookExamples.get(book);
  if (!byLanguage) bookExamples.set(book, (byLanguage = new Map()));
  let examples = byLanguage.get(language);
  if (!examples) byLanguage.set(language, (examples = examplesBySection(book, language)));
  return examples;
}

/** The words of the open book, as word keys spell them (lower case); none when no book is open. For Choose's options (story CH3). */
export async function bookWords(language: string): Promise<string[]> {
  const book = reader.book.peek();
  return book ? [...(await examplesOf(book, language)).keys()] : [];
}
