/** Opening a word's definition, or the sheet of the saved phrase it is in, and looking the word up. */
import { effect, untracked } from '@preact/signals';
import { rectAtRest } from '../glide';
import { lookupWord } from '../dictionary/lookup';
import { peekAnswer, printedForLookup } from '../dictionary/cached-lookup';
import { learnParticleVerb } from './particle-verbs';
import { hasParticleVerbs } from '../text/particle-verbs';
import { closePhrase, firstPiece, openPhrase, phrase, shownPhrase, type Phrase } from './phrase-selection';
import { chunkWordsAround } from '../phrases/chunks';
import { normalizeWord, tokenize } from '../text/tokenizer';
import { readingOf } from '../text/word-reading';
import type { DictionaryEntry } from '../types';
import { characterParts } from '../text/character-parts';
import { meaningOpened } from './sound-feedback';
import { readOpenedAloud } from './listen';
import type { DefinitionPopup, OpenedBy } from './definition-card';
import { definition, language } from './state';
import { inVerticalText } from '../text/vertical-text';
import { primaryLanguage } from '../text/word-key';
import { onFormTable } from '../forms/tables-in-use';
import { markPressed, pressedWordSpan, wordPieces, pressedWord } from './pressed-word';
import { blockWordsAt, wordContext } from './block-words';
import { expressionHere } from './expression-here';
import { withPartSenses } from '../dictionary/korean-parts';
import { noteEncounter } from './note-opening';

/** Where each language's analyser takes its glosses from, named under the gloss in the popup. */
const GLOSS_SOURCES: Record<string, string> = { zh: 'CC-CEDICT' };

/** Cancels the lookup of the open popup's word, which nothing needs once the popup closes or shows another word. */
let lookupController: AbortController | null = null;

// The mark goes when the popup closes, and its lookup is cancelled.
effect(() => {
  if (definition.value) return;
  untracked(() => markPressed(null));
  lookupController?.abort();
  lookupController = null;
});

// A form pressed just after the book was opened, before the language's table says which word it is a form of, was not found,
// and stayed so until it was pressed again: it is looked up again once the table is there (2 Jan 2027).
onFormTable((code) => {
  const shown = untracked(() => definition.value);
  if (shown && !shown.result?.ok && primaryLanguage(untracked(() => language.value)) === code) retryDefinition();
});

/**
 * Open the sheet of the phrase the reader has finished picking, and read it aloud, as a word is when it is opened
 * (Ane, 27 Dec 2026). While words are still being picked, nothing is read. Null when only one word is left.
 */
export function openFinishedPhrase(...picked: Parameters<typeof openPhrase>): Phrase | null {
  const opened = openPhrase(...picked);
  if (opened) readOpenedAloud(opened.text, language.value);
  return opened;
}

/**
 * Shift+click on `span`: the open phrase's first word, else the open word, becomes a phrase ending at `span`; back to
 * that word's definition when only it is left. False when neither is open.
 */
export function extendSelection(span: HTMLElement): boolean {
  const from = shownPhrase()?.anchor ?? pressedWordSpan();
  if (!from) return false;
  if (!openFinishedPhrase(from, span)) defineWord(from);
  return true;
}

/** Shift with an arrow: the same from `from` to `span`, read aloud only once Shift is let go, as more words may be picked until then. */
export function extendSelectionByKey(span: HTMLElement, from: HTMLElement): void {
  if (openPhrase(from, span)) readOnceShiftIsLetGo();
  else defineWord(from);
}

let waitingForShift = false;

function readOnceShiftIsLetGo(): void {
  if (waitingForShift) return;
  waitingForShift = true;
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key !== 'Shift') return;
    window.removeEventListener('keyup', onKeyUp, true);
    waitingForShift = false;
    const picked = shownPhrase();
    if (picked) readOpenedAloud(picked.text, language.value);
  };
  window.addEventListener('keyup', onKeyUp, true);
}

/**
 * Open the sheet of the saved phrase drawn around a word span (a chunk), with
 * that word offered on its own. `fromItsCard`: from the word's own panel, which W goes back to.
 * False when the word is in no chunk.
 */
export function openChunk(span: HTMLElement, { fromItsCard = false } = {}): boolean {
  const chunk = chunkWordsAround(span);
  if (!chunk) return false;
  const pressed = firstPiece(span);
  // A pattern marked on one word (싶었어요 of 나가고 싶었어요) is opened with the words it is built around, as when it was offered.
  const whole = chunk.words.length > 1 ? null : expressionHere(chunk.words[0]!, language.value);
  const opened = openFinishedPhrase(whole?.firstSpan ?? chunk.words[0]!, whole?.lastSpan ?? chunk.words.at(-1)!, { pressed, savedId: chunk.id, ...(fromItsCard && { shownFrom: pressed }) });
  return opened !== null;
}

