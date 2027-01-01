/**
 * The reader that shows the book: one for the whole app. It is made in a file of its own, which imports none of the
 * files that use it, so that any of them can import it without the files importing one another in a circle.
 */
import { ordinaryWord } from './ordinary-word';
import { slipCover } from './slip';
import { createAssumedLine } from './assumed-line';
import { directionOf } from './book-direction';
import { wordOfParticle } from './joined-particles';
import { nextLevelOnPath } from './level-order';
import { computed } from '@preact/signals';
import { createReader, type ReaderOptions } from '../reader/reader';
import { forms } from '../phrases/forms';
import { createChunkSource } from '../phrases/recognise';
import { phraseStore } from '../phrases/store';
import { vocabulary } from '../vocab/vocabulary';
import { clickChangesLevel } from './level-ring';
import { gestureScheme } from './gesture-scheme';
import { pressClosedPanel } from './press-closed-panel';
import {
  fontSize,
  justify,
  language,
  levels,
  lineSpacing,
  referenceOpen,
  referenceSplit,
  textLengthStore,
  shownBook,
  verticalShown,
  rtlShown,
  wordsBeingMarked,
} from './state';

/** What the page asks of the rest of the app: a tap on a word, a drag over words, the menu of levels, a chapter's end. */
export type ReaderAnswers = Required<
  Pick<
    ReaderOptions,
    'chapterEnd' | 'onDefine' | 'onSelect' | 'onSelectCancel' | 'onExtend' | 'onTapNear' | 'onTapWord' | 'onRingStart' | 'onRingMove' | 'onRingEnd' | 'inFocus' | 'onSplitBehind'
  >
>;

let answers: ReaderAnswers;

/** Give the reader its answers, once, before a book is opened (actions.ts). They are given rather than imported: they use the reader themselves. */
export function answerReader(given: ReaderAnswers): void {
  answers = given;
}

/** The saved phrases as the reader draws them; the warm-up finds them in the pages ahead with the same patterns. */
export const chunkSource = createChunkSource(phraseStore, forms);

/** The word a press is for: on a particle, the word it belongs to (joined-particles.ts). */
const wordPressed = (span: HTMLElement): HTMLElement => wordOfParticle(span, language.value) ?? span;

export const reader = createReader({
  vocabulary,
  shownIn: { book: shownBook, vertical: verticalShown, rtl: rtlShown, marking: wordsBeingMarked },
  // A word printed with a capital everywhere that is not an ordinary word looks like a name: never marked on its own.
  ordinaryWord,
  chapterStart: (doc) => createAssumedLine(doc),
  chunks: chunkSource,
  // A tip or a toast in the slip covers the last lines on screen: the next page starts with them.
  coveredAtEnd: (scroller) => slipCover(scroller),
  // A book made in vertical text is shown that way unless the reader chose Across for it (story V4).
  verticalFor: (book) => directionOf({ title: book.title, author: book.author, vertical: true }) === 'down',
  // What lays the text out again: the first word on screen stays where it is meanwhile.
  layout: computed(() => [fontSize.value, lineSpacing.value, justify.value, referenceOpen.value, referenceSplit.value]),
  gestureScheme: () => gestureScheme.value,
  textLengths: textLengthStore,
  levels,
  nextLevel: nextLevelOnPath,
  // With a mouse a click moves the word on a level, unless the reader swapped the mouse's gestures (Settings → Taps).
  clickMovesOn: () => clickChangesLevel.value,
  // What the page asks of the rest of the app (answerReader).
  chapterEnd: (doc) => answers.chapterEnd(doc),
  onDefine: (span, byRightClick) => answers.onDefine(wordPressed(span), byRightClick),
  onSelect: (from, to, done) => answers.onSelect(from, to, done),
  onSelectCancel: () => answers.onSelectCancel(),
  onExtend: (span) => answers.onExtend(span),
  onTapNear: (span) => answers.onTapNear(wordPressed(span)),
  // A press beside the text that closed the word panel does only that.
  onTapEdge: pressClosedPanel,
  onTapWord: (span, finger) => answers.onTapWord(wordPressed(span), finger),
  onRingStart: (span, x, y) => answers.onRingStart(span, x, y),
  onRingMove: (x, y) => answers.onRingMove(x, y),
  onRingEnd: (at) => answers.onRingEnd(at),
  inFocus: () => answers.inFocus(),
  onSplitBehind: (commit) => answers.onSplitBehind(commit),
});
