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
 * 3. the whole book open now, read once per book and language.
 *
 * None is an entry of the book's glossary or index, and a long sentence is cut
 * to the stretch around the word (clipAroundWord), so that the card's
 * definition and answer stay in view.
 */
import type { Book } from '../types';
import { clipAroundWord, isGoodExample } from '../text/examples';
import { firstExamples } from '../vocab/book-scan';
import { levelForms } from '../vocab/level-forms';
import { standsFor } from '../vocab/stands-for';
import { reader } from './actions';
import { lastEncounter } from './encounters';
import { exampleAround } from './sentence';

/** The sentence for a card: found at once when it can be, else by reading the open book. Null when none is found. */
export function cardSentence(word: string, language: string, signal: AbortSignal): string | null | Promise<string | null> {
  const clip = (sentence: string | null) => sentence && clipAroundWord(sentence, language, (key) => standsFor(key, word, language));
  const now = encounterSentence(word, language) ?? sectionSentence(word, language);
  return now !== null ? clip(now) : bookSentence(word, language, signal).then(clip);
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
  // One saved before R22 may be a page of the book's glossary, taken then as one sentence.
  return encounters.find((encounter) => isGoodExample(encounter.sentence, language))?.sentence ?? null;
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
