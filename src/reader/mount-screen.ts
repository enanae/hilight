/**
 * Puts the reading screen on the page and takes it away again: the section's view with the chapter rows around it, what
 * the reader does with a finger, a mouse or a scroll, and what makes the words be drawn again. Everything started here
 * is stopped by the function that mountScreen returns.
 */
import { effect, type ReadonlySignal } from '@preact/signals-core';
import type { Level } from '../types';
import { forwardEdge } from './axis';
import { buildChapterRows } from './chapter-rows';
import { listenForPageGestures } from './gestures';
import { isVocabularySpan } from './highlighter';
import { previewNextLevel, type LevelPainter } from './level-paint';
import type { LongLayout } from './long-layout';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { Paging } from './paging';
import { createPaleLines } from './pale-lines';
import type { Reader, ReaderElements, ReaderOptions } from './reader';
import { watchScreenShape, watchWidth } from './screen-shape';
import { keepScrollInRange } from './scroll-range';
import { watchScroller } from './scroller-watch';
import type { SectionMarking } from './section-marking';
import type { createSectionMoves } from './section-moves';
import { createSectionView, type SectionView } from './section-view';
import type { ShownPart } from './shown-part';
import type { createWordSteps } from './word-steps';

export interface ScreenHost extends Pick<ReturnType<typeof createSectionMoves>, 'step' | 'stepPart'> {
  options: ReaderOptions;
  reader: Pick<Reader, 'cycle' | 'marking' | 'nextSection' | 'pageForward' | 'pageBack'>;
  open: OpenSection;
  rtl: ReadonlySignal<boolean>;
  vertical: ReadonlySignal<boolean>;
  place: PagePlace;
  paging: Paging;
  part: ShownPart;
  long: LongLayout;
  marker: SectionMarking;
  painter: LevelPainter;
  steps: Pick<ReturnType<typeof createWordSteps>, 'startAt' | 'forget'>;
  /** The level that the next tap on a word gives it. */
  levelAfter(span: HTMLElement): Level;
  followLink(href: string): void;
  updateProgress(): void;
  /** Show the open section in the screen that was just added. */
  render(): void;
  stopMarking(): void;
}

type Stop = () => void;

export function mountScreen(page: ScreenHost, { scroller, host }: ReaderElements): Stop {
  const { open, vertical, place } = page;
  const view = createSectionView(host);
  const rows = chapterRowsAround(page, host, view);
  open.screenAdded({ scroller, host, view, ...rows });

  const { clickMovesOn } = page.options;
  const stops: Stop[] = [
    ...(clickMovesOn ? [previewNextLevel(view.content, clickMovesOn, page.levelAfter)] : []),
    listenForGestures(page, scroller, view),
    ...followScreen(page, scroller, view),
    ...(rows.endOffer ? [watchWidth(rows.endOffer.row, () => page.paging.verticalPages()?.afterTextChanged())] : []),
    ...followWords(page),
    keepScrollInRange(scroller, host, () => vertical.value),
  ];
  page.render();

  return () => {
    open.returnAt({ fraction: place.scrollFraction(), textOffset: place.firstWordOffset(), lineShift: place.firstWordShift() });
    for (const stop of stops) stop();
    page.paging.stop();
    scroller.style.writingMode = '';
    delete scroller.dataset.writing;
    delete host.dataset.writing;
    delete host.dataset.chapterRows;
    place.release();
    page.stopMarking();
    page.long.stopAhead();
    page.long.farText()?.stop();
    rows.start.remove();
    rows.end.remove();
    view.clear();
    open.screenRemoved();
    page.steps.forget();
  };
}

/**
 * The rows of chapter buttons above and under the text. A pressed button stays under the finger, so that it can be
 * pressed again (see keepOnScreen); except "Go on to …" under the text, which opens the next chapter at its start, to be
 * read from there. Next goes to the next contents entry: the next part of this section when it has one, else the next
 * section.
 */
