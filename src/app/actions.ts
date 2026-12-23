/** The operations behind the buttons and shortcuts. */
import type { SavedPhrase } from '../phrases/db';
import { WORD_PANEL, goesAtOnce } from '../motion';
import { SIDE_BY_SIDE } from './use-media';
import { offPath, shownLevels } from './level-order';
import { isFirstMark, tapResult } from './tap-marks';
import { dropChanged, noteQuickMark } from '../vocab/quick-marks';
import { createChapterEnd } from './chapter-end';
import { computed, effect, untracked } from '@preact/signals';
import { lookupWord } from '../dictionary/lookup';
import { peekLookup, printedForLookup } from '../dictionary/cached-lookup';
import { learnParticleVerb } from './particle-verbs';
import { hasParticleVerbs, particleEndings } from '../text/particle-verbs';
import { formTable, onFormTable } from '../forms/registry';
import { isVocabularySpan } from '../reader/highlighter';
import { closePhrase, closePopup, firstPiece, openPhrase, phrase, phraseRect, previewPhrase, shownPhrase } from '../phrases/selection';
import { chunkWordsAround } from '../phrases/chunks';
import { clearWordFill, drawWordFill } from '../phrases/outline';
import { blockOf, type TextRun } from '../text/blocks';
import { blockMemo, blockRuns, runPlace } from '../text/block-model';
import { normalizeWord, tokenize } from '../text/tokenizer';
import { readingOf } from '../text/word-reading';
import { KNOWN, UNKNOWN, type DictionaryEntry, type Level, type LevelMerge } from '../types';
import { levelOf as levelDef } from '../levels/config';
import { countSavedWords } from './home-screen-invite';
import { titleOf } from './book-titles';
import { patternPicked } from './expression-here';
import { loadPatterns } from '../phrases/grammar-patterns';
import { placeOf, spanAt } from './word-place';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { dropWords, forgetChange, recordChange, rowLevels } from '../vocab/changes';
import { bookHoldsBlock } from '../vocab/book-scan';
import { changedRows } from './changed-rows';
import { moveRecords } from '../practice/store';
import { characterParts } from '../text/character-parts';
import { analyserBookText } from '../text/analysers/index';
import { followVariantSpellings } from './variant-spellings';
import { allJustSaved } from './join-words';
import { ask } from './requests';
import { openChange, openCopies } from './copies';
import { changesSinceBackup, countWordChanges, remindIfDue } from './backup-reminder';
import { keptHereMessage, tellKeptHereNow } from './kept-here';
import type { RequestAnswerAt } from './requests';
import { lastEncounter, recordEncounter } from './encounters';
import { bookIdOf, noteBulkMark, noteDiaryLookup } from './diary';
import { exampleAround, sentenceAround } from './sentence';
import { clipAroundWord } from '../text/examples';
import { say } from './announce';
import { formatCount } from './format';
import { closeLightSurfaces } from './light-surfaces';
import { clickChangesLevel, closeRing, hoverRing, showRing } from './level-ring';
import { levelLabel, levelSetBy, movedBy, setLevelBy } from './level-source';
import { gestureScheme, tapGivesMeaning } from './gesture-scheme';
import { holdTook, meaningOpened } from '../sound/feedback';
import { readOpenedAloud } from '../voice/listen';
import { beforeYouStart } from './sort-first';
import { clearPanelMessage, definitionsFromFix, fixStep, wordTab } from './panel-state';
import { wordOpenedByTap } from './tip-events';
import { noteOpenedByTap } from './opened-by-tap';
import { matchingAt } from './forms-apart';
import {
  definition,
  lastLooked,
  vocabularySeek,
  dismissUndo,
  language,
  levels,
  modal,
  panel,
  openVocabularyAt,
  dismissToast,
  showNotice,
  languageName,
  showUndo,
  tellUpdateChange,
  showWordsChanged,
  toasts,
  wordSplitting,
  type DefinitionPopup,
  type WordContext,
  type MessagePlace,
} from './state';
import { WIDER_THAN_PHONE } from '../screen-size';
import { firstClickToTell, tellFirstClick } from './tips';
import { inVerticalText } from '../text/vertical-text';
import { primaryLanguage } from '../text/word-key';
import { afterFrame } from '../browser-turns';
import { answerReader, reader } from './book-reader';

export { chunkSource, reader } from './book-reader';
export { changeLanguage, loadVocabulary } from './book-language';
export { ONE_BOOK_AT_A_TIME, openBookFiles, openBookFile, renameOpenBook, roomMadeMessage, roomMadeDetail, SHELF_BOOK_GONE, openShelfBook, removeFromShelf, RESTORE_FAILED, restoreLastBook, UNSAFE_BOOK, closeBook } from './open-book';
export { saveReadingPosition } from './reading-place';

answerReader({
  // Under a chapter's last line: its title, mark the rest, the warm-up for the next one; or the end of the book.
  chapterEnd: (doc) => createChapterEnd(doc),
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
  inFocus: () => pressedWordSpan(),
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
    void afterFrame().then(() => noteDiaryLookup(lang, word, 'move-on'));
    // Not a lookup, but where the word was met: kept when the word has no such sentence yet, as its practice card's
    // example (R23 nina-4: "mia", marked as the panel moved on to it, had no sentence on its card).
    if (!previous) noteFirstMet(span, word);
    return;
  }
  const chapter = reader.partLabel.value;
  if (sentence) recordEncounter(lang, word, { sentence, book: reader.book.value?.title ?? '', at: Date.now(), section: reader.sectionIndex.peek(), ...(chapter && { chapter }) });
  // Noted once the panel is drawn: the diary reads the page to find the sitting, and none of it is shown now.
  void afterFrame().then(() => noteDiaryLookup(lang, word, stepped ? 'step' : 'reader'));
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
