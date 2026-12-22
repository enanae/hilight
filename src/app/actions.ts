import { followFirstChineseBook } from './chinese-from-book';
import type { SavedPhrase } from '../phrases/db';
/** The operations behind the buttons and shortcuts. */
import { WORD_PANEL, goesAtOnce } from '../motion';
import { ordinaryWord } from './ordinary-word';
import { OPEN_ERRORS, whyNotOpened } from './open-errors';
import { SIDE_BY_SIDE } from './use-media';
import { slipCover } from './slip';
import { assumedLine, createAssumedLine } from './assumed-line';
import { directionOf } from './book-direction';
import { nextLevelOnPath, offPath, shownLevels } from './level-order';
import { isFirstMark, tapResult } from './tap-marks';
import { dropChanged, noteQuickMark } from '../vocab/quick-marks';
import { createChapterEnd } from './chapter-end';
import { computed, effect, untracked } from '@preact/signals';
import { lookupWord } from '../dictionary/lookup';
import { peekLookup, printedForLookup } from '../dictionary/cached-lookup';
import { learnParticleVerb } from './particle-verbs';
import { hasParticleVerbs, particleEndings } from '../text/particle-verbs';
import { formTable, onFormTable } from '../forms/registry';
import { LOCKED_BOOK, openEpub } from '../epub/epub';
import { UnsafeArchiveError } from '../epub/zip';
import { createReader } from '../reader/reader';
import { isVocabularySpan } from '../reader/highlighter';
import { findStoryStart } from '../reader/story-start';
import { closePhrase, closePopup, firstPiece, openPhrase, phrase, phraseRect, previewPhrase, shownPhrase } from '../phrases/selection';
import { chunkWordsAround } from '../phrases/chunks';
import { clearWordFill, drawWordFill } from '../phrases/outline';
import { forms } from '../phrases/forms';
import { createChunkSource } from '../phrases/recognise';
import { phraseStore } from '../phrases/store';
import { blockOf, type TextRun } from '../text/blocks';
import { blockMemo, blockRuns, runPlace } from '../text/block-model';
import { normalizeWord, tokenize } from '../text/tokenizer';
import { readingOf } from '../text/word-reading';
import { loadVietnameseWords } from '../text/vietnamese-words';
import { loadHyphenatedWords } from '../text/hyphenated-words';
import { hasThaiWords, loadThaiWords } from '../text/thai-words';
import { KNOWN, UNKNOWN, type Book, type DictionaryEntry, type Level, type LevelMerge } from '../types';
import { levelOf as levelDef } from '../levels/config';
import { clearBook, loadBook, removeShelfBook,
  shelfBookForUndo,
  putBackShelfBook, renameOpenShelfBook, saveBook, saveBookPosition, shelfBookFile, shelfIdHolding, type ShelfBook } from '../vocab/db';
import { carriedPlace, editionOfBook, ownPlace, type CarriedPlace } from './edition-places';
import { placeText } from './editions';
import { asRead, assumedSlip, type AsRead } from './book-as-read';
import { charsPerPage } from './chapter-place';
import { openStory, storyProgress, storyShare } from './story-range';
import { textProgress } from '../reader/text-lengths';
import { keptPlace } from './kept-place';
import { countSavedWords } from './home-screen-invite';
import { failureKind, fileCause, isCopyOfWords, openFailure, type FailureCause, type OpenFailure } from './open-failure';
import { nameBook, titleInside, titleOf } from './book-titles';
import { isQuotaError, onRetrySaving, reportStorageProblem, saveFailed, storedOnce } from '../storage';
import { patternPicked } from './expression-here';
import { loadPatterns } from '../phrases/grammar-patterns';
import { loadGrammarLists } from '../text/grammar-lists';
import { openOnShelf, refreshShelf, removedFromShelf, shelf } from './shelf';
import { placeOf, spanAt } from './word-place';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { dropWords, forgetChange, recordChange, rowLevels } from '../vocab/changes';
import { bookHoldsBlock } from '../vocab/book-scan';
import { changedRows } from './changed-rows';
import { moveRecords } from '../practice/store';
import { characterParts } from '../text/character-parts';
import { askForWordList, asksForWordList, dropWordListQuestion, offerAnalyser, reloadForAnalyser } from './analysers';
import { analyserBookText } from '../text/analysers/index';
import { offerFormTable } from './form-tables';
import { updateDictionary } from './offline-dictionaries';
import { noteBookSpelling } from '../forms/book-spelling';
import { keepShownLevels } from './keep-shown-levels';
import { giveBackLevelsMovedOnReopening } from './moved-on-reopening';
import { giveBackMovedLevels } from './give-back-levels';
import { giveBackWronglyJoined } from './joined-back';
import { giveBackWordsInNames } from './names-given-back';
import { moveLevelsLeftOnAnotherForm, moveNounsSavedAsVerbs } from './noun-readings';
import { followVariantSpellings } from './variant-spellings';
import { allJustSaved, joinSameWords } from './join-words';
import { foldPhrasesIntoPatterns } from './fold-patterns';
import { ask } from './requests';
import { openChange, openCopies } from './copies';
import { changesSinceBackup, countWordChanges, remindIfDue } from './backup-reminder';
import { keptHereMessage, tellKeptHereNow } from './kept-here';
import type { RequestAnswerAt } from './requests';
import { lastEncounter, recordEncounter } from './encounters';
import { bookIdOf, noteBulkMark, noteDiaryLookup } from './diary';
import { askAboutBookWords } from './book-words-move';
import { exampleAround, sentenceAround } from './sentence';
import { clipAroundWord } from '../text/examples';
import { say } from './announce';
import { formatCount } from './format';
import { forgetLastTitle, lastTitle, opening, openingStep, rememberLastTitle, type OpeningFrom } from './opening';
import { bookFontReady } from '../reader/book-fonts';
import { closeLightSurfaces } from './light-surfaces';
import { clickChangesLevel, closeRing, hoverRing, showRing } from './level-ring';
import { levelLabel, levelSetBy, movedBy, setLevelBy } from './level-source';
import { gestureScheme, tapGivesMeaning } from './gesture-scheme';
import { holdTook, meaningOpened } from '../sound/feedback';
import { readOpenedAloud } from '../voice/listen';
import { beforeYouStart, offerSetupAgain, offerSortFirst } from './sort-first';
import { clearPanelMessage, definitionsFromFix, fixStep, wordTab } from './panel-state';
import { wordOpenedByTap } from './tip-events';
import { noteOpenedByTap } from './opened-by-tap';
import { matchingAt } from './forms-apart';
import {
  actionToast,
  bookKey,
  chooseBookLanguage,
  closeDialog,
  definition,
  lastLooked,
  vocabularySeek,
  dismissUndo,
  fontSize,
  justify,
  language,
  defaultBookLanguage,
  learningLanguage,
  levels,
  lineSpacing,
  markLearningAsked,
  modal,
  panel,
  openVocabularyAt,
  referenceOpen,
  referenceSplit,
  rememberBookLanguage,
  rememberedLanguage,
  rememberPosition,
  dismissToast,
  showError,
  showNotice,
  languageName,
  showUndo,
  asUpdateWork,
  tellUpdateChange,
  showWordsChanged,
  toasts,
  textLengthStore,
  vocabularyVersion,
  shownBook,
  verticalShown,
  rtlShown,
  wordSplitting,
  type DefinitionPopup,
  type LanguageSource,
  type ReadingPosition,
  type WordContext,
  type MessagePlace,
} from './state';
import { WIDER_THAN_PHONE } from '../screen-size';
import { firstClickToTell, tellFirstClick } from './tips';
import { inVerticalText } from '../text/vertical-text';
import { primaryLanguage } from '../text/word-key';

/** The saved phrases as the reader draws them; the warm-up finds them in the pages ahead with the same patterns. */
export const chunkSource = createChunkSource(phraseStore, forms);

