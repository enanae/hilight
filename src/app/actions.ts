/** What follows when words, the language or the book change: the backup reminder, joined levels, splitting the page again. */
import { dropChanged } from '../vocab/quick-marks';
import { computed, effect, untracked } from '@preact/signals';
import { particleEndings } from '../text/particle-verbs';
import { formTable, onFormTable } from '../forms/registry';
import type { Level, LevelMerge } from '../types';
import { levelOf as levelDef } from '../levels/config';
import { countSavedWords } from './home-screen-invite';
import { placeOf, spanAt } from './word-place';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { forgetChange, recordChange } from '../vocab/changes';
import { bookHoldsBlock } from '../vocab/book-scan';
import { moveRecords } from '../practice/store';
import { analyserBookText } from '../text/analysers/index';
import { followVariantSpellings } from './variant-spellings';
import { allJustSaved } from './join-words';
import { ask } from './requests';
import { openChange, openCopies } from './copies';
import { changesSinceBackup, countWordChanges, remindIfDue } from './backup-reminder';
import { keptHereMessage, tellKeptHereNow } from './kept-here';
import type { RequestAnswerAt } from './requests';
import { formatCount } from './format';
import { matchingAt } from './forms-apart';
import {
  definition,
  dismissUndo,
  language,
  levels,
  modal,
  languageName,
  showUndo,
  tellUpdateChange,
  wordSplitting,
} from './state';
import { primaryLanguage } from '../text/word-key';
import { reader } from './book-reader';
import { markPressed, wordPieces, pressedWord } from './pressed-word';
import { defineWord } from './open-word';
// The reader's answers to taps, given as this file loads.
import './taps';

export { chunkSource, reader } from './book-reader';
export { changeLanguage, loadVocabulary } from './book-language';
export { ONE_BOOK_AT_A_TIME, openBookFiles, openBookFile, renameOpenBook, roomMadeMessage, roomMadeDetail, SHELF_BOOK_GONE, openShelfBook, removeFromShelf, RESTORE_FAILED, restoreLastBook, UNSAFE_BOOK, closeBook } from './open-book';
export { saveReadingPosition } from './reading-place';
export { RING_CANCELLED } from './taps';
export { openPhraseInVocabulary, openCardInVocabulary } from './word-in-vocabulary';
export { pressedWordSpan, pressedWordRect, showExpressionOfPressed, pressedExpressionRect, pressedSentenceRect, pressedWordScroller, scrollerOf, wordPieces } from './pressed-word';
export { type BlockWord, type BlockWords, blockWordsAt } from './block-words';
export { nextOpenMovesOn, forgetMoveOn, nextOpenSteps } from './note-opening';
export { extendSelection, openChunk, defineWord, retryDefinition, joinParticleVerb } from './open-word';
export { MARKING_KNOWN_NOTICE, markChapterKnown } from './mark-chapter';

// A word whose level changed since a tap gave it its first one leaves the note (QM4).
vocabulary.subscribe(({ language: lang }) => dropChanged(lang, (word) => vocabulary.level(lang, word)));

// ─── The backup reminder (backup-reminder.ts) ────────────────────────

/** Not while a dialog is open or a word's definition (the word-by-word mode). */
const defining = computed(() => definition.value !== null);
const reminderBusy = () => modal.value !== null || defining.value;
/** The backup code is fetched with the vocabulary panel's; the reminder's button fetches it if needed. */
const backUpNow = (at?: RequestAnswerAt) => void import('./backup').then((m) => m.downloadBackup(undefined, at));
// Every change to the words here counts toward "changed since your last backup", words taken from another backup too:
// the last backup saved here lacks them (step 1 walk, Priya). Each word counts once, with its level and date before
// its first change, and a change that puts both back (an undo) takes it off the count again (R22, stefan-2). Only
// levels moved to their dictionary form are not new words. A change another tab stored is counted there (the tallies
// are shared).
vocabulary.subscribe(({ language: lang, entries, before, moved, merged, elsewhere }) => {
  if (moved || merged || elsewhere) return;
  const was = new Map((before ?? []).map((b) => [b.word, b]));
  countWordChanges(
    lang,
    entries.map(({ word, level }) => {
      const b = was.get(word);
      const after = { level, ...(level !== 0 && { changed: vocabulary.changedAt(lang, word) }) };
      return b ? { word, before: { level: b.level, ...(b.changed !== undefined && { changed: b.changed }) }, after } : { word, after };
    }),
    reminderBusy,
    backUpNow,
  );
  // Once, with no backup yet, the next chapter end says where the words are kept (motion round 12, 1B).
  if (tellKeptHereNow(changesSinceBackup())) ask({ id: 'kept-here', message: keptHereMessage(), label: 'Back up now', run: backUpNow, atRisk: false });
});
// The Home Screen invitation (story O5) counts the words saved.
vocabulary.subscribe(({ entries, elsewhere }) => {
  if (!elsewhere) countSavedWords(entries.filter((entry) => entry.level !== 0).length);
});

