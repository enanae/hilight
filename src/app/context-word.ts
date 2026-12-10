/**
 * The word in focus follows the definition the word panel shows for it here (Ane, 10 Dec: "the level should follow the
 * chosen definition for that context ... at least when the word is in focus"). A spelling's level belongs to one word
 * across the book, its usual dictionary form (src/forms/usual.ts); but where the panel's sentence or the reader's pick
 * shows the meanings of another dictionary form of it ("vino" read as "came", a form of venir), the word in focus wears
 * that form's level, and a level set on it goes to that form, but only while the spelling has no mark of its own: a
 * spelling the reader has marked always shows and sets its own mark. The span says so with data-follows while the panel is on
 * it; when the panel leaves it, it shows its usual word's level again.
 */
import { signal } from '@preact/signals';
import { spellingKeyOf } from '../text/word-key';
import { vocabulary } from '../vocab/vocabulary';
import { forms } from '../phrases/forms';
import type { Level } from '../types';

/** The span in focus and the word its level follows there, while that is not the span's usual word. */
export const followedHere = signal<{ span: HTMLElement; word: string } | null>(null);

/** The word a span's level shows and sets: the one the panel chose for it here, else its own. */
export function levelWordOf(span: HTMLElement): string | undefined {
  return span.dataset.follows ?? span.dataset.word;
}

/** The level the panel shows for a word: the one its word in focus follows here, else the word's own. */
export function levelHere(language: string, word: string): Level {
  const here = followedHere.value;
  return vocabulary.level(language, here && here.span.dataset.word === word ? here.word : word);
}

/** Paint the span with the level of the word it follows now. */
export function paintFollowed(language: string, span: HTMLElement): void {
  const word = levelWordOf(span);
  if (word) span.dataset.level = String(vocabulary.level(language, word));
}

/**
 * Make the span in focus follow `chosen` (a dictionary form the panel's meaning belongs to), or its usual word when
 * `chosen` is null or is that word. Only a dictionary form of its own can be followed: a level is stored on one.
 */
export function followHere(language: string, span: HTMLElement | null, chosen: string | null): void {
  const earlier = followedHere.peek();
  const usual = span?.dataset.word ? vocabulary.levelWord(language, span.dataset.word) : undefined;
  const key = chosen === null ? undefined : spellingKeyOf(chosen, language);
  const word = key === undefined ? undefined : vocabulary.levelWord(language, key);
  // A spelling the reader has marked keeps its own mark in focus too: the panel's sense never shows another word's
  // level on it, nor sends a level there (Ane, 10 Dec: "fuera", marked Almost, read as Known "ser" and so looked Known).
  const own = usual !== undefined && vocabulary.level(language, usual) !== 0;
  const follows = span && usual !== undefined && !own && word !== undefined && word !== usual && word === key ? word : undefined;
  if (earlier && (earlier.span !== span || follows === undefined)) {
    delete earlier.span.dataset.follows;
    paintFollowed(language, earlier.span);
  }
  if (!span || follows === undefined) {
    if (earlier) followedHere.value = null;
    return;
  }
  span.dataset.follows = follows;
  paintFollowed(language, span);
  if (earlier?.span !== span || earlier.word !== follows) followedHere.value = { span, word: follows };
}

/**
 * A level set on the span in focus while it follows another word here tells how the reader reads this spelling: it
 * keeps following that word once the panel leaves it, everywhere in the book and after a reload (forms.readAs), so the
 * mark stays on it. Before (Ane, 10 Dec), "aguanta", whose table lists a rare noun of its own first, wore aguantar's
 * level only while in focus, and lost its new mark the moment Next word moved on. A spelling whose own word has a
 * level keeps its own: the reader has read it as that word before.
 */
export function keepReadingOf(language: string, span: HTMLElement | null): void {
  const follows = span?.dataset.follows;
  const word = span?.dataset.word;
  if (!follows || !word || vocabulary.level(language, word) !== 0) return;
  forms.readAs(language, word, follows);
}