export const reader = createReader({
  vocabulary,
  shownIn: { book: shownBook, vertical: verticalShown, rtl: rtlShown },
  // A word printed with a capital everywhere that is not an ordinary word looks like a name: never marked on its own.
  ordinaryWord,
  // Under a chapter's last line: its title, mark the rest, the warm-up for the next one; or the end of the book.
  chapterEnd: (doc) => createChapterEnd(doc),
  chapterStart: (doc) => createAssumedLine(doc),
  // A long press on a word of a saved phrase on the page offers the phrase first (its sheet has the word on its own).
  // A right-click changes the level instead when the reader swapped the mouse's gestures (Settings → Taps).
  onDefine: (span, byRightClick) => {
    if (byRightClick && !clickChangesLevel.value && isVocabularySpan(span)) {
      levelSetBy('tap', span);
      void reader.cycle(span);
      return;
    }
    if (byRightClick && findInVocabulary(span)) return;
    showMeaning(span);
  },
  chunks: chunkSource,
  // A tip or a toast in the slip covers the last lines on screen: the next page starts with them.
  coveredAtEnd: (scroller) => slipCover(scroller),
  // A drag across words tints them as it goes and opens the phrase's sheet when it ends (src/phrases/).
  onSelect: (from, to, done) => {
    picks++;
    if (!done) return previewPhrase(from, to);
    openPicked(from, to);
  },
  onSelectCancel: () => {
    picks++;
    closePhrase();
  },
  onExtend: (span) => extendSelection(span),
  // A book made in vertical text is shown that way unless the reader chose Across for it (story V4).
  verticalFor: (book) => directionOf({ title: book.title, author: book.author, vertical: true }) === 'down',
  // What lays the text out again: the first word on screen stays where it is meanwhile.
  layout: computed(() => [fontSize.value, lineSpacing.value, justify.value, referenceOpen.value, referenceSplit.value]),
  // In the word-by-word mode (a definition or a phrase's sheet open), a tap on a word moves the mode there.
  // A finger tap just beside a word opens it where a tap only shows the meaning; elsewhere it would change a word not touched.
  onTapNear: (span) => {
    // With the More menu or the Text sheet open, the tap only closes it, whatever a tap does (round E, CF10).
    if (closeLightSurfaces()) return true;
    if (!tapGivesMeaning(gestureScheme.value)) return false;
    // Another word tapped on the page is the reader's next step: the panel's message goes (story MA9).
    clearPanelMessage();
    closePhrase();
    showMeaning(span);
    return true;
  },
  onTapWord: (span, finger) => {
    // The book behind "Before you start" waits for its answer: a click there marked a word before the reader said how
    // much they know, and used up the first-click tip unseen (red team 21 Dec, L3).
    if (beforeYouStart.peek()) return true;
    // A tap on the page while the More menu or the Text sheet is open only closes it.
    if (closeLightSurfaces()) return true;
    // Another word tapped on the page is the reader's next step: the panel's message goes (story MA9).
    clearPanelMessage();
    // A finger's tap gives the meaning in the schemes that say so (the hold menu, the default); a click changes the
    // level, unless the reader swapped the mouse's gestures (Settings → Taps).
    const meaningFirst = finger ? tapGivesMeaning(gestureScheme.value) : !clickChangesLevel.value;
    // When a finger's tap marks (QM3), its own rule: a mouse click keeps the one below (QM7).
    if (finger && !meaningFirst) return markByTap(span);
    // With Vocabulary open beside the page, a click also finds the word in the list (Ane, 4 Dec): its row opens, and
    // the click still changes its level, unless the reader swapped the mouse's gestures, when it only finds the word.
    if (!finger && findInVocabulary(span)) {
      if (meaningFirst || !isVocabularySpan(span)) return true;
      levelSetBy('tap', span);
      return false;
    }
    if (finger && meaningFirst) {
      closePhrase();
      showMeaning(span);
      return true;
    }
    // The first click that marks a word opens its card too, once, with a tip on how to see a definition (tips.ts).
    const firstClick = !finger && !meaningFirst && isVocabularySpan(span) && firstClickToTell();
    if (!definition.value && !shownPhrase() && !firstClick) {
      if (meaningFirst) {
        showMeaning(span);
        return true;
      }
      // The reader then moves the word one level along (reader.ts, cycle).
      levelSetBy('tap', span);
      return false;
    }
    // Opened only for the tip: the reader asked to mark the word, not to look it up.
    if (firstClick && !definition.value && !shownPhrase()) nextOpenIsUnasked();
    movedBy('tap');
    closePhrase();
    defineWord(span);
    openedByTap(span);
    // A click with the card open (story R13) also does what a click does: the reader moves the word one level along.
    if (!finger && !meaningFirst && isVocabularySpan(span)) {
      levelSetBy('tap', span);
      if (firstClick) tellFirstClick();
      return false;
    }
    return true;
  },
  // The menu of levels (level-ring.ts): a strip beside the held word, inside the reading area.
  onRingStart: (span) => {
    const area = scrollerOf(span)?.getBoundingClientRect();
    const view = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const box = area ? { left: Math.max(area.left, view.left), top: Math.max(area.top, view.top), right: Math.min(area.right, view.right), bottom: Math.min(area.bottom, view.bottom) } : view;
    ringWord = span;
    // The word's own box (all its pieces), beside which the strip stands.
    const pieces = wordPieces(span).map((piece) => piece.getBoundingClientRect());
    const word = { left: Math.min(...pieces.map((r) => r.left)), top: Math.min(...pieces.map((r) => r.top)), right: Math.max(...pieces.map((r) => r.right)), bottom: Math.max(...pieces.map((r) => r.bottom)) };
    // On the side away from the thumb: above the word, or right of it in vertical text (whose lines run down).
    const orientation = inVerticalText(span) ? 'vertical' : 'horizontal';
    showRing(word, box, Number(span.dataset.level) || 0, levels.value.length, orientation);
    holdTook();
    return true;
  },
  onRingMove: (x, y) => hoverRing(x, y),
  // Lifting on a sector sets that level, as a tap does (all the word's forms with it).
  onRingEnd: (at) => {
    const span = ringWord;
    ringWord = null;
    const chosen = closeRing(at);
    const level = chosen === null ? undefined : shownLevels.value[chosen]?.id;
    // Lifted away from the levels: the word shakes its head, so the reader sees nothing was set (fix story S14).
    if (span && at && level === undefined) showUnchanged(span);
    if (!span || level === undefined || !span.dataset.word) return;
    void setLevelBy('ring', span, () => reader.setLevel(span, level));
  },
  gestureScheme: () => gestureScheme.value,
  inFocus: () => pressedWordSpan(),
  textLengths: textLengthStore,
  levels,
  nextLevel: nextLevelOnPath,
  // With a mouse a click moves the word on a level, unless the reader swapped the mouse's gestures (Settings → Taps).
  clickMovesOn: () => clickChangesLevel.value,
});

/** Wider than this, Vocabulary is a column beside the page, and pointing at the book searches it (story W5). */
const VOCABULARY_BESIDE_PAGE = WIDER_THAN_PHONE;

/**
 * With Vocabulary open beside the page, a right-click on a word opens no card: the list finds the word (its
 * dictionary form's row) and opens its sentence, and the word keeps its outline in the book meanwhile (story W5,
 * Ane's pick 4B). Returns whether it did.
 */
function findInVocabulary(span: HTMLElement): boolean {
  const word = span.dataset.word;
  if (panel.value !== 'vocab' || !word || !window.matchMedia(VOCABULARY_BESIDE_PAGE).matches) return false;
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
  vocabularySeek.value = { language: language.value, word, ...(window.matchMedia(SIDE_BY_SIDE).matches && { page: true }) };
  return true;
}

/**
 * A finger's tap that marks (story QM3): the word's next level by tap-marks.ts, or its definition on a Known word, a
 * name or a word with no level. A definition or a phrase open elsewhere closes, so that it never covers the word
 * just marked. A first mark is noted as still waiting for its own level (QM4). Returns true: the reader does nothing more.
 */
function markByTap(span: HTMLElement): boolean {
  const result = isVocabularySpan(span) ? tapResult(levels.value, offPath.value, Number(span.dataset.level) || 0) : 'definition';
  closePhrase();
  if (result === 'definition') {
    showMeaning(span);
    return true;
  }
  definition.value = null;
  const before = Number(span.dataset.level) || 0;
  const sentence = tappedSentence(span);
  const key = span.dataset.word;
  if (key) noteFirstMet(span, key);
  void setLevelBy('tap', span, () => reader.setLevel(span, result.level)).then(() => {
    if (isFirstMark(levels.value, before)) noteTapped(span, result.level, sentence);
  });
  return true;
}

/**
 * The sentence a word was tapped in (QM4). A heading is never noted as one: a word tapped in a chapter's title takes
 * the first sentence of the text that has it, or none.
 */
function tappedSentence(span: HTMLElement): string {
  const lang = language.value;
  if (!inHeading(span)) return sentenceAround(span, lang)?.text ?? '';
  const root = span.getRootNode() as ParentNode;
  const inText = [...root.querySelectorAll<HTMLElement>('[data-word]')].find((other) => other.dataset.word === span.dataset.word && !inHeading(other));
  return inText ? (sentenceAround(inText, lang)?.text ?? '') : '';
}

/** Whether a word is part of a chapter's (or any) heading rather than its text. */
function inHeading(span: HTMLElement): boolean {
  return span.closest('h1, h2, h3, h4, h5, h6, [role="heading"]') !== null;
}

/** Note a word a tap gave its first level, with the book, chapter and sentence it was tapped in (QM4). */
function noteTapped(span: HTMLElement, level: Level, sentence: string): void {
  const book = reader.book.peek();
  const key = span.dataset.word;
  if (!book || !key) return;
  const lang = language.value;
  noteQuickMark(lang, { word: vocabulary.levelWord(lang, key), level, book: bookIdOf(book), section: reader.sectionIndex.peek(), sentence, at: Date.now() });
}

