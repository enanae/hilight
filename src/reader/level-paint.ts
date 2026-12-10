import type { Level } from '../types';
import { isVocabularySpan } from './highlighter';
import { frameStep, runSliced, type SliceOptions, type SlicedJob } from './slices';

/** Level changes to at most this many spans are painted at once; more are painted in slices. */
const PAINT_AT_ONCE = 2000;
/** Spans painted per frame in a sliced repaint: the style work of a changed span, not the script, is the cost. */
const PAINT_STEP = 1000;

/** Past this many spans a change is not drawn word by word: a whole chapter marked at once is told by its message. */
const DRAW_AT_MOST = 200;
/** The class that draws a word's new mark on it (book-words.css, .hl-word-drawn). */
const DRAWN_CLASS = 'hl-word-drawn';

/**
 * The word's new mark draws itself on, left to right, in one --dur-fast stroke (R21 design A, "the word shows it"):
 * the eye sees where the change happened. Started again when the same word changes twice in a row; nothing moves with
 * reduced motion (book-words.css).
 */
function drawMarks(spans: HTMLElement[]): void {
  const again: HTMLElement[] = [];
  for (const span of spans) {
    if (span.classList.contains(DRAWN_CLASS)) {
      span.classList.remove(DRAWN_CLASS);
      again.push(span);
    } else draw(span);
  }
  // A word drawn a moment ago starts again in the next frame: never by reading the layout to restart it now, which
  // lays out the whole chapter while the reader's press waits (thread "Smooth the word-marking animation", 10 Dec).
  if (again.length > 0) requestAnimationFrame(() => again.forEach(draw));
}

function draw(span: HTMLElement): void {
  span.classList.add(DRAWN_CLASS);
  span.addEventListener('animationend', () => span.classList.remove(DRAWN_CLASS), { once: true });
}

/**
 * On a laptop, the word under the pointer wears the level a click will give it, faintly (R21 design A, after A3's
 * study: "the third click goes back to Unknown, which is no longer a surprise once the next level is shown"). The
 * level is set as data-next (book-words.css draws it); a click puts it away until the pointer leaves the word, so the
 * level the click gave shows unhidden. Returns a function that stops.
 */
export function previewNextLevel(content: HTMLElement, clickMovesOn: () => boolean, next: (span: HTMLElement) => Level): () => void {
  let clicked: HTMLElement | null = null;
  const wordAt = (event: Event): HTMLElement | null => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('.hl-word') : null;
    return target && isVocabularySpan(target) && target.dataset.word ? target : null;
  };
  const onOver = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const span = wordAt(event);
    if (!span || span === clicked || !clickMovesOn()) return;
    span.dataset.next = String(next(span));
  };
  const onOut = (event: PointerEvent) => {
    const span = wordAt(event);
    if (!span) return;
    if (event.relatedTarget instanceof Node && span.contains(event.relatedTarget)) return;
    delete span.dataset.next;
    if (span === clicked) clicked = null;
  };
  const onDown = (event: PointerEvent) => {
    const span = wordAt(event);
    if (!span) return;
    delete span.dataset.next;
    clicked = span;
  };
  content.addEventListener('pointerover', onOver);
  content.addEventListener('pointerout', onOut);
  content.addEventListener('pointerdown', onDown);
  return () => {
    content.removeEventListener('pointerover', onOver);
    content.removeEventListener('pointerout', onOut);
    content.removeEventListener('pointerdown', onDown);
    for (const span of content.querySelectorAll<HTMLElement>('.hl-word[data-next]')) delete span.dataset.next;
  };
}

export interface LevelPainter {
  /**
   * Paint new levels on the spans of the changed words; a change to many spans is painted in slices, then counted.
   * Each word is painted with the level it shows now (a printed form shows its dictionary form's). `draw`: a change
   * the reader made to a few words draws itself on each of them.
   */
  repaint(changed: string[], draw?: boolean): void;
  /** The repaint in slices still going, if any. */
  readonly job: SlicedJob | null;
  /** Finish a repaint in slices now, in one piece; whether there was one. */
  finish(): boolean;
  /** Drop a repaint in slices. */
  cancel(): void;
}

/**
 * Paints the levels of the shown section's words. `spansOf` gives the spans of a word marked so far (spans still to
 * be made get their level when they are made); `painted` runs once a change is painted, to count the words.
 */
export function createLevelPainter(options: {
  spansOf: () => Map<string, HTMLElement[]>;
  levelOf: (word: string) => number;
  painted: () => void;
  slices?: Pick<SliceOptions, 'yieldTo' | 'now'>;
}): LevelPainter {
  const { spansOf, levelOf, painted, slices } = options;
  let job: SlicedJob | null = null;
  const finish = (): boolean => {
    const earlier = job;
    if (!earlier) return false;
    job = null;
    earlier.finish();
    return true;
  };
  return {
    get job() {
      return job;
    },
    finish,
    cancel() {
      job?.cancel();
      job = null;
    },
    repaint(changed, draw = false) {
      // The writes of an earlier change come first, so that a later change to the same word wins.
      finish();
      const spansByWord = spansOf();
      // Only words with spans on the page: a change names every form of a word a table knows (a verb has a hundred), most not printed here.
      const levelsByWord = new Map(changed.filter((word) => spansByWord.has(word)).map((word) => [word, String(levelOf(word))]));
      const targets: HTMLElement[] = [];
      const add = (span: HTMLElement) => {
        // The word in focus follows another word here (src/app/context-word.ts), which paints it.
        if (span.dataset.follows !== undefined) return;
        const level = levelsByWord.get(span.dataset.word ?? '');
        if (level !== undefined && span.dataset.level !== level) targets.push(span);
      };
      for (const word of levelsByWord.keys()) spansByWord.get(word)?.forEach(add);
      const paint = (span: HTMLElement) => {
        const level = levelsByWord.get(span.dataset.word ?? '');
        if (level !== undefined) span.dataset.level = level;
      };
      if (targets.length <= PAINT_AT_ONCE) {
        targets.forEach(paint);
        // A level the reader set on a few words draws itself on each of them, as a highlighter would (R21 design A).
        if (draw && targets.length <= DRAW_AT_MOST) drawMarks(targets);
        painted();
        return;
      }
      const sliced = runSliced(Math.ceil(targets.length / PAINT_STEP), (i) => targets.slice(i * PAINT_STEP, (i + 1) * PAINT_STEP).forEach(paint), {
        budgetMs: 0,
        yieldTo: slices?.yieldTo ?? frameStep,
        now: slices?.now,
      });
      job = sliced;
      void sliced.done.then((completed) => {
        if (job !== sliced) return;
        job = null;
        if (completed) painted();
      });
    },
  };
}