// A Chinese level kept under the dictionary's variant spelling (閑逛) moves to the printed one (閒逛) once the page shows it.
followVariantSpellings(() => untracked(() => language.value));

// ─── Levels joined under a dictionary form (vocabulary.ts) ───────────

vocabulary.subscribe(({ language: lang, moved, merged, joined }) => {
  // A form's place in practice goes with its level, unless the dictionary form has one of its own.
  if (moved && moved.length > 0) void moveRecords(lang, moved);
  if (joined && moved && moved.length > 0 && !allJustSaved(moved, (word) => vocabulary.changedAt(lang, word), Date.now())) sayJoined(lang, moved);
  if (!merged || merged.length === 0) return;
  const n = merged.length;
  // The level kept is the one the reader set last (story KW2), or, where none was set, the one further along.
  const message = joinedLevelsMessage(merged, (id) => levelDef(levels.peek(), id).name);
  // At the chapter's end, in the card that asked (forms-apart.ts); in Practice, on that word's card (MA4), not over the round.
  const onCard = matchingAt.current ?? (untracked(() => modal.value) === 'practice' && n === 1 ? { place: 'practice-card' as const, key: merged[0]!.word } : undefined);
  const earlier = merged.map(({ word, earlier, earlierChanged }) => ({ word, level: earlier, ...(earlierChanged !== undefined && { changed: earlierChanged }) }));
  const undo = undoSet(vocabulary, lang, earlier);
  // Kept in Changes too, where it can be undone for 30 days (story KW4).
  const kept: 'set' | 'both' | 'further' = merged.every((m) => m.kept === 'set') ? 'set' : merged.some((m) => m.kept === 'set') ? 'both' : 'further';
  const cause = n === 1 ? { kind: 'forms' as const, into: merged[0]!.word, forms: merged[0]!.forms, kept } : { kind: 'forms' as const, kept };
  const levelAfter = new Map(merged.map((m) => [m.word, m.level]));
  const recorded = recordChange(lang, cause, earlier, (word) => levelAfter.get(word) ?? 0);
  const takeBack = async () => {
    const back = await undo();
    const id = await recorded;
    if (id) await forgetChange(id);
    return back;
  };
  // Forms joined as the whole list was tidied (an update's table of forms came into use) are one of the update's
  // changes, told on the What's new card with the others; forms met while reading are said where they were met.
  if (joined && !onCard) tellUpdateChange({ key: `${lang}-forms-levels`, message, undo: takeBack });
  else showUndo(message, takeBack, onCard);
});
/**
 * What joining forms at different levels says (promise D-004): the level they have now, by name for one word, and how
 * it was chosen in plain words: the level the reader set last, or else the higher one.
 */
export function joinedLevelsMessage(merged: readonly Pick<LevelMerge, 'word' | 'level' | 'kept'>[], name: (id: Level) => string): string {
  const set = merged.filter((m) => m.kept === 'set').length;
  if (merged.length === 1) {
    const only = merged[0]!;
    return `Forms of “${only.word}” had different levels. They are now all ${name(only.level)}, ${set === 1 ? 'the level you set last' : 'the higher level'}.`;
  }
  const which = set === merged.length ? 'the level you set last' : set > 0 ? 'the level you set last, or else the higher one' : 'the higher of its levels';
  return `Forms of ${formatCount(merged.length)} words had different levels. Each word now has ${which}.`;
}

/**
 * Saved forms joined under their dictionary form all at once (the table of forms came into use when a book opened):
 * said once, with one example, and kept under Backups, Recent changes, where the forms are listed (R22 hana-1, lucia-2,
 * mats-5, priya-3: the count of words went down with no word, and readers thought words were lost). Nothing to undo:
 * the forms had one level, and a form and its dictionary form are one word.
 */