// A word whose level changed since a tap gave it its first one leaves the note (QM4).
vocabulary.subscribe(({ language: lang }) => dropChanged(lang, (word) => vocabulary.level(lang, word)));

/** A word's meaning: the sheet of a saved phrase it is part of, else the word's own definition. */
function showMeaning(span: HTMLElement): void {
  if (openChunk(span)) return;
  defineWord(span);
  openedByTap(span);
}

/** A word the reader opened by a tap or a click on the page: told to the tips, and left out of page-turn marking. */
function openedByTap(span: HTMLElement): void {
  // A tap on a word in the text asks for that word's card, even the word whose Fix list is open (Ane, 14 Dec 2026:
  // 고래고래 and 시였다 opened on the Fix list): the Fix step ends.
  fixStep.value = false;
  definitionsFromFix.value = false;
  if (wordTab.peek() !== 'here') wordTab.value = 'here';
  wordOpenedByTap(span, reader.wordBeside);
  const word = span.dataset.word;
  if (word) noteOpenedByTap(language.value, vocabulary.levelWord(language.value, word));
}

/** Said when a finger lifts from the menu of levels away from every level. */
export const RING_CANCELLED = 'Level not changed';
/** The class that shakes a word whose level a cancelled slide left as it was (book-words.css). */
const UNCHANGED_CLASS = 'hl-unchanged';
const UNCHANGED_MS = 400;

/** A short shake of the word's pieces, and the same said to a screen reader: the slide set nothing. */
function showUnchanged(span: HTMLElement): void {
  const pieces = wordPieces(span);
  for (const piece of pieces) piece.classList.add(UNCHANGED_CLASS);
  setTimeout(() => pieces.forEach((piece) => piece.classList.remove(UNCHANGED_CLASS)), UNCHANGED_MS);
  say(`${span.textContent ?? ''}: ${RING_CANCELLED}`);
}

/** The word the ring of levels is open for. */
let ringWord: HTMLElement | null = null;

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
  const open = definition.value && pressed ? placeOf(pressed.span) : null;
  const before = open ? pressed!.span : null;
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

/** Load the current language's vocabulary; call once before anything reads levels. */
export async function loadVocabulary(): Promise<void> {
  await vocabulary.load(language.value);
  vocabularyVersion.value++;
}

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
  if (book) {
    offerAnalyser(code);
    void useFormTable(code);
    // A correction of the book's language: the words marked in it are still in the old one's (F3, red team 21 Dec).
    if (before !== code) void askAboutBookWords(bookIdOf(book), before, code);
  }
}

async function switchLanguage(code: string): Promise<void> {
  await vocabulary.load(code);
  if (code !== language.value) dismissUndo();
  language.value = code;
  vocabularyVersion.value++;
  definition.value = null;
  reader.setLanguage(code);
}

// ─── Opening and closing books ───────────────────────────────────────

/** How many files the reader has chosen; restoreLastBook gives way to one chosen while it reads the database. */
let fileOpens = 0;

/** Said when more than one file is dropped or chosen at once. */
export const ONE_BOOK_AT_A_TIME = 'Only one book can open at a time. Opened the first file.';

/** Open the first of the files the user chose or dropped; with more than one, a notice says the others were left. */
export function openBookFiles(files: ArrayLike<File>): void {
  const first = files[0];
  if (!first) return;
  void openBookFile(first);
  if (files.length > 1) showNotice(ONE_BOOK_AT_A_TIME);
}

/**
 * Open a file the user chose or dropped. `language`, when given, is the
 * book's language as the app knows it (a starter book's), taken over the
 * book's own label unless the reader chose another for this book before.
 */
export async function openBookFile(file: File, language?: string, from: OpeningFrom = 'files'): Promise<void> {
  const mine = ++fileOpens;
  // A question asked for a book still opening is about that book: this one replaces it.
  dropWordListQuestion();
  // A file chosen while this one was still being read wins: this one is left, and the opening shown is the other's.
  const overtaken = () => fileOpens !== mine;
  openFailure.value = null;
  dropOpenErrors();
  // A starter book's title is known before its file is read: it stays.
  const known = from === 'starter' ? (opening.peek()?.title ?? null) : null;
  opening.value = { title: known, step: 'unpack', first: reader.book.value === null || (opening.peek()?.first ?? false), file: { name: file.name.replace(/\.epub$/i, ''), from, size: file.size } };
  // A Kindle file, a PDF or another file that is not an epub, by its first bytes or its name (story O4).
  const cause = await fileCause(file);
  if (overtaken()) return;
  if (cause === 'other') return (await isCopyOfWords(file)) ? openCopyInstead(file) : failToOpen(file, 'other');
  // A book dropped while Settings, Help or Practice is open opens in front, not hidden behind the place left open over
  // the book before (red team, 21 Dec 2026). A file that is not a book leaves the reader where they are. Before you
  // start belongs to an opening and is left to it.
  if (modal.peek() !== null && modal.peek() !== 'before') closeDialog();
  const made = cause !== 'epub';
  if (made) {
    // A PDF, a Kindle book, a text file or subtitles is made into an epub on the device, then opens like one.
    // Offline, the code that does it may not be stored yet: the file is fine, and opens with Try again (N-reading-02).
    const original = file;
    const again = { retry: async () => (void openBookFile(original, language, from), false) };
    const convert = await import('../import/convert').catch(() => null);
    if (overtaken()) return;
    if (!convert) return failToOpen(file, 'offline', again);
    const epub = await convert.fileAsEpub(file, cause);
    if (overtaken()) return;
    if (typeof epub === 'string') return failToOpen(file, epub, epub === 'offline' ? again : {});
    file = epub;
  }
  let locked = false;
  const book = await readEpub(file, undefined, () => (locked = true));
  if (overtaken()) return;
  if (locked) return failToOpen(file, 'locked');
  if (!book) {
    opening.value = null;
    return;
  }
  const hasText = await bookHasText(book);
  if (overtaken()) return;
  if (!hasText) {
    // The book stays closed (or the one open stays open): there is nothing here to read.
    const pictures = await picturesIn(book);
    if (overtaken()) return;
    book.close();
    return failToOpen(file, 'pictures', { pictures });
  }
  // A book whose label is only its file's name is named by the title inside it (story O2), unless the reader named it.
  // A book HiLight made from another kind of file already has the best title there is: the file's own, else its name.
  if (!made && titleOf(book) === book.title) {
    const inside = await titleInside(book, file.name);
    if (overtaken()) return;
    if (inside) nameBook(book, inside);
  }
  openingStep('start', { title: titleOf(book) });
  // The book open now is left where the reader is.
  saveReadingPosition();
  let at: ReadingPosition | undefined;
  let keptOnShelf: (kept: boolean) => void = () => {};
  let firstOpen: AsRead | null = null;
  let openedIn: string | null = null;
  let carried: CarriedPlace | null = null;
  try {
    if (language) rememberLanguageOnce(book, language);
    const choice = await bookLanguage(book);
    const lang = choice.language;
    openedIn = lang;
    if (overtaken()) return;
    await switchLanguage(lang);
    if (lang === 'zh') await followFirstChineseBook(book);
    // The first Japanese, Chinese or Korean book asks about the word list before its first page (story O3).
    if (asksForWordList(lang)) {
      await askForWordList(lang, { title: titleOf(book), author: book.author });
      if (overtaken()) return;
    }
    // A book read before opens where it was left; a book from Project Gutenberg opens past its notice and title pages.
    // Each edition of a book keeps its own place; another edition's place is found here by its text (R22, graham-1).
    const key = bookKey(book);
    const keptId = key === null ? null : await shelfIdHolding(key, file).catch(() => null);
    const own = key === null ? null : await ownPlace(book, key, keptId);
    const remembered = own && own.sectionIndex < book.sectionCount ? own : null;
    carried = key === null || remembered ? null : await carriedPlace(book, key, keptId).catch(() => null);
    const start = remembered || carried?.at ? null : await findStoryStart(book, lang);
    if (overtaken()) return;
    at = remembered ?? carried?.at ?? (start ? { sectionIndex: start.sectionIndex, textOffset: start.textOffset, scrollFraction: 0 } : undefined);
    firstOpen = remembered || carried ? null : { language: lang, source: choice.source, tag: book.language, start };
    keptOnShelf = awaitKeeping();
    openingStep('mark');
    await showBook(book, at, overtaken);
  } catch (error) {
    keptOnShelf(false);
    throw error;
  } finally {
    if (!overtaken()) opening.value = null;
  }
  if (overtaken()) {
    keptOnShelf(false);
    return;
  }
  sayWhatWasAssumed(firstOpen, at?.sectionIndex ?? 0, from !== 'starter');
  if (carried) sayOtherEdition(book, carried);
  if (openedIn) void offerSortFirst(openedIn, firstOpen !== null);
  const keep = (): Promise<boolean> => keepOnShelf(book, file, file.name, at, () => failToOpen(file, 'full', { retry: keep }));
  void keep().then(keptOnShelf);
}

