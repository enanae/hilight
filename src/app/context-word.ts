/**
 * A level pressed on the word in focus goes to the word whose definition the word panel shows for it here. A spelling's
 * level belongs to one word across the book, its usual dictionary form (src/forms/usual.ts); but where the panel's
 * sentence or the reader's pick shows the definitions of another dictionary form of it ("vino" read as "came", a form
 * of venir), a level given there goes to that form, and the spelling reads as it from then on (keepReadingOf). Only
 * while the spelling has no mark of its own: one the reader has marked always sets its own. The span says so with
 * data-follows while the panel is on it.
 *
 * Until a level is pressed nothing changes: a word shows the same level whether it is selected or not, on the page and
 * in the panel (Ane, 30 Dec 2026, in place of the choice of 10 Dec that the word in focus shows the level of the word
 * its definition belongs to).
 */
import { spellingKeyOf } from '../text/word-key';
import { hasLevelOf } from '../forms/word-pairs';
import { vocabulary } from '../vocab/vocabulary';
import { forms } from '../phrases/forms';

/** The span in focus, while a level pressed on it goes to another word than its usual one. */
let following: HTMLElement | null = null;

/**
 * Make the span in focus follow `chosen` (a dictionary form the panel's meaning belongs to), or its usual word when
 * `chosen` is null or is that word. Only a dictionary form of its own can be followed: a level is stored on one. The
 * spelling itself can be too, when the panel shows a meaning of its own ("una mata", a shrub, where the usual word of
 * mata is the verb matar): a level set on it then makes the spelling its own word (keepReadingOf).
 */
export function followHere(language: string, span: HTMLElement | null, chosen: string | null): void {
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
  // A spelling that is a word of its own and that the reader has marked keeps that mark: the panel's definition never
  // sends a level elsewhere (Ane, 10 Dec: "fuera", marked, read as "ser" in the panel).
  const marked = usual === spelling && spelling !== undefined && vocabulary.level(language, spelling) !== 0;
  const follows = span && usual !== undefined && key !== undefined && key !== usual && followable && !marked ? key : undefined;
  if (following && following !== span) delete following.dataset.follows;
  following = span;
  if (!span) return;
  if (follows === undefined) delete span.dataset.follows;
  else span.dataset.follows = follows;
}

/**
 * A level set on the span in focus while it follows another word here tells how the reader reads this spelling: it
 * keeps following that word once the panel leaves it, everywhere in the book and after a reload (forms.readAs), so the
 * mark stays on it. Before (Ane, 10 Dec), "aguanta", whose table lists a rare noun of its own first, lost its new mark
 * the moment Next word moved on. A spelling whose own word has a level keeps its own: the reader has read it as that
 * word before. A spelling that follows itself always becomes its own word, since only then can its level be stored
 * apart from its usual word's: "una mata" marked as a shrub gave the level to matar (Ane, 10 Dec), and Practice then
 * asked "mata" as "to kill". So does a spelling the reader read as another word before: the reading given last wins.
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