/** Show the definition popup for a word span and look the word up. `openedBy`: how the word came to be opened. */
export function defineWord(span: HTMLElement, openedBy: OpenedBy = 'reader'): void {
  const word = span.dataset.word;
  if (!word) return;
  // Moving word to word in an open popup (Next, Previous) is no new opening.
  if (definition.peek() === null) meaningOpened();
  // A word opened closes the phrase that was open, and its outline with it.
  // Read before anything on the page changes, while its layout is still the one drawn: read after, it would
  // lay the whole chapter out again in the middle of opening the panel.
  const anchor = rectAtRest(span);
  const shown = phrase.peek();
  if (shown) closePhrase();
  const pieces = wordPieces(span);
  markPressed({ span, pieces });
  const printed = pieces.map((piece) => piece.textContent ?? '').join('');
  const reading = pieces.find((piece) => piece.dataset.reading)?.dataset.reading;
  const gloss = pieces.find((piece) => piece.dataset.gloss)?.dataset.gloss;
  const lookup = pieces.find((piece) => piece.dataset.lookup)?.dataset.lookup;
  const joined = pieces.find((piece) => piece.dataset.joined)?.dataset.joined;
  const popup: Omit<DefinitionPopup, 'result'> = { word, anchor, openedBy };
  if (inVerticalText(span)) popup.vertical = true;
  if (normalizeWord(printed, language.value) !== word) popup.printed = printed;
  if (reading) popup.reading = reading;
  if (popup.printed !== undefined && reading) {
    const wordReading = readingOf(word, language.value);
    if (wordReading && wordReading !== word) popup.wordReading = wordReading;
  }
  const senses = pieces.find((piece) => piece.dataset.senses)?.dataset.senses;
  if (gloss) {
    popup.gloss = gloss;
    const hanja = pieces.find((piece) => piece.dataset.hanja)?.dataset.hanja;
    if (hanja) popup.hanja = hanja;
    if (senses) popup.senses = senses.split('\n');
    const source = GLOSS_SOURCES[primaryLanguage(language.value)];
    if (source) popup.glossSource = source;
  }
  if (lookup && lookup !== word) popup.lookup = lookup;
  if (joined) popup.joined = joined;
  const parts = pieces.find((piece) => piece.dataset.parts)?.dataset.parts?.split(' ');
  if (parts && parts.length > 1) popup.parts = parts;
  if (pieces.some((piece) => piece.dataset.class === 'Proper noun')) popup.properNoun = true;
  const context = wordContext(pieces);
  if (context) popup.context = context;
  noteEncounter(span, word, popup);
  showDefinition(popup, false);
  // Each word the panel opens on, stepped to or moved on to included: hearing it as it is seen ties its sound to it.
  readOpenedAloud(printed.trim() || word, language.value);
}

/** Look the word of the open definition popup up again, skipping the cache. */
export function retryDefinition(): void {
  const popup = definition.value;
  if (!popup) return;
  const { result: _result, partEntries: _parts, ...shown } = popup;
  showDefinition(shown, true);
}

function showDefinition(shown: Omit<DefinitionPopup, 'result' | 'partEntries'>, fresh: boolean): void {
  const popup: DefinitionPopup = { ...shown, result: null };
  const lang = language.value;
  // The word shown before is not needed any more; its requests would compete with this one's.
  lookupController?.abort();
  const controller = new AbortController();
  lookupController = controller;
  const { signal } = controller;
  // A compound without an entry of its own: its parts usually have one. A Japanese or Chinese word written only in
  // characters is made of them (暮方: 暮 + 方, 洛中: 洛 + 中), each with an entry of its own (first-page check).
  // Not when the analyser's dictionary already gave a gloss (电话: "telephone").
  const parts = popup.parts ?? (popup.gloss ? undefined : characterParts(lang, popup.word));
  // An answer this session already has is shown with the panel's first drawing, not in a second one just after.
  // The printed form, and whether it starts a sentence, matter only for the word itself, not for a form given to look
  // up instead: a German word printed with a capital may be a noun (Haar) or not (Bis at a sentence's start), see casing.ts.
  const printedAs = printedForLookup(popup);
  const known = fresh ? null : peekAnswer(lang, popup.lookup ?? popup.word, printedAs);
  const span = pressedWord()?.pieces[0];
  if (known && (known.ok || !parts)) {
    definition.value = { ...popup, result: known };
    if (known.ok) joinParticleVerb(span, known.entry, signal);
    return;
  }
  definition.value = popup;
  lookupWord(lang, popup.lookup ?? popup.word, { fresh, signal, ...printedAs }).then(async (result) => {
    if (definition.value !== popup) return;
    if (!result.ok && result.reason === 'not-found' && parts) {
      const looked = await Promise.all(parts.map((part) => lookupWord(lang, part, { fresh, signal })));
      if (definition.value !== popup) return;
      const partEntries = await withPartSenses(lang, looked.flatMap((part) => (part.ok ? [part.entry] : [])));
      if (definition.value !== popup) return;
      definition.value = { ...popup, result, partEntries };
      return;
    }
    // The dictionary found the two words a compound is made of (Norwegian, German); not for a name.
    if (!result.ok && result.parts && !popup.properNoun) {
      const partEntries = await withPartSenses(lang, result.parts);
      if (definition.value !== popup) return;
      definition.value = { ...popup, result, partEntries };
      return;
    }
    definition.value = { ...popup, result };
    if (result.ok) joinParticleVerb(span, result.entry, signal);
  });
}

/**
 * A verb whose particle stands apart from it in its clause ("fängt" in "Sie fängt morgen an", RC4): the joined verb
 * (anfangen) is looked up, and when the dictionary has it the text is split again with the verb saved under it, and
 * its panel opens on it (see keepOpenWordThrough).
 */
export function joinParticleVerb(span: HTMLElement | undefined, entry: DictionaryEntry, signal: AbortSignal, background = false): void {
  const lang = language.value;
  if (!span || !hasParticleVerbs(lang) || span.dataset.joined !== undefined) return;
  const block = blockWordsAt(span.firstChild);
  const word = block?.words[block.indexOf(span)];
  if (!block || !word) return;
  const tokens = tokenize(block.text, lang);
  let position = 0;
  const index = tokens.findIndex((token) => {
    const start = position;
    position += token.text.length;
    return start === word.start;
  });
  if (index >= 0) void learnParticleVerb(lang, tokens, index, entry, signal, background).catch(() => null);
}