/**
 * The book opened is another edition of one read before (R22, graham-1): say so, and whether the place from the other
 * copy was found in it. When it was not, the chapter of the same name is offered.
 */
function sayOtherEdition(book: Book, carried: CarriedPlace): void {
  const title = titleOf(book);
  const kept = 'Each copy keeps its own place.';
  if (carried.at) return showNotice(`Opened where you were in your other copy of ${title}.`, `This file is a different edition of the book. ${kept}`);
  const missing = `Could not find your place from your other copy of ${title} in this edition.`;
  const was = carried.from ? `You were in ${carried.from}.` : '';
  const chapter = carried.chapter;
  if (!chapter?.location) return showNotice(missing, [was, `This copy opened at its start. ${kept}`].filter(Boolean).join(' '));
  const location = chapter.location;
  actionToast.value = {
    message: missing,
    detail: `${was} In this edition, the chapter you were in is ${chapter.label.trim()}.`.trim(),
    label: 'Go to that chapter',
    run: () => {
      if (reader.book.peek() !== book) return;
      void reader.goTo(location).then(saveReadingPosition);
    },
  };
}

/** Say, in the page's place, why a file did not open and what to do next (story O4). */
/** A copy of the reader's words, opened as a book: shown first and opened if they say so, as from Copies of your words. */
async function openCopyInstead(file: File): Promise<void> {
  opening.value = null;
  const { openCopyFile } = await import('./copies');
  // With no book open the language of the copy can be switched to at once, as on the start page.
  await openCopyFile(file, reader.book.peek() ? undefined : changeLanguage);
}

function failToOpen(file: File, cause: FailureCause, more: Partial<OpenFailure> = {}): void {
  opening.value = null;
  openFailure.value = { cause, file: { name: file.name, kind: failureKind(file.name, cause), size: file.size }, ...more };
}

/** How many pictures a book has, in all its sections. */
async function picturesIn(book: Book): Promise<number> {
  let count = 0;
  for (let i = 0; i < book.sectionCount; i++) count += ((await book.section(i).catch(() => null))?.html.match(/<(img|image)\b/giu) ?? []).length;
  return count;
}

/**
 * The line after a book's first opening saying what HiLight decided, when it differs from the file, with Change (stories
 * O2 and MA5): in the book, above the chapter it opened at, so nothing covers the page as a book opens. A free book
 * from the start page says nothing: HiLight chose its language and its first page itself, so nothing differs from what
 * the reader picked, and "Skipped 1 page before it" in a reader's very first book only puzzled them (first-hour walk,
 * 9 Dec). Its decisions stay in "This book, as HiLight read it".
 */
function sayWhatWasAssumed(read: AsRead | null, sectionIndex: number, sayIt = true): void {
  asRead.value = read;
  const slip = sayIt && read && assumedSlip(read, charsPerPage());
  assumedLine.value = slip ? { ...slip, sectionIndex } : null;
}

/** The title the reader gives the open book in "This book, as HiLight read it": shown at once, and on the shelf. */
export function renameOpenBook(title: string): void {
  const book = reader.book.peek();
  if (!book) return;
  nameBook(book, title);
  rememberLastTitle(titleOf(book));
  void renameOpenShelfBook(titleOf(book)).then((found) => found && refreshShelf(), () => {});
}

/**
 * Say, from the time a book is shown, whether it is on the shelf yet: a
 * reload to start an analyser (see reloadForAnalyser) waits for that, so that
 * the page opens this book again and not the one before. Returns the answer's setter.
 */
function awaitKeeping(): (kept: boolean) => void {
  let answer: (kept: boolean) => void = () => {};
  const kept = new Promise<boolean>((resolve) => (answer = resolve));
  reloadForAnalyser.shownBookKept = () => kept;
  return answer;
}

/**
 * Put the book shown first on the shelf, so that a reload resumes it and the
 * start screen lists it. Failing to keep it is harmless, except that the
 * reader is told when there was no room for it.
 */
function keepOnShelf(book: Book, file: Blob, name: string, at?: { sectionIndex: number; scrollFraction: number }, onFull?: () => void): Promise<boolean> {
  const place = at ?? { sectionIndex: 0, scrollFraction: 0 };
  return saveBook({
    id: bookKey(book) ?? name,
    name,
    title: titleOf(book) || name,
    author: book.author,
    language: language.value,
    sectionCount: book.sectionCount,
    ...place,
    file,
  }).then(
    ({ id, removed }) => {
      openOnShelf.value = { book, id };
      refreshShelf();
      if (removed.length > 0) showNotice(roomMadeMessage(removed), roomMadeDetail(removed.length));
      return true;
    },
    (error: unknown) => {
      if (isQuotaError(error)) {
        if (onFull) onFull();
        else reportStorageProblem('book-not-kept');
      }
      return false;
    },
  );
}

/**
 * The browser had no room for the book opened, so the books opened longest ago were
 * taken off Recent books (B3: this happened without a word). Their words and places in other books stay.
 */
export function roomMadeMessage(removed: string[]): string {
  const named = removed.length === 1 ? removed[0] : `${removed.slice(0, -1).join(', ')} and ${removed.at(-1)}`;
  return `The browser was short of space, so ${named} ${removed.length === 1 ? 'was' : 'were'} taken off Recent books to make room for this book.`;
}
/** What the reader keeps and how to get those books back. */
export function roomMadeDetail(count: number): string {
  return count === 1 ? 'Your words are kept. To read that book again, open its file.' : 'Your words are kept. To read those books again, open their files.';
}

/** A book on the start screen whose stored copy is gone. */
export const SHELF_BOOK_GONE = 'This book is no longer saved in the browser. Open the book file again to keep reading from where you were.';

/** Open a book from the shelf (the start screen's recent books), where it was left. */
export async function openShelfBook(entry: Pick<ShelfBook, 'id' | 'name'>): Promise<void> {
  const file = await shelfBookFile(entry.id).catch(() => null);
  if (!file) {
    showError(SHELF_BOOK_GONE);
    await removeShelfBook(entry.id).catch(() => {});
    refreshShelf();
    return;
  }
  await openBookFile(new File([file], entry.name, { type: file.type }), undefined, 'device');
}

/** Take a book off the shelf; its words and its place are kept. */
export async function removeFromShelf(id: string): Promise<void> {
  // Kept first, so that the × (which takes it off at once, R17 Leo) can be undone.
  const kept = await shelfBookForUndo(id).catch(() => null);
  // The last book gone, the start page welcomes a new reader and has no row to say it in: the Undo is a toast then.
  const lastBook = shelf.peek().length <= 1;
  await removeShelfBook(id).catch(() => {});
  refreshShelf();
  if (kept) {
    // In the book's own row of Your books (MA4), which stays where the book was.
    removedFromShelf.value = { book: kept.entry, index: kept.index };
    showUndo(
      `Removed ${kept.entry.title || kept.entry.name} from Recent books.`,
      async () => {
        await putBackShelfBook(kept);
        refreshShelf();
      },
      lastBook ? undefined : { place: 'shelf-row', key: id },
    );
  }
}

/** Whether any section of the book has a letter in it (a book of pictures only has none). */
async function bookHasText(book: Book): Promise<boolean> {
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    if (blocks.some((block) => /[\p{L}\p{N}]/u.test(block))) return true;
  }
  return false;
}

/** Keep a language for the book unless one is kept already (the reader's own choice wins). */
function rememberLanguageOnce(book: Book, code: string): void {
  const key = bookKey(book);
  if (key && !rememberedLanguage(key)) rememberBookLanguage(key, code);
}

/** The language to open a book in (see chooseBookLanguage), and where it came from: the slip says so when HiLight chose it (story O2). */
async function bookLanguage(book: Book): Promise<{ language: string; source: LanguageSource }> {
  const key = bookKey(book);
  const remembered = key === null ? null : rememberedLanguage(key);
  // The sample is only read when there is no remembered choice.
  const sample = remembered ? '' : await textSample(book);
  const choice = chooseBookLanguage({ remembered, tag: book.language, sample, current: defaultBookLanguage.value ?? learningLanguage.value });
  if (key && choice.source === 'remembered') rememberBookLanguage(key, choice.language);
  return choice;
}

const SAMPLE_PARTS = 5;
const SAMPLE_PART_CHARS = 1000;

/** Text from the first non-empty section of each fifth of the book, up to 1,000 characters from the middle of each, past its front matter. */
async function textSample(book: Book): Promise<string> {
  const parts: string[] = [];
  for (let part = 0; part < SAMPLE_PARTS; part++) {
    const end = Math.floor(((part + 1) * book.sectionCount) / SAMPLE_PARTS);
    for (let i = Math.floor((part * book.sectionCount) / SAMPLE_PARTS); i < end; i++) {
      const text = (await book.textBlocks(i).catch(() => [])).join(' ');
      if (!text) continue;
      const middle = Math.max(0, Math.floor((text.length - SAMPLE_PART_CHARS) / 2));
      parts.push(text.slice(middle, middle + SAMPLE_PART_CHARS));
      break;
    }
  }
  return parts.join(' ');
}