function chapterRowsAround({ options, reader, open, vertical, step, stepPart }: ScreenHost, host: HTMLElement, view: SectionView) {
  return buildChapterRows(host, view, {
    vertical: () => vertical.value,
    onPrevious: (pressed) => void step(-1, pressed),
    onNext: (pressed) => {
      // Within the section no new section is shown to end the pressed look: it ends here.
      if (stepPart(1)) pressed.keep.removeAttribute('aria-busy');
      else void step(1, pressed);
    },
    onGoOn: ({ keep }) => void open.readOn(() => reader.nextSection()).finally(() => keep.removeAttribute('aria-busy')),
    chapterEnd: options.chapterEnd,
    chapterStart: options.chapterStart,
  });
}

function listenForGestures({ options, reader, rtl, vertical, steps, followLink }: ScreenHost, scroller: HTMLElement, view: SectionView): Stop {
  const { onTapWord, onDefine, onSelect, onSelectCancel, onExtend, onTapNear, onRingStart, onRingMove, onRingEnd, gestureScheme } = options;
  return listenForPageGestures(view.content, {
    onTap: (span, finger) => {
      if (onTapWord?.(span, finger)) return;
      // A name or a grammar word has no status to change; a long press still defines it.
      if (!isVocabularySpan(span)) return;
      steps.startAt(span);
      void reader.cycle(span);
    },
    onDefine,
    ...(onSelect && { onSelect }),
    ...(onSelectCancel && { onSelectCancel }),
    ...(onExtend && { onExtend }),
    ...(onTapNear && { onTapNear }),
    ...(onRingStart && { onRingStart: (span: HTMLElement, x: number, y: number) => isVocabularySpan(span) && onRingStart(span, x, y) }),
    ...(onRingMove && { onRingMove }),
    ...(onRingEnd && { onRingEnd }),
    // The edge the text runs towards pages forward.
    onEdgeTap: (edge) => {
      if (options.onTapEdge?.()) return;
      void (edge === forwardEdge(rtl.value, vertical.value) ? reader.pageForward() : reader.pageBack());
    },
    onLink: followLink,
  }, () => scroller.getBoundingClientRect(), gestureScheme);
}

/** Follow the screen's shape and the reader's scrolling. */
function followScreen({ options, reader, vertical, paging, place, part, updateProgress }: ScreenHost, scroller: HTMLElement, view: SectionView): Stop[] {
  const words = () => part.words().spans;
  const firstWord = () => place.firstVisibleWord(words());
  const paleLines = createPaleLines({ scroller, content: view.content, vertical: () => vertical.peek(), words, firstWord });
  return [
    paleLines.stop,
    // A chapter's lines are found from its words, so they are looked for once all are marked.
    effect(() => {
      if (!reader.marking.value) requestAnimationFrame(paleLines.wordsChanged);
    }),
    // Vertical text's pages follow the screen's shape; a section shown while the reading screen was hidden gets its
    // pages once the screen shows.
    watchScreenShape(scroller, () => paging.verticalPages()?.measure(), () => paging.start()),
    watchScroller(scroller, {
      vertical: () => vertical.value,
      firstWord,
      ...(options.inFocus && { inFocus: options.inFocus }),
      onScrolled: () => {
        updateProgress();
        part.update();
      },
      // After what reads the page in the same frame: moving the strips changes the layout.
      onMoved: paleLines.moved,
      onRested: () => {
        place.scrollRested();
        paleLines.rested();
      },
      onPressed: place.holdWhileMarking,
    }, view.content),
  ];
}

/** Draw words again when their level changes, and phrases when the saved ones do. */
function followWords({ options, open, marker, painter }: ScreenHost): Stop[] {
  const stopLevels = options.vocabulary.subscribe((change) => {
    if (change.language !== open.language || !open.screen) return;
    painter.repaint(change.all ? [...marker.spansByWord().keys()] : [...change.entries.map((entry) => entry.word), ...(change.forms ?? [])], !change.all && !change.moved && !change.merged);
  });
  const stopChunks = options.chunks?.subscribe((changed, words) => {
    if (changed === open.language) marker.rechunk(words);
  });
  return [stopLevels, ...(stopChunks ? [stopChunks] : [])];
}
