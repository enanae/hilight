/** What a tap, a click, a drag and a long press on the page's words do: the reader's answers (book-reader.ts). */
import { offPath, shownLevels } from './level-order';
import { isFirstMark, tapResult } from './tap-marks';
import { noteQuickMark } from '../vocab/quick-marks';
import { createChapterEnd } from './chapter-end';
import { isVocabularySpan } from '../reader/highlighter';
import { closePhrase, openPhrase, previewPhrase, shownPhrase } from './phrase-selection';
import type { Level } from '../types';
import { patternPicked } from './expression-here';
import { loadPatterns } from '../phrases/grammar-patterns';
import { vocabulary } from '../vocab/vocabulary';
import { bookIdOf } from './diary';
import { sentenceAround } from './sentence';
import { say } from './announce';
import { closeLightSurfaces } from './light-surfaces';
import { clickChangesLevel, closeRing, hoverRing, showRing } from './level-ring';
import { levelSetBy, movedBy, setLevelBy } from './level-source';
import { gestureScheme, tapGivesMeaning } from './gesture-scheme';
import { holdTook } from './sound-feedback';
import { beforeYouStart } from './sort-first';
import { clearPanelMessage, definitionsFromFix, fixStep, wordTab } from './panel-state';
import { wordOpenedByTap } from './tip-events';
import { noteOpenedByTap } from './opened-by-tap';
import { definition, language, levels } from './state';
import { firstClickToTell, tellFirstClick } from './tips';
import { inVerticalText } from '../text/vertical-text';
import { answerReader, reader } from './book-reader';
import { findInVocabulary } from './word-in-vocabulary';
import { pressedWordSpan, scrollerOf, wordPieces } from './pressed-word';
import { nextOpenIsUnasked, noteFirstMet } from './note-opening';
import { extendSelection, openChunk, defineWord } from './open-word';

/** The word the ring of levels is open for. */
let ringWord: HTMLElement | null = null;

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
    if (!finger && findInVocabulary(span, { marking: !meaningFirst && isVocabularySpan(span) })) {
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
