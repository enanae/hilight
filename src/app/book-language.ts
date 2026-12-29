/** The language in use: its words, the reader's choice of it, and the one-time work its table of forms brings. */
import { loadGrammarLists } from '../text/grammar-lists';
import { refreshShelf } from './shelf';
import { vocabulary } from '../vocab/vocabulary';
import { offerAnalyser } from './analysers';
import { offerFormTable } from './form-tables';
import { giveThaiPartsLevels } from './thai-words-apart';
import { tableCameLater } from './first-table';
import { keepShownLevels } from './keep-shown-levels';
import { giveBackLevelsMovedOnReopening } from './moved-on-reopening';
import { giveBackMovedLevels } from './give-back-levels';
import { giveBackWronglyJoined } from './joined-back';
import { moveLevelsBackFromPhrases } from './levels-from-phrases';
import { giveBackWordsInNames } from './names-given-back';
import { moveLevelsLeftOnAnotherForm, moveNounsSavedAsVerbs } from './noun-readings';
import { joinSameWords } from './join-words';
import { foldPhrasesIntoPatterns } from './fold-patterns';
import { bookIdOf } from './diary';
import { askAboutBookWords } from './book-words-move';
import {
  bookKey,
  definition,
  dismissUndo,
  language,
  learningLanguage,
  rememberBookLanguage,
  asUpdateWork,
  vocabularyVersion,
} from './state';
import { reader } from './book-reader';

/** The reader's choice of language; while a book is open it is remembered for that book. */
export async function changeLanguage(code: string): Promise<void> {
  const book = reader.book.value;
  const key = book && bookKey(book);
  const before = language.peek();
  if (key) {
    rememberBookLanguage(key, code);
    // The shelf entry follows, so that the start page is about the language chosen, not the one the book was kept in.
    refreshShelf();
  } else learningLanguage.value = code;
  await Promise.all([switchLanguage(code), loadGrammarLists(code)]);
  // Another was chosen while this one's words were read.
  if (language.peek() !== code) return;
  if (book) {
    offerAnalyser(code);
    void useFormTable(code);
    // A correction of the book's language: the words marked in it are still in the old one's.
    if (before !== code) void askAboutBookWords(bookIdOf(book), before, code);
  }
}

/** The switches asked for so far: only the last one takes effect, however long the words of each take to read. */
let switches = 0;

/** A switch still reading its words is no longer wanted: the book it was for was left. */
export function dropLanguageSwitch(): void {
  switches++;
}

export async function switchLanguage(code: string): Promise<void> {
  const mine = ++switches;
  await vocabulary.load(code);
  if (switches !== mine) return;
  if (code !== language.value) dismissUndo();
  language.value = code;
  vocabularyVersion.value++;
  definition.value = null;
  reader.setLanguage(code);
}
/**
 * Fetch and use the language's table of forms; once it is in use, give back levels an earlier version moved wrongly,
 * and join words saved under two apostrophes ("don’t" and "don't").
 */
export async function useFormTable(code: string): Promise<void> {
  // The What's new card and the line's offers wait until this one-time work is done (state.ts, asUpdateWork).
  await asUpdateWork(() => formTableWork(code));
}

/** Levels that earlier versions saved under another word because of the language's table are put right, each kind once. */
async function putRightWhatTablesMoved(code: string): Promise<void> {
  await giveBackMovedLevels(code).catch((error: unknown) => console.error('[hilight] could not give levels back:', error));
  await giveBackWronglyJoined(code).catch((error: unknown) => console.error('[hilight] could not give wrongly joined words back:', error));
  await moveNounsSavedAsVerbs(code).catch((error: unknown) => console.error('[hilight] could not move nouns saved as verbs:', error));
  await moveLevelsLeftOnAnotherForm(code).catch((error: unknown) => console.error('[hilight] could not move levels left on another form:', error));
  await giveBackLevelsMovedOnReopening(code).catch((error: unknown) => console.error('[hilight] could not give back levels moved on reopening:', error));
}

async function formTableWork(code: string): Promise<void> {
  await offerFormTable(code);
  if (!tableCameLater(code)) await putRightWhatTablesMoved(code);
  try {
    giveBackWordsInNames(code);
  } catch (error) {
    console.error('[hilight] could not give back words ignored with a name:', error);
  }
  // After the moves above, which are of words that followed another one before.
  await keepShownLevels(code).catch((error: unknown) => console.error('[hilight] could not keep the levels words showed:', error));
  await giveThaiPartsLevels(code).catch((error: unknown) => console.error('[hilight] could not give the parts of Thai words their levels:', error));
  await moveLevelsBackFromPhrases(code).catch((error: unknown) => console.error('[hilight] could not move levels back from phrases:', error));
  await joinSameWords(code).catch((error: unknown) => console.error('[hilight] could not join spellings of one word:', error));
  await foldPhrasesIntoPatterns(code).catch((error: unknown) => console.error('[hilight] could not fold saved phrases into their grammar patterns:', error));
}