export const RESTORE_FAILED = 'Could not reopen your last book. Open the file again to keep reading where you left off.';

/**
 * Reopen the book that was open when the page was last closed, where it was
 * left. A stored file that cannot be read any more (the browser evicted it,
 * or the record is damaged) is forgotten, and the upload screen stays.
 */
export async function restoreLastBook(): Promise<void> {
  // A file chosen before the restore began (on a slow phone, while the words were still loading) wins outright.
  if (fileOpens > 0) return;
  const opens = fileOpens;
  const title = lastTitle();
  // Forgotten only while it is the title seen at the start: another tab may have kept a newer one meanwhile.
  const forget = () => {
    if (lastTitle() === title) forgetLastTitle();
  };
  const saved = await loadBook().catch(() => null);
  // A file the reader chose meanwhile wins; its opening and its title are left alone.
  if (fileOpens !== opens) return;
  if (!saved) {
    // The title was kept but the book was not (storage was cleared, or the record never written): the start screen.
    opening.value = null;
    forget();
    return;
  }
  openingStep('unpack', { first: true, file: { name: (saved.name ?? opening.peek()?.title ?? '').replace(/\.epub$/i, ''), from: 'device', size: saved.file.size } });
  const book = await readEpub(saved.file, RESTORE_FAILED);
  if (!book) {
    opening.value = null;
    forget();
    (saved.id === undefined ? clearBook() : removeShelfBook(saved.id)).then(refreshShelf, () => {});
    return;
  }
  // Its place is kept: no start to find.
  openingStep('mark', { title: titleOf(book) });
  // Stored already: a reload opens it again.
  reloadForAnalyser.shownBookKept = () => Promise.resolve(true);
  if (saved.id !== undefined) openOnShelf.value = { book, id: saved.id };
  try {
    await showSavedBook(book, saved);
  } finally {
    opening.value = null;
  }
  void offerSetupAgain(language.value);
  // A book kept by a version before the shelf moves onto it.
  if (saved.id === undefined) keepOnShelf(book, saved.file, saved.name, reader.position());
}

async function showSavedBook(book: Book, saved: ReadingPosition & { id?: string }): Promise<void> {
  // The per-book place is written at once when the page is hidden; the stored book's record is written in the
  // background and may not have finished before the page went away, so it can be older.
  const key = bookKey(book);
  const { sectionIndex, scrollFraction, textOffset, lineShift } = (key === null ? null : await ownPlace(book, key, saved.id ?? null)) ?? saved;
  const placed = Number.isInteger(sectionIndex) && sectionIndex >= 0 && sectionIndex < book.sectionCount && Number.isFinite(scrollFraction);
  // lineShift: the first word's line sat part of a line below the top; reopening puts it back there, not at the top.
  const shift = lineShift === undefined ? {} : { lineShift };
  await showBook(book, placed ? { sectionIndex, scrollFraction: Math.min(1, Math.max(0, scrollFraction)), textOffset, ...shift } : undefined);
}

/** A book file that would unpack to more than a device can hold (a "zip bomb"). */
export const UNSAFE_BOOK = 'This book file looks damaged or unsafe, so HiLight did not open it. Download the book again, or try another copy of it.';


/** A file chosen after one that could not be read: what was said about that one no longer applies. */
function dropOpenErrors(): void {
  for (const toast of toasts.peek()) if (toast.kind === 'error' && (OPEN_ERRORS.includes(toast.message) || toast.message === UNSAFE_BOOK)) dismissToast(toast);
}

/** Open `file` as a book; on failure say why (`failed`, when given, says it instead). */
async function readEpub(file: Blob, failed?: string, onLocked?: () => void): Promise<Book | null> {
  try {
    return await openEpub(file);
  } catch (error) {
    // By its name: the tests' stand-in for the epub reader has no LockedBookError.
    if (error instanceof Error && error.name === LOCKED_BOOK && onLocked) {
      onLocked();
      return null;
    }
    console.error('[hilight] could not open epub:', error);
    showError(error instanceof UnsafeArchiveError ? UNSAFE_BOOK : (failed ?? whyNotOpened(error)));
    return null;
  }
}

async function showBook(book: Book, at?: ReadingPosition, overtaken: () => boolean = () => false): Promise<void> {
  // Started first, and waited for with the rest, so that the page is split with it from the start.
  const wordList = loadWordList(language.value);
  // The book's face first, so that its lines do not move under the reader's finger when it arrives.
  const [listInTime] = await Promise.all([
    inTime(wordList, WORD_LIST_WAIT_MS),
    vocabulary.load(language.value),
    openingText(book, at).then((text) => bookFontReady(language.value, text)),
    loadGrammarLists(language.value),
  ]);
  // Another file chosen while these loaded is the one to show: this book, shown now, would take its place (a large
  // book chosen right after a small one, on a busy machine: the small one stayed).
  if (overtaken()) return;
  panel.value = null;
  definition.value = null;
  lastLooked.value = null;
  dismissUndo();
  try {
    await reader.open(book, language.value, at);
  } finally {
    opening.value = null;
  }
  rememberLastTitle(titleOf(book));
  // Opening a book tells the start screen the language being learned.
  markLearningAsked();
  // The panel may have been opened while the book was loading.
  panel.value = null;
  // The book is shown with the browser's splitting until the analyser, if any, has loaded.
  offerAnalyser(language.value);
  // Fetched in the background; the page takes the forms' levels when it is in use.
  void useFormTable(language.value);
  // Read in the background too: whether the book is in an older spelling (Hamsun's "gik", "efter").
  void noteBookSpelling(book, language.value);
  // A dictionary downloaded before the site rebuilt it is replaced in the background, the old one answering meanwhile.
  void updateDictionary(language.value).catch((error: unknown) => console.warn('[hilight] the downloaded dictionary could not be updated:', error));
  // Only a list that came too late for the first split splits the page again: splitting a long novel's page a second
  // time kept it busy 9 to 10 s more on a phone 4x slower (red-team walk, 22 Dec 2026).
  if (!listInTime) {
    void wordList.then((changed) => {
      if (changed) wordSplitting.value = { count: wordSplitting.value.count + 1, language: language.value };
    });
  }
}

/** How long a book waits for its language's word list before it is shown without it, ms: the list is a file of the app's own. */
const WORD_LIST_WAIT_MS = 3000;

/** Whether `work` is done within `ms`. */
function inTime(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const late = setTimeout(() => resolve(false), ms);
    void work.then(
      () => {
        clearTimeout(late);
        resolve(true);
      },
      () => resolve(false),
    );
  });
}

/** The text of the section a book opens at, without its markup, or '' when it cannot be read. */
async function openingText(book: Book, at?: ReadingPosition): Promise<string> {
  const section = await book.section(at?.sectionIndex ?? 0).catch(() => null);
  return section?.html.replace(/<[^>]*>/gu, '') ?? '';
}

/**
 * Vietnamese: load the list of words of more than one syllable (text/vietnamese-words.ts); French and Portuguese: the
 * list of words written with a hyphen (text/hyphenated-words.ts); Thai: fetch the list of compounds the browser cuts
 * in two (text/thai-words.ts). Resolves true when one newly came into use.
 */
async function loadWordList(code: string): Promise<boolean> {
  const base = primaryLanguage(code);
  const [syllables, hyphens, compounds] = await Promise.all([
    base === 'vi' ? loadVietnameseWords() : false,
    loadHyphenatedWords(code),
    base === 'th' && !hasThaiWords() ? loadThaiWords() : false,
  ]);
  return syllables || hyphens || compounds;
}

/**
 * Fetch and use the language's table of forms; once it is in use, give back levels an earlier version moved wrongly,
 * and join words saved under two apostrophes ("don’t" and "don't").
 */
async function useFormTable(code: string): Promise<void> {
  // The What's new card and the line's offers wait until this one-time work is done (state.ts, asUpdateWork).
  await asUpdateWork(() => formTableWork(code));
}