function sayJoined(lang: string, moved: readonly { from: string; to: string }[]): void {
  const n = moved.length;
  const [first] = moved;
  if (!first) return;
  const recorded = recordChange(lang, { kind: 'joined', example: first }, moved.map(({ from, to }) => ({ word: from, level: vocabulary.level(lang, to) })), () => 0);
  const message =
    n === 1
      ? `Your saved word ${first.from} is now listed under its dictionary form, ${first.to}.`
      : // Short, as it stays beside its button on a small phone until put away.
        `${formatCount(n)} saved ${languageName(lang)} words are now listed under their dictionary forms, such as ${first.from} under ${first.to}.`;
  // A row on the What's new card, with the update's other changes (Ane, 21 Dec 2026), until the card is closed. Its
  // button opens the list of those words, wherever it is kept, so that no place has to be named (R23 nina-3:
  // "Backups, under Recent changes" is not where a reader looks for words).
  tellUpdateChange({
    key: `${lang}-listed-under`,
    message,
    action: { label: n === 1 ? 'Show the word' : 'Show the words', run: () => void recorded.then((id) => (id ? openChange(id) : openCopies())) },
  });
}

// The reading page's undo ("Rosa: Ignored · Undo") goes when a place opens over the book (Sort, Practice, the diary...):
// it is about the page left behind, and would cover the bottom of the place's own buttons.
let shownModal: typeof modal.value = null;
effect(() => {
  const now = modal.value;
  if (now !== null && shownModal === null) untracked(dismissUndo);
  shownModal = now;
});

// A reminder held back by a dialog or the word-by-word mode comes when both are over.
effect(() => {
  void modal.value;
  void defining.value;
  untracked(() => remindIfDue(reminderBusy, backUpNow));
});

/** Every block of the book shown, for an analyser that splits a whole book while it starts (Kiwi). */
analyserBookText.holdsAny = (texts) => {
  const book = reader.book.peek();
  return book !== null && bookHoldsBlock(book, texts);
};

analyserBookText.blocks = async () => {
  const book = reader.book.peek();
  if (!book) return [];
  const blocks: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) blocks.push(...(await book.textBlocks(i).catch(() => [])));
  return blocks;
};

// When the shown language's analyser is loaded or unloaded, split the shown section again in place.
effect(() => {
  const { language: changed, texts } = wordSplitting.value;
  untracked(() => {
    if (changed !== null && changed === language.value) keepOpenWordThrough(() => (texts ? reader.setLanguage(changed, texts) : reader.setLanguage(changed)));
  });
});

/**
 * The table of word forms joins a verb with its particle at the end of the clause ("fängt … an" is anfangen, see
 * text/particle-verbs.ts). Once it is in, the blocks of the shown section that end a clause with a particle are split
 * again, after the marking under way: blocks marked after the table came in have their joins already.
 */
onFormTable((code) => {
  const endings = formTable(code) ? particleEndings(code) : [];
  if (endings.length === 0) return;
  const splitAgain = effect(() => {
    if (reader.marking.value) return;
    queueMicrotask(() => splitAgain());
    untracked(() => {
      const shown = language.value;
      if (primaryLanguage(shown) === code) wordSplitting.value = { count: wordSplitting.value.count + 1, language: shown, texts: endings };
    });
  });
});

/**
 * Split the words anew without losing the word whose definition is open: its
 * span is replaced, so the popup is pointed at the new one (Next and Previous
 * step from it), and looks the word up again when the split changed it.
 */
function keepOpenWordThrough(split: () => void): void {
  const was = pressedWord();
  const open = was && definition.value ? placeOf(was.span) : null;
  const before = open ? was!.span : null;
  split();
  if (!open) return;
  // The open word is near the screen, so its block is split again at once; only a word whose block is still waiting
  // has the rest of the section split now, in one go.
  let span = spanAt(open);
  if (!span || (span === before && reader.marking.peek())) {
    reader.finishMarking();
    span = spanAt(open);
  }
  // The open word's block was split as before and kept: the panel stays as it is, a phrase opened from it included
  // (Ane, 14 Dec 2026: Show the whole phrase was undone by the word opening again).
  if (!span || span === before) return;
  if (span.dataset.word === definition.value?.word) markPressed({ span, pieces: wordPieces(span) });
  else defineWord(span);
}
