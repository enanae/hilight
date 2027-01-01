/** What is remembered of a word opened: where it was met, and whether the reader asked for it or the panel moved on to it. */
import { lastEncounter, recordEncounter, type Encounter } from './encounters';
import { noteDiaryLookup } from './diary';
import { exampleAround, inRunningText, lesserExampleAround, lineAround } from './sentence';
import { clipAroundWord, exampleQuality } from '../text/examples';
import { isAskedFor, type DefinitionPopup } from './definition-card';
import { language } from './state';
import { afterFrame } from '../browser-turns';
import { reader } from './book-reader';

/**
 * Put the word's previous lookup on the popup, then remember this one in its place. A word the panel went on to after a
 * mark (R18), or opened for a tip or to arrange the panel, is not a look-up: it does not go in the reading diary as looked up, nor become the
 * word's "last looked up" place, nor the word Vocabulary opens on (R21). One reached with Next or Previous goes in the
 * diary as looked up, but the look-up rate counts it as the panel going on (look-ups.ts).
 */
export function noteEncounter(span: HTMLElement, word: string, popup: Omit<DefinitionPopup, 'result'>): void {
  const lang = language.value;
  const previous = lastEncounter(lang, word);
  const met = placeMet(span, word);
  // Opening the same word in the same sentence again says nothing new.
  if (previous && previous.sentence !== met?.place.sentence) popup.lastSeen = previous;
  if (!isAskedFor(popup.openedBy)) {
    void afterFrame().then(() => noteDiaryLookup(lang, word, 'move-on'));
    // Not a lookup, but where the word was met: kept when the word has no such sentence yet, as its practice card's
    // example (R23 nina-4: "mia", marked as the panel moved on to it, had no sentence on its card).
    if (!previous) noteFirstMet(span, word);
    return;
  }
  if (met && (met.good || !previous)) recordEncounter(lang, word, met.place);
  // Noted once the panel is drawn: the diary reads the page to find the sitting, and none of it is shown now.
  void afterFrame().then(() => noteDiaryLookup(lang, word, popup.openedBy === 'step' ? 'step' : 'reader'));
}

/**
 * Keep the sentence a word stands in as where it was met, when no sentence is kept for it yet: a word marked by a tap,
 * or reached by the panel moving on, was never looked up, and its practice card had no sentence once the book was
 * closed (R23 nina-4). A lookup's sentence (noteEncounter) replaces it later, and a good example replaces a heading or
 * another line that is no sentence.
 */
export function noteFirstMet(span: HTMLElement, word: string): void {
  const lang = language.value;
  const previous = lastEncounter(lang, word);
  if (previous && exampleQuality(previous.sentence, lang) !== null) return;
  const met = placeMet(span, word);
  if (met && (met.good || !previous)) recordEncounter(lang, word, met.place);
}

/** Where a word was met, and whether its sentence makes a good example: one that does not never replaces another. */
interface Met {
  place: Encounter;
  good: boolean;
}

/**
 * The sentence the word stands in and where it is, remembered as a practice card's example (card-sentence.ts): a
 * whole sentence where there is one, and of a long one the stretch around the word (R22), so that what is kept holds
 * the word. A word met in a title takes the first sentence of the text that has it. A title, a short line or a sentence
 * of two words is kept when it is all there is: a round begun on the start page has no open book to find another in.
 */
function placeMet(span: HTMLElement, word: string): Met | null {
  const lang = language.value;
  const inText = inRunningText(span) ?? span;
  const example = exampleAround(inText, lang);
  const whole = example ?? lesserExampleAround(inText, lang) ?? lesserExampleAround(span, lang) ?? lineAround(span, lang);
  const sentence = whole && clipAroundWord(whole, lang, (key) => key === word || key === span.dataset.word);
  if (!sentence) return null;
  const chapter = reader.partLabel.value;
  const place = { sentence, book: reader.book.value?.title ?? '', at: Date.now(), section: reader.sectionIndex.peek(), ...(chapter && { chapter }) };
  return { place, good: example !== null };
}