async function formTableWork(code: string): Promise<void> {
  await offerFormTable(code);
  await giveBackMovedLevels(code).catch((error: unknown) => console.error('[hilight] could not give levels back:', error));
  await giveBackWronglyJoined(code).catch((error: unknown) => console.error('[hilight] could not give wrongly joined words back:', error));
  try {
    giveBackWordsInNames(code);
  } catch (error) {
    console.error('[hilight] could not give back words ignored with a name:', error);
  }
  await moveNounsSavedAsVerbs(code).catch((error: unknown) => console.error('[hilight] could not move nouns saved as verbs:', error));
  await moveLevelsLeftOnAnotherForm(code).catch((error: unknown) => console.error('[hilight] could not move levels left on another form:', error));
  await giveBackLevelsMovedOnReopening(code).catch((error: unknown) => console.error('[hilight] could not give back levels moved on reopening:', error));
  // After the moves above, which are of words that followed another one before.
  await keepShownLevels(code).catch((error: unknown) => console.error('[hilight] could not keep the levels words showed:', error));
  await joinSameWords(code).catch((error: unknown) => console.error('[hilight] could not join spellings of one word:', error));
  await foldPhrasesIntoPatterns(code).catch((error: unknown) => console.error('[hilight] could not fold saved phrases into their grammar patterns:', error));
}

export function closeBook(): void {
  saveReadingPosition();
  reader.close();
  panel.value = null;
  modal.value = null;
  definition.value = null;
  referenceOpen.value = false;
  dismissUndo();
  assumedLine.value = null;
  opening.value = null;
  forgetLastTitle();
  // The book's end may have been on screen: the footline it darkened goes back to its own tone (chapter-end.tsx).
  document.documentElement.removeAttribute('data-book-end-in-view');
  clearBook().then(refreshShelf, () => {});
}

/** Remember where the reader is, for restoreLastBook() and the shelf, and per book for opening it again (see openBookFile). */
export function saveReadingPosition(): void {
  const book = reader.book.value;
  if (!book) return;
  // While a section loads, the scroll position is the previous section's: saved once it is shown.
  if (reader.busy.value) {
    const stop = reader.busy.subscribe((busy) => {
      if (busy) return;
      stop();
      if (reader.book.value === book) saveReadingPosition();
    });
    return;
  }
  // After a look the reader has not read on from (Open in book), the place left stays the saved one (R21, graham-7).
  const kept = keptPlace.peek()?.onlyLooking ? keptPlace.peek() : null;
  const position = kept?.place ?? reader.position();
  // How far, counted by the text now (reader.ts, textFraction): the bar's figure may still be the one counted by the
  // scroll while the section's words were being found, when the reader has not scrolled since (R23 nina-10).
  const lengths = reader.sectionLengths?.peek() ?? null;
  const fresh = !kept && lengths && reader.placeInSection ? textProgress(lengths, position.sectionIndex, reader.placeInSection()) : null;
  const progress = kept ? (kept.progress ?? null) : (fresh ?? reader.progress.value);
  const story = kept ? null : fresh !== null && openStory.peek() ? storyShare(fresh, lengths!, openStory.peek()!) : storyProgress.peek();
  // On the shelf's copy of this very file: none yet while the book just opened is being kept (R22, graham-1).
  const onShelf = openOnShelf.peek();
  if (onShelf?.book === book) {
    placeWaiting = { book, write: () => saveBookPosition(position.sectionIndex, position.scrollFraction, progress, story, position.textOffset, onShelf.id) };
    void writePlace();
  }
  const key = bookKey(book);
  if (key) rememberPosition(key, position, { edition: editionOfBook(book), ...(kept ? {} : textOnScreen()) });
}

/** The text at the top of the screen and its chapter, kept with the place to find it in another edition (R22, graham-1). */
function textOnScreen(): { sentence?: string; chapter?: string } {
  // Optional: the tests' stand-ins for the reader may not have them.
  const first = reader.firstWordOnScreen?.() ?? null;
  const chapter = reader.partLabel?.peek()?.trim() || undefined;
  if (!first) return chapter ? { chapter } : {};
  const range = first.ownerDocument.createRange();
  range.setStartBefore(first);
  range.setEndAfter(blockOf(first));
  const sentence = placeText(range.toString()) || undefined;
  return { ...(sentence && { sentence }), ...(chapter && { chapter }) };
}

/** The open book's place, until it is stored: a place that could not be stored is written again once there is room (R22 mats-1). */
let placeWaiting: { book: Book; write: () => Promise<void> } | null = null;

/** Store the waiting place; true when nothing waits any more. */
async function writePlace(): Promise<boolean> {
  const waiting = placeWaiting;
  if (!waiting) return true;
  // Another book is open now: its own place is written as it is read.
  if (reader.book.peek() !== waiting.book) {
    placeWaiting = null;
    return true;
  }
  try {
    await waiting.write();
  } catch (error) {
    saveFailed('place', error);
    return false;
  }
  if (placeWaiting === waiting) placeWaiting = null;
  storedOnce();
  return true;
}
onRetrySaving(writePlace);

// ─── Words ───────────────────────────────────────────────────────────

/** Where each language's analyser takes its glosses from, named under the gloss in the popup. */
const GLOSS_SOURCES: Record<string, string> = { zh: 'CC-CEDICT' };

/** Marks the word whose definition is open, on all its pieces. */
const PRESSED_CLASS = 'hl-pressed';

/** The word whose definition is open: the span pressed and all its pieces. Kept only while the popup is open. */
let pressed: { span: HTMLElement; pieces: HTMLElement[] } | null = null;

/** The frame that draws the pressed word's fill, if one is waiting. */
let fillFrame = 0;

function markPressed(next: typeof pressed): void {
  for (const piece of pressed?.pieces ?? []) piece.classList.remove(PRESSED_CLASS);
  pressed = next;
  for (const piece of next?.pieces ?? []) piece.classList.add(PRESSED_CLASS);
  showPressedFill();
}

/**
 * The soft ink fill around the pressed word, from its first piece to its last
 * (selection story SL3). Taken away at once; drawn in the next frame's own
 * layout, as the handles are (end-handles.ts), so that opening the word's panel
 * does not lay the chapter out an extra time.
 */
function showPressedFill(): void {
  if (fillFrame) cancelAnimationFrame(fillFrame);
  fillFrame = 0;
  // Gone at once when no word is pressed. From one word to the next (Next word) the fill drawn is moved in the next
  // frame, before anything is painted: taken out of the book's text and put back at each word, it made the browser
  // lay the whole chapter out again (Ane, 21 Dec 2026: lag at Next word in a long chapter).
  if (!pressed) {
    clearWordFill();
    return;
  }
  const draw = () => {
    fillFrame = 0;
    const first = pressed?.pieces[0];
    const last = pressed?.pieces.at(-1);
    if (first?.isConnected && last?.isConnected) drawWordFill(first, last);
    else clearWordFill();
  };
  if (typeof requestAnimationFrame !== 'function') draw();
  else fillFrame = requestAnimationFrame(draw);
}

/** Cancels the lookup of the open popup's word, which nothing needs once the popup closes or shows another word. */
let lookupController: AbortController | null = null;

// The mark goes when the popup closes, and its lookup is cancelled.
effect(() => {
  if (definition.value) return;
  untracked(() => markPressed(null));
  lookupController?.abort();
  lookupController = null;
});

// The outline of a word found in Vocabulary goes when Vocabulary closes.
effect(() => {
  if (panel.value === 'vocab' || definition.value) return;
  untracked(() => markPressed(null));
});

/** The word whose card opened its Vocabulary word page on a computer (WP12): its card opens again when Vocabulary closes. */
let openedFromCard: HTMLElement | null = null;

/**
 * Open in Vocabulary on a phrase's low panel: the panel goes and Vocabulary opens on the phrase's page. A phrase not
 * saved yet (`unsaved`, the row it would be saved as) opens on its page too, still unsaved: it is saved only when a
 * level is picked (Ane, 4 Dec and 10 Dec).
 */
export function openPhraseInVocabulary(text: string, id: string, unsaved?: SavedPhrase): void {
  goesAtOnce(WORD_PANEL);
  closePhrase();
  panel.value = 'vocab';
  vocabularySeek.value = { language: language.value, word: text, phraseId: id, page: true, ...(unsaved && { phraseRow: unsaved }) };
}

/**
 * "Open in Vocabulary" on a computer's word card (WP12): the card closes and the word's Vocabulary word page opens in
 * the right-hand column, the book staying still. Closing Vocabulary (Esc) comes back to the same word, its card open.
 */
export function openCardInVocabulary(): void {
  const span = pressedWordSpan();
  const word = definition.value?.word;
  if (!word) return;
  // Vocabulary comes up over the word panel: the panel goes at once, under it, rather than sink away as it rises.
  goesAtOnce(WORD_PANEL);
  closePopup();
  openedFromCard = span;
  openVocabularyAt(word, true);
}

