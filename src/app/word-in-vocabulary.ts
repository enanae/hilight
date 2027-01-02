/** Finding a word or a phrase of the page in Vocabulary, and coming back to its card. */
import type { SavedPhrase } from '../phrases/db';
import { WORD_PANEL, staysUnderTheNext } from '../leaving';
import { SIDE_BY_SIDE } from './use-media';
import { effect, untracked } from '@preact/signals';
import { closePhrase, closePopup, showPhraseAgain, shownPhrase, type Phrase } from './phrase-selection';
import { chunkWordsAround } from '../phrases/chunks';
import { definition, lastLooked, vocabularySeek, language, panel, openVocabularyAt, modal } from './state';
import { wideScreen } from './components/frame/frame-place';
import { markPressed, pressedWordSpan, wordPieces } from './pressed-word';
import { defineWord } from './open-word';
import { placeOf, spanAt } from './word-place';

/**
 * With Vocabulary open beside the page, a right-click on a word opens no card: the list finds the word (its
 * dictionary form's row) and opens its sentence, and the word keeps its outline in the book meanwhile (story W5,
 * Ane's pick 4B). `marking`: the same click gives the word a level, so the list looks for it among the marked words
 * once the mark is there. Returns whether it did.
 */
export function findInVocabulary(span: HTMLElement, { marking = false } = {}): boolean {
  const word = span.dataset.word;
  if (panel.value !== 'vocab' || !word || !wideScreen()) return false;
  closePhrase();
  definition.value = null;
  // A word of a saved phrase: the list shows the phrase, and the whole phrase keeps the outline.
  const chunk = chunkWordsAround(span);
  if (chunk) {
    markPressed({ span, pieces: chunk.words.flatMap(wordPieces) });
    vocabularySeek.value = { language: language.value, word, phraseId: chunk.id };
    return true;
  }
  markPressed({ span, pieces: wordPieces(span) });
  lastLooked.value = { language: language.value, word };
  // With the list and a word side by side (VT10), the word's page opens beside its row.
  vocabularySeek.value = { language: language.value, word, ...(window.matchMedia(SIDE_BY_SIDE).matches && { page: true }), ...(marking && { marking: true }) };
  return true;
}

/** The card that opened its word's or phrase's page in Vocabulary (WP12): it opens again when Vocabulary closes. */
let openedFromCard: { first(): HTMLElement | null; openAgain(first: HTMLElement): void } | null = null;

/** Finds a word again where it stands: a chapter's words are split anew a few seconds after it is opened, once its language's rules are read. */
function wordAgain(span: HTMLElement): () => HTMLElement | null {
  const place = placeOf(span);
  return () => (span.isConnected ? span : place && spanAt(place));
}

/** Shows a phrase again, with its words as they are on the page now; not once one of them is gone. */
function phraseAgain(shown: Phrase): () => void {
  const words = shown.words.map(wordAgain);
  return () => {
    const now = words.map((again) => again()).filter((word) => word !== null);
    if (now.length < words.length) return;
    const isNow = (word: HTMLElement) => now[shown.words.indexOf(word)] ?? word;
    showPhraseAgain({ ...shown, words: now, anchor: isNow(shown.anchor), focus: isNow(shown.focus), ...(shown.pressed && { pressed: isNow(shown.pressed) }) });
  };
}

/** The reader goes to another place in the book from the page: the card that opened it stays closed. */
export function leaveCard(): void {
  openedFromCard = null;
}

/**
 * Open in Vocabulary on a phrase's low panel: the panel goes and Vocabulary opens on the phrase's page. A phrase not
 * saved yet (`unsaved`, the row it would be saved as) opens on its page too, still unsaved: it is saved only when a
 * level is picked (Ane, 4 Dec and 10 Dec). Closing Vocabulary comes back to the same phrase, its card open, as for a word.
 */
export function openPhraseInVocabulary(text: string, id: string, unsaved?: SavedPhrase): void {
  staysUnderTheNext(WORD_PANEL);
  const shown = shownPhrase();
  closePhrase();
  const first = shown?.words[0];
  openedFromCard = shown && first ? { first: wordAgain(first), openAgain: phraseAgain(shown) } : null;
  panel.value = 'vocab';
  vocabularySeek.value = { language: language.value, word: text, phraseId: id, page: true, ...(unsaved && { phraseRow: unsaved }) };
}

/**
 * "Open in Vocabulary" on a computer's word card (WP12): the card closes and the word's Vocabulary word page opens in
 * the right-hand column, the book staying still. Closing Vocabulary (Esc) comes back to the same word, its card open.
 */
export function openCardInVocabulary(): void {
  const word = definition.value?.word;
  if (word) openFromCard(word);
}

/** The same for another word on the card, such as the verb a finished verb is a form of: closing comes back to the card. */
export function openFromCard(word: string): void {
  const span = pressedWordSpan();
  staysUnderTheNext(WORD_PANEL);
  closePopup();
  openedFromCard = span && { first: wordAgain(span), openAgain: defineWord };
  openVocabularyAt(word, true);
}

effect(() => {
  if (panel.value !== null) return;
  const card = openedFromCard;
  openedFromCard = null;
  const span = card?.first();
  // Nor over a place the reader has opened meanwhile (Escape, then S for Sort; G for the reading log).
  const isCovered = () => untracked(() => definition.value) !== null || panel.peek() !== null || modal.peek() !== null;
  if (!card || !span || isCovered()) return;
  const openAgain = () => card.openAgain(span);
  // On a phone the page has stood still under Vocabulary, so the panel is there again as Vocabulary goes down off it.
  if (!wideScreen()) return untracked(openAgain);
  // The book widens again as Vocabulary closes: the card opens once the word has stopped moving, so that it opens at it.
  let last = '';
  let frames = 0;
  const settle = () => {
    if (!span.isConnected || isCovered()) return;
    const box = span.getBoundingClientRect();
    const now = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)}`;
    if (now === last || ++frames > 60) return openAgain();
    last = now;
    requestAnimationFrame(() => requestAnimationFrame(settle));
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(settle);
  else openAgain();
});
