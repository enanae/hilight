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
import { hasLevelOf } from '../forms/word-pairs';
import { vocabulary } from '../vocab/vocabulary';
import { forms } from '../phrases/forms';
import type { Level } from '../types';

/** The span in focus and the word its level follows there, while that is not the span's usual word. */
export const followedHere = signal<{ span: HTMLElement; word: string } | null>(null);

/** The word a span's level shows and sets: the one the panel chose for it here, else its own. */
export function levelWordOf(span: HTMLElement): string | undefined {
  return span.dataset.follows ?? span.dataset.word;
}

/**
 * The level of the word a spelling follows. When it follows its own word while its level still goes to its usual one
 * ("mata", a shrub, whose level goes to matar until the reader marks the shrub), its own word has none yet.
 */
function levelOf(language: string, spelling: string | undefined, follows: string): Level {
  if (follows === spelling && vocabulary.levelWord(language, spelling) !== spelling) return 0;
  return vocabulary.level(language, follows);
}

/** The level the panel shows for a word: the one its word in focus follows here, else the word's own. */
export function levelHere(language: string, word: string): Level {
  const here = followedHere.value;
  return here && here.span.dataset.word === word ? levelOf(language, word, here.word) : vocabulary.level(language, word);
}

/** Paint the span with the level of the word it follows now. */
export function paintFollowed(language: string, span: HTMLElement): void {
  const follows = span.dataset.follows;
  const word = span.dataset.word;
  if (follows) span.dataset.level = String(levelOf(language, word, follows));
  else if (word) span.dataset.level = String(vocabulary.level(language, word));
}

/**
 * Make the span in focus follow `chosen` (a dictionary form the panel's meaning belongs to), or its usual word when
 * `chosen` is null or is that word. Only a dictionary form of its own can be followed: a level is stored on one. The
 * spelling itself can be too, when the panel shows a meaning of its own ("una mata", a shrub, where the usual word of
 * mata is the verb matar): a level set on it then makes the spelling its own word (keepReadingOf).
 */
export function followHere(language: string, span: HTMLElement | null, chosen: string | null): void {
  const earlier = followedHere.peek();
  const spelling = span?.dataset.word;
  const usual = spelling ? vocabulary.levelWord(language, spelling) : undefined;
  const lemma = chosen === null ? undefined : spellingKeyOf(chosen, language);
  // "niñas" shows the definition of niña and has the level of niño (forms/word-pairs.ts): a level set here is for both.
  const paired = lemma !== undefined && usual !== undefined && hasLevelOf(language, lemma, usual);
  const key = paired ? undefined : lemma;
  const word = key === undefined ? undefined : vocabulary.levelWord(language, key);
  // A dictionary form the spelling may be a form of can be followed too, though that form alone is usually another
  // word: the reading keeps it as itself (forms.formOf). "los pedidos", the noun pedido, "order", whose spelling alone
  // is usually pedir's participle, gave its level to the verb pedir (Ane, 10 Dec 2026).
  const followable = key === spelling || word === key || (spelling !== undefined && key !== undefined && forms.candidates(language, spelling).includes(key));
  // A spelling that is a word of its own and that the reader has marked keeps that mark in focus too: the panel's
  // sense never shows another word's level on it, nor sends a level there (Ane, 10 Dec: "fuera", marked, read as Known
  // "ser" in the panel, looked Known until Next word moved on).
  const marked = usual === spelling && spelling !== undefined && vocabulary.level(language, spelling) !== 0;
  const follows = span && usual !== undefined && key !== undefined && key !== usual && followable && !marked ? key : undefined;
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
 * level keeps its own: the reader has read it as that word before. A spelling that follows itself always becomes its
 * own word, since only then can its level be stored apart from its usual word's: "una mata" marked as a shrub gave
 * the level to matar (Ane, 10 Dec), and Practice then asked "mata" as "to kill". So does a spelling the reader read as
 * another word before: the reading given last wins.
 */
export function keepReadingOf(language: string, span: HTMLElement | null): void {
  const follows = span?.dataset.follows;
  const word = span?.dataset.word;
  if (!follows || !word) return;
  // A reading given earlier is the reader's own too, and the one given last wins ("baja" read as bajar, now as bajo).
  const readBefore = forms.readingOf(language, word) !== undefined;
  // A spelling marked as its own word keeps that; a level it only shows from the word it usually is gives way to the
  // reading the reader marks now ("los pedidos" shown as pedir's form, marked as the noun pedido: Ane, 10 Dec 2026).
  const ownMark = vocabulary.levelWord(language, word) === word && vocabulary.level(language, word) !== 0;
  if (follows !== word && !readBefore && ownMark) return;
  forms.readAs(language, word, follows);
}