effect(() => {
  if (panel.value !== null) return;
  const span = openedFromCard;
  openedFromCard = null;
  if (!span?.isConnected) return;
  // The book widens again as Vocabulary closes: the card opens once the word has stopped moving, so that it opens at it.
  let last = '';
  let frames = 0;
  const settle = () => {
    if (!span.isConnected || untracked(() => definition.value) || panel.peek() !== null) return;
    const box = span.getBoundingClientRect();
    const now = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)}`;
    if (now === last || ++frames > 60) return defineWord(span);
    last = now;
    requestAnimationFrame(() => requestAnimationFrame(settle));
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(settle);
  else defineWord(span);
});

/** The span of the open popup's word, or null when it is not on the page any more. */
export function pressedWordSpan(): HTMLElement | null {
  return pressed?.span.isConnected ? pressed.span : null;
}

/** Where the word of the open popup is on screen now, or null when it is not on the page any more. */
export function pressedWordRect(): DOMRect | null {
  return pressed?.span.isConnected ? pressed.span.getBoundingClientRect() : null;
}

/** The words of the fixed expression or grammar pattern the open popup's word is read inside, while its panel shows it. */
let pressedExpression: readonly HTMLElement[] | null = null;

/** Set while the popup's word shows the meaning of the expression it is read inside; null once it does not. */
export function showExpressionOfPressed(words: readonly HTMLElement[] | null): void {
  pressedExpression = words;
}

/**
 * The box around the whole expression the open popup's word is read inside, on screen: the sheet keeps it clear, so
 * that the reader sees the whole of 趁河馬從水裡出來吃草的時候 above its panel, not only 趁 (Ane, 17 Dec 2026). Null
 * when the word is read alone.
 */
export function pressedExpressionRect(): DOMRect | null {
  if (!pressed?.span.isConnected || !pressedExpression?.includes(pressed.span)) return null;
  return phraseRect([...pressedExpression]);
}

/** The sentence of the open popup's word, its spans found once per word: the card keeps clear of it. */
let sentenceOf: { span: HTMLElement; spans: HTMLElement[] } | null = null;

/** The box around the lines of the open popup's sentence on screen, or null without one. */
export function pressedSentenceRect(): { left: number; top: number; right: number; bottom: number } | null {
  if (!pressed?.span.isConnected) return null;
  const span = pressed.span;
  if (sentenceOf?.span !== span) sentenceOf = { span, spans: sentenceAround(span, language.value)?.spans ?? [span] };
  let box: { left: number; top: number; right: number; bottom: number } | null = null;
  for (const piece of sentenceOf.spans) {
    if (!piece.isConnected) continue;
    const r = piece.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    box = box ? { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }
  return box;
}

/** The element that scrolls the word of the open popup: the reader's scroller, outside the book's shadow root. */
export function pressedWordScroller(): HTMLElement | null {
  return pressed?.span.isConnected ? scrollerOf(pressed.span) : null;
}

/** The reader's scroller that holds a word span, outside the book's shadow root. */
export function scrollerOf(span: HTMLElement): HTMLElement | null {
  const root = span.getRootNode();
  const start = root instanceof ShadowRoot ? root.host : span;
  return start.closest<HTMLElement>('.epub-scroller');
}

/** Drags that ended or moved on: a pick whose patterns arrive after the next one began is let go. */
let picks = 0;

/**
 * Open the sheet of the words a drag picked. Words picked inside a grammar pattern take in all of the pattern's words on
 * the page (Ane, 13 Dec: "vuelto a perder" was a phrase of its own, without its "he"), and are saved as those words, the
 * pattern shown beside them (walks of 21 Dec 2026: a phrase picked by hand is saved as picked). The language's
 * patterns are read first: at once once they have arrived.
 */
function openPicked(from: HTMLElement, to: HTMLElement): void {
  const pick = picks;
  const lang = language.value;
  void loadPatterns(lang).then(() => {
    if (pick !== picks || lang !== language.value) return;
    const pattern = patternPicked(from, to, lang);
    if (pattern?.pattern) openPhrase(pattern.firstSpan, pattern.lastSpan, { inPattern: pattern.pattern });
    else openPhrase(from, to);
  });
}

/**
 * Shift+click, or Shift with an arrow, on `span`: `from` (the open phrase's
 * first word, else the open word) becomes a phrase ending at `span`; back to
 * that word's definition when only it is left. False when neither is open.
 */
export function extendSelection(span: HTMLElement, from: HTMLElement | null = shownPhrase()?.anchor ?? pressedWordSpan()): boolean {
  if (!from) return false;
  if (!openPhrase(from, span)) defineWord(from);
  return true;
}

/**
 * Open the sheet of the saved phrase drawn around a word span (a chunk), with
 * that word offered on its own.
 * False when the word is in no chunk.
 */
export function openChunk(span: HTMLElement): boolean {
  const chunk = chunkWordsAround(span);
  if (!chunk) return false;
  const pressed = firstPiece(span);
  const opened = openPhrase(chunk.words[0]!, chunk.words.at(-1)!, { pressed, savedId: chunk.id });
  if (opened) readOpenedAloud(opened.text, language.value);
  return opened !== null;
}

/** Show the definition popup for a word span and look the word up. */
export function defineWord(span: HTMLElement): void {
  const word = span.dataset.word;
  if (!word) return;
  // Moving word to word in an open popup (Next, Previous) is no new opening.
  if (definition.peek() === null) meaningOpened();
  // A word opened closes the phrase that was open, and its outline with it.
  // Read before anything on the page changes, while its layout is still the one drawn: read after, it would
  // lay the whole chapter out again in the middle of opening the panel.
  const anchor = span.getBoundingClientRect();
  const shown = phrase.peek();
  if (shown) closePhrase();
  const pieces = wordPieces(span);
  markPressed({ span, pieces });
  const printed = pieces.map((piece) => piece.textContent ?? '').join('');
  const reading = pieces.find((piece) => piece.dataset.reading)?.dataset.reading;
  const gloss = pieces.find((piece) => piece.dataset.gloss)?.dataset.gloss;
  const lookup = pieces.find((piece) => piece.dataset.lookup)?.dataset.lookup;
  const joined = pieces.find((piece) => piece.dataset.joined)?.dataset.joined;
  const popup: Omit<DefinitionPopup, 'result'> = { word, anchor };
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

function nextOpenIsUnasked(): void {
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
function noteEncounter(span: HTMLElement, word: string, popup: Omit<DefinitionPopup, 'result'>): void {
  const lang = language.value;
  // Remembered as a practice card's example (card-sentence.ts): only a whole sentence of running text, and of a long
  // one the stretch around the word (R22), so that what is kept holds the word.
  const whole = exampleAround(span, lang);
  const sentence = whole === null ? undefined : clipAroundWord(whole, lang, (key) => key === word || key === span.dataset.word);
  const previous = lastEncounter(lang, word);
  // Opening the same word in the same sentence again says nothing new.
  if (previous && previous.sentence !== sentence) popup.lastSeen = previous;
  const stepped = tookStep();
  const unasked = tookUnasked();
  if (unasked) popup.unasked = true;
  if (tookMoveOn() || unasked) {
    if (!unasked) popup.movedOn = true;
    afterPaint(() => noteDiaryLookup(lang, word, 'move-on'));
    // Not a lookup, but where the word was met: kept when the word has no such sentence yet, as its practice card's
    // example (R23 nina-4: "mia", marked as the panel moved on to it, had no sentence on its card).
    if (!previous) noteFirstMet(span, word);
    return;
  }
  const chapter = reader.partLabel.value;
  if (sentence) recordEncounter(lang, word, { sentence, book: reader.book.value?.title ?? '', at: Date.now(), section: reader.sectionIndex.peek(), ...(chapter && { chapter }) });
  // Noted once the panel is drawn: the diary reads the page to find the sitting, and none of it is shown now.
  afterPaint(() => noteDiaryLookup(lang, word, stepped ? 'step' : 'reader'));
}

/**
 * Keep the sentence a word stands in as where it was met, when no sentence is kept for it yet: a word marked by a tap,
 * or reached by the panel moving on, was never looked up, and its practice card had no sentence once the book was
 * closed (R23 nina-4). A lookup's sentence (noteEncounter) replaces it later.
 */
function noteFirstMet(span: HTMLElement, word: string): void {
  const lang = language.value;
  if (lastEncounter(lang, word)) return;
  const whole = exampleAround(span, lang);
  const sentence = whole === null ? null : clipAroundWord(whole, lang, (key) => key === word || key === span.dataset.word);
  const chapter = reader.partLabel.value;
  if (sentence) recordEncounter(lang, word, { sentence, book: reader.book.value?.title ?? '', at: Date.now(), section: reader.sectionIndex.peek(), ...(chapter && { chapter }) });
}

/** Run `work` just after the next frame is drawn (at once where no frames come: a hidden page, jsdom without them). */
function afterPaint(work: () => void): void {
  if (typeof requestAnimationFrame !== 'function' || document.visibilityState === 'hidden') return work();
  requestAnimationFrame(() => setTimeout(work, 0));
}

/** How much of the block's text around a word WordContext keeps. */
const CONTEXT_CHARS = 40;

/** A word of a block (see blockWords): its text, where it starts and ends in the block's text, and its spans. */
export interface BlockWord {
  printed: string;
  start: number;
  end: number;
  nodes: Text[];
  spans: HTMLElement[];
}

/** The words of a block's run of text, each with its pieces, in order, with the run's text (see blockWordsAt). */
export interface BlockWords {
  text: string;
  words: BlockWord[];
  /** The place in `words` of the word a span is a piece of; -1 for a span not among them. */
  indexOf(span: HTMLElement): number;
}

/**
 * The words of the block a text node is in (see textRuns), each with its pieces, in order, with the block's text;
 * null when the node is not in a block's text. Worked out once for each block, until its words change
 * (src/text/block-model.ts): the word panel asks for them many times for each word it shows.
 */
export function blockWordsAt(firstNode: Node | null | undefined): BlockWords | null {
  if (!(firstNode instanceof Text) || !firstNode.parentElement) return null;
  // Only the word's own block is walked, so a long section costs no more than a short one.
  const place = runPlace(firstNode);
  if (!place) return null;
  const { run } = place;
  return blockMemo(firstNode, `words:${blockRuns(firstNode).indexOf(run)}`, () => wordsOfRun(run));
}

function wordsOfRun(run: TextRun): BlockWords {
  const words: BlockWord[] = [];
  const index = new Map<HTMLElement, number>();
  let lastSpan: HTMLElement | null = null;
  run.nodes.forEach((node, i) => {
    const span = node.parentElement;
    if (!span?.classList.contains('hl-word')) return;
    const start = run.offsets[i]!;
    const last = words.at(-1);
    const continues = span.dataset.cont !== undefined && lastSpan?.dataset.word === span.dataset.word;
    lastSpan = span;
    if (last && continues) {
      last.printed += node.data;
      last.end = start + node.data.length;
      last.nodes.push(node);
      last.spans.push(span);
    } else {
      words.push({ printed: node.data, start, end: start + node.data.length, nodes: [node], spans: [span] });
    }
    if (!index.has(span)) index.set(span, words.length - 1);
  });
  return { text: run.text, words, indexOf: (span) => index.get(span) ?? -1 };
}

/**
 * The word's place in its block of text (see textRuns): the text around it
 * and the words before and after it. Null when its text is not found there.
 */
function wordContext(pieces: HTMLElement[]): WordContext | null {
  const firstNode = pieces[0]?.firstChild;
  const block = blockWordsAt(firstNode);
  if (!block) return null;
  const { text, words } = block;
  const index = block.indexOf(pieces[0]!);
  const word = words[index];
  if (!word) return null;
  const context: WordContext = {
    printed: word.printed,
    before: text.slice(Math.max(0, word.start - CONTEXT_CHARS), word.start),
    after: text.slice(word.end, word.end + CONTEXT_CHARS),
  };
  const previous = words[index - 1];
  const next = words[index + 1];
  if (previous) context.previous = { printed: previous.printed, between: text.slice(previous.end, word.start) };
  if (next) context.next = { printed: next.printed, between: text.slice(word.end, next.start) };
  const afterNext = words[index + 2];
  if (next && afterNext) context.afterNext = { printed: afterNext.printed, between: text.slice(next.end, afterNext.start) };
  return context;
}

/** The spans of the word the span is a piece of (see highlightWords), in order; they are all in its block. */
export function wordPieces(span: HTMLElement): HTMLElement[] {
  const spans = [...blockOf(span).querySelectorAll<HTMLElement>('.hl-word')];
  let start = spans.indexOf(span);
  if (start < 0) return [span];
  let end = start;
  const sameWord = (other: HTMLElement | undefined) => other?.dataset.word === span.dataset.word;
  while (spans[start]?.dataset.cont !== undefined && sameWord(spans[start - 1])) start--;
  while (spans[end + 1]?.dataset.cont !== undefined && sameWord(spans[end + 1])) end++;
  return spans.slice(start, end + 1);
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
  // An entry this session already has is shown with the panel's first drawing, not in a second one just after.
  // The printed form, and whether it starts a sentence, matter only for the word itself, not for a form given to look
  // up instead: a German word printed with a capital may be a noun (Haar) or not (Bis at a sentence's start), see casing.ts.
  const printedAs = printedForLookup(popup);
  const known = fresh ? null : peekLookup(lang, popup.lookup ?? popup.word, printedAs);
  const span = pressed?.pieces[0];
  if (known) {
    definition.value = { ...popup, result: { ok: true, entry: known } };
    joinParticleVerb(span, known, signal);
    return;
  }
  definition.value = popup;
  lookupWord(lang, popup.lookup ?? popup.word, { fresh, signal, ...printedAs }).then(async (result) => {
    if (definition.value !== popup) return;
    // A compound without an entry of its own: its parts usually have one. A Japanese or Chinese word written only in
    // characters is made of them (暮方: 暮 + 方, 洛中: 洛 + 中), each with an entry of its own (first-page check).
    // Not when the analyser's dictionary already gave a gloss (电话: "telephone").
    const parts = popup.parts ?? (popup.gloss ? undefined : characterParts(lang, popup.word));
    if (!result.ok && result.reason === 'not-found' && parts) {
      const looked = await Promise.all(parts.map((part) => lookupWord(lang, part, { fresh, signal })));
      if (definition.value !== popup) return;
      const partEntries = looked.flatMap((part) => (part.ok ? [part.entry] : []));
      definition.value = { ...popup, result, partEntries };
      return;
    }
    // The dictionary found the two words a compound is made of (Norwegian, German); not for a name.
    if (!result.ok && result.parts && !popup.properNoun) {
      definition.value = { ...popup, result, partEntries: result.parts };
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


/** How long Mark known may take before a message says it is working. */
const WORKING_NOTICE_MS = 60;
/** Shown while Mark known works on a long chapter. */
export const MARKING_KNOWN_NOTICE = 'Marking words Known…';

/** The Mark known in progress; a second press meanwhile does nothing. */
let markingKnown: Promise<number> | null = null;

/**
 * Only unknown words become known; words at the reader's own levels stay, so "tap what I do not know, then mark the rest"
 * works. The part on screen; with atEnd, the last part of the section (from the chapter's end, under its last line);
 * with a number, that part (from a tale's end, in a file of several).
 */
/** Marks the rest of the section known; resolves with how many words it marked. */
export function markChapterKnown(atEnd: boolean | number = false, at?: { place: MessagePlace; key: string }): Promise<number> {
  if (markingKnown) return markingKnown;
  const run = markKnownNow(atEnd, at);
  markingKnown = run;
  const done = () => {
    if (markingKnown === run) markingKnown = null;
  };
  run.then(done, done);
  return run;
}

async function markKnownNow(atEnd: boolean | number, at?: { place: MessagePlace; key: string }): Promise<number> {
  const lang = language.value;
  // A long chapter takes a while (its words may still be being marked): a message says so, unless the work is over first.
  const working = setTimeout(() => showNotice(MARKING_KNOWN_NOTICE), WORKING_NOTICE_MS);
  let result: Awaited<ReturnType<typeof reader.markSectionKnown>>;
  try {
    result = await reader.markSectionKnown(atEnd);
  } finally {
    clearTimeout(working);
    for (const toast of toasts.value) if (toast.message === MARKING_KNOWN_NOTICE) dismissToast(toast);
  }
  const { previous } = result;
  if (previous.length === 0) return 0;
  // The words as the card counted them ("Mark 27 words"), each once under its dictionary form, not every row that
  // changed (a word's other forms too): the count the K key's message, its list and Recent changes say (changedRows).
  const rows = changedRows(lang, previous, KNOWN);
  const count = rows.length;
  const words = count === 1 ? '1 word' : `${formatCount(count)} words`;
  // The note lets the words be looked over later in Sort (story SP1); Undo takes it back with the marks.
  const marked = previous.map((p) => p.word);
  noteBulkMark(lang, marked, KNOWN);
  const undo = undoSet(vocabulary, lang, previous);
  // Kept in Changes too, where it can be undone for 30 days (story KW4).
  const book = reader.book.value;
  const recorded = recordChange(lang, { kind: 'rest-of-chapter', ...(book && { book: titleOf(book) }) }, previous, rowLevels(vocabulary.saved(lang)));
  // In the card that asked (MA4); from the keyboard's K, with no card, as a toast, drawn as Unknown → Known (GR6). The
  // words left at the reader's own levels are not counted: the page shows them in their mark.
  // Some words, or all of them (`only` absent).
  const takeBack = async (only?: readonly string[]) => {
    const back = await undo(only);
    noteBulkMark(lang, only ? [...only] : marked, KNOWN, true);
    const id = await recorded;
    if (id && !only) await forgetChange(id);
    else if (only) await dropWords(id, [...only]);
    return back;
  };
  if (at) {
    showUndo(`Marked ${words} ${levels.value.at(-1)!.name}.`, takeBack, at, { from: UNKNOWN, to: KNOWN });
    return count;
  }
  // From the keyboard's K, on the page: the first word and a count, and the list of them a press away (R21 design A).
  showWordsChanged({ language: lang, words: rows, undo: takeBack }, levelLabel);
  return count;
}

