/** What is remembered of a word opened: where it was met, and whether the reader asked for it or the panel moved on to it. */
import { lastEncounter, recordEncounter, type Encounter } from './encounters';
import { noteDiaryLookup } from './diary';
import { exampleAround, inRunningText, lesserExampleAround } from './sentence';
import { clipAroundWord } from '../text/examples';
import { language, type DefinitionPopup } from './state';
import { afterFrame } from '../browser-turns';
import { reader } from './book-reader';

/** Until when the next word opened is the panel moving on by itself after a mark, not a word the reader asked for. */
let movedOnUntil = 0;

/** How long a move-on may take to open its word (it may scroll there first). */
const MOVE_ON_MS = 1500;

/**
 * The next word opened is the panel moving on after a mark (R18): it is not a lookup, so it does not go in the
 * reading diary as looked up, nor become the word's "last looked up" place, nor the word Vocabulary opens on (R21).
 */
export function nextOpenMovesOn(): void {
  movedOnUntil = performance.now() + MOVE_ON_MS;
}

/** A move-on that opened something else (a saved phrase's sheet): the next word opened is asked for again. */
export function forgetMoveOn(): void {
  movedOnUntil = 0;
  steppedUntil = 0;
}

function tookMoveOn(): boolean {
  const movedOn = performance.now() < movedOnUntil;
  movedOnUntil = 0;
  return movedOn;
}

/** Until when the next word opened is one no one asked for: a card opened only to show the first-click tip. */
let unaskedUntil = 0;

export function nextOpenIsUnasked(): void {
  unaskedUntil = performance.now() + MOVE_ON_MS;
}

function tookUnasked(): boolean {
  const unasked = performance.now() < unaskedUntil;
  unaskedUntil = 0;
  return unasked;
}

/** Until when the next word opened is one the reader stepped to with Next or Previous, not one they opened themselves. */
let steppedUntil = 0;

/**
 * The next word opened is reached by Next or Previous: it goes in the reading diary as looked up, as before, but the
 * look-up rate counts it as the panel going on, not as a word the reader chose to look up (look-ups.ts).
 */
export function nextOpenSteps(): void {
  steppedUntil = performance.now() + MOVE_ON_MS;
}

function tookStep(): boolean {
  const stepped = performance.now() < steppedUntil;
  steppedUntil = 0;
  return stepped;
}

/** Put the word's previous lookup on the popup, then remember this one in its place. */
export function noteEncounter(span: HTMLElement, word: string, popup: Omit<DefinitionPopup, 'result'>): void {
  const lang = language.value;
  const previous = lastEncounter(lang, word);
  const met = placeMet(span, word);
  // Opening the same word in the same sentence again says nothing new.
  if (previous && previous.sentence !== met?.place.sentence) popup.lastSeen = previous;
  const stepped = tookStep();
  const unasked = tookUnasked();
  if (unasked) popup.unasked = true;
  if (tookMoveOn() || unasked) {
    if (!unasked) popup.movedOn = true;
    void afterFrame().then(() => noteDiaryLookup(lang, word, 'move-on'));
    // Not a lookup, but where the word was met: kept when the word has no such sentence yet, as its practice card's
    // example (R23 nina-4: "mia", marked as the panel moved on to it, had no sentence on its card).
    if (!previous) noteFirstMet(span, word);
    return;
  }
  if (met && (met.good || !previous)) recordEncounter(lang, word, met.place);
  // Noted once the panel is drawn: the diary reads the page to find the sitting, and none of it is shown now.
  void afterFrame().then(() => noteDiaryLookup(lang, word, stepped ? 'step' : 'reader'));
}

/**
 * Keep the sentence a word stands in as where it was met, when no sentence is kept for it yet: a word marked by a tap,
 * or reached by the panel moving on, was never looked up, and its practice card had no sentence once the book was
 * closed (R23 nina-4). A lookup's sentence (noteEncounter) replaces it later.
 */
export function noteFirstMet(span: HTMLElement, word: string): void {
  const lang = language.value;
  if (lastEncounter(lang, word)) return;
  const met = placeMet(span, word);
  if (met) recordEncounter(lang, word, met.place);
}

/** Where a word was met, and whether its sentence makes a good example: one that does not never replaces another. */
interface Met {
  place: Encounter;
  good: boolean;
}

/**
 * The sentence the word stands in and where it is, remembered as a practice card's example (card-sentence.ts): only a
 * whole sentence, and of a long one the stretch around the word (R22), so that what is kept holds the word. A word met
 * in a title takes the first sentence of the text that has it. A title or a sentence of two words is kept when it is
 * all there is: a round begun on the start page has no open book to find another in.
 */
function placeMet(span: HTMLElement, word: string): Met | null {
  const lang = language.value;
  const inText = inRunningText(span) ?? span;
  const example = exampleAround(inText, lang);
  const whole = example ?? lesserExampleAround(inText, lang) ?? lesserExampleAround(span, lang);
  const sentence = whole && clipAroundWord(whole, lang, (key) => key === word || key === span.dataset.word);
  if (!sentence) return null;
  const chapter = reader.partLabel.value;
  const place = { sentence, book: reader.book.value?.title ?? '', at: Date.now(), section: reader.sectionIndex.peek(), ...(chapter && { chapter }) };
  return { place, good: example !== null };
}
