/**
 * The example sentence a practice card shows under its word. A saved word is
 * often a dictionary form ("comer") while the text prints another form
 * ("comí"), so every place a sentence can come from is searched for the word
 * and for the forms that show its level, in this order:
 *
 * 1. the section of the book open now;
 * 2. the sentences where the word or one of its forms was last looked up
 *    (src/app/encounters.ts), the newest first;
 * 3. the whole book open now, read once per book and language.
 */
import type { Book } from '../types';
import { firstExamples } from '../vocab/book-scan';
import { levelForms } from '../vocab/level-forms';
import { standsFor } from '../vocab/stands-for';
import { reader } from './actions';
import { lastEncounter } from './encounters';
import { exampleAround } from './sentence';

/** The sentence for a card: found at once when it can be, else by reading the open book. Null when none is found. */
export function cardSentence(word: string, language: string, signal: AbortSignal): string | null | Promise<string | null> {
  return sectionSentence(word, language) ?? encounterSentence(word, language) ?? bookSentence(word, language, signal);
}

/** A sentence with the word from the open book's shown section, or null. */
function sectionSentence(word: string, language: string): string | null {
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  const spans = root?.querySelectorAll<HTMLElement>('.hl-word') ?? [];
  for (const span of spans) {
    if (span.dataset.word === undefined || !standsFor(span.dataset.word, word, language)) continue;
    const sentence = exampleAround(span, language);
    if (sentence) return sentence;
  }
  return null;
}

/** The newest sentence where the word or one of its forms was looked up, or null. */
function encounterSentence(word: string, language: string): string | null {
  const encounters = [word, ...levelForms.formsOf(language, word)]
    .map((form) => lastEncounter(language, form))
    .filter((encounter) => encounter !== null);
  encounters.sort((a, b) => b.at - a.at);
  return encounters[0]?.sentence ?? null;
}

/** Per book and language: the first example sentence of each word key. */
const bookExamples = new WeakMap<Book, Map<string, Promise<Map<string, string>>>>();

/** The first sentence of the open book with the word or one of its forms, or null (no book open, or none there). */
async function bookSentence(word: string, language: string, signal: AbortSignal): Promise<string | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const examples = await examplesOf(book, language);
  if (signal.aborted) return null;
  const own = examples.get(word);
  if (own !== undefined) return own;
  for (const [key, sentence] of examples) if (standsFor(key, word, language)) return sentence;
  return null;
}

function examplesOf(book: Book, language: string): Promise<Map<string, string>> {
  let byLanguage = bookExamples.get(book);
  if (!byLanguage) bookExamples.set(book, (byLanguage = new Map()));
  let examples = byLanguage.get(language);
  if (!examples) byLanguage.set(language, (examples = firstExamples(book, language)));
  return examples;
}

/** The words of the open book, as word keys spell them (lower case); none when no book is open. For Choose's options (story CH3). */
export async function bookWords(language: string): Promise<string[]> {
  const book = reader.book.peek();
  return book ? [...(await examplesOf(book, language)).keys()] : [];
}
