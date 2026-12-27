import type { Level } from '../types';
import { isVocabularySpan } from './highlighter';
import { frameStep, runSliced, type SliceOptions, type SlicedJob } from './slices';

/**
 * Level changes to at most this many spans are painted at once; of more, this many nearest the screen are painted at
 * once and the rest in slices. A span whose mark appears or goes is laid out again (an inline box with no background
 * has no box of its own in the layout), so marking "la", 1,779 times in a long chapter, held a phone at 4x slower for
 * 0.6 s when every span was painted in one go (crash red team, 21 Dec 2026).
 */
const PAINT_AT_ONCE = 300;
/** A change to at most this many words has their levels worked out at once; more, in slices. */
const FIND_AT_ONCE = 300;
/** Spans painted per frame in a sliced repaint: the style and layout work of a changed span, not the script, is the cost. */
const PAINT_STEP = 300;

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
  painted: (words: readonly string[]) => void;
  /** The first word on screen, if known: a large change is painted from there on first. */
  firstOnScreen?: () => HTMLElement | null;
  slices?: Pick<SliceOptions, 'yieldTo' | 'now'>;
}): LevelPainter {
  const { spansOf, levelOf, painted, firstOnScreen, slices } = options;
  let job: SlicedJob | null = null;
  /** While a large change's spans are being found (job): what paints them once they are. */
  let afterFinding: (() => void) | null = null;
  const finish = (): boolean => {
    if (!job) return false;
    while (job) {
      const earlier = job;
      job = null;
      earlier.finish();
      // Found at once now: painted at once too (which may start a sliced paint, finished in turn).
      const paint = afterFinding;
      afterFinding = null;
      paint?.();
    }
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
      afterFinding = null;
    },
    repaint(changed, draw = false) {
      // The writes of an earlier change come first, so that a later change to the same word wins.
      finish();
      const spansByWord = spansOf();
      // Only words with spans on the page: a change names every form of a word a table knows (a verb has a hundred), most not printed here.
      const words = [...new Set(changed.filter((word) => spansByWord.has(word)))];
      const levelsByWord = new Map<string, string>();
      const targets: HTMLElement[] = [];
      const find = (word: string) => {
        const level = String(levelOf(word));
        levelsByWord.set(word, level);
        for (const span of spansByWord.get(word) ?? []) {
          // The word in focus follows another word here (src/app/context-word.ts), which paints it.
          if (span.dataset.follows !== undefined) continue;
          if (span.dataset.level !== level) targets.push(span);
        }
      };
      const paint = (span: HTMLElement) => {
        const level = levelsByWord.get(span.dataset.word ?? '');
        if (level !== undefined) span.dataset.level = level;
      };
      const paintFound = () => {
        if (targets.length <= PAINT_AT_ONCE) {
          targets.forEach(paint);
          // A level the reader set on a few words draws itself on each of them, as a highlighter would (R21 design A).
          if (draw && targets.length <= DRAW_AT_MOST) drawMarks(targets);
          painted(words);
          return;
        }
        // The spans on screen first, then those below it, then those above: what the reader sees changes at once.
        const ordered = fromScreen(targets, firstOnScreen?.() ?? null);
        ordered.slice(0, PAINT_AT_ONCE).forEach(paint);
        const rest = ordered.slice(PAINT_AT_ONCE);
        const sliced = runSliced(Math.ceil(rest.length / PAINT_STEP), (i) => rest.slice(i * PAINT_STEP, (i + 1) * PAINT_STEP).forEach(paint), {
          budgetMs: 0,
          yieldTo: slices?.yieldTo ?? frameStep,
          now: slices?.now,
        });
        job = sliced;
        void sliced.done.then((completed) => {
          if (job !== sliced) return;
          job = null;
          if (completed) painted(words);
        });
      };
      if (words.length <= FIND_AT_ONCE) {
        words.forEach(find);
        paintFound();
        return;
      }
      // Every word of a chapter (a table of forms came): each word's level is worked out a few milliseconds at a
      // time, as working them all out at once held a phone for a third of a second (12 Dec).
      const finding = runSliced(words.length, (i) => find(words[i]!), { yieldTo: slices?.yieldTo, now: slices?.now });
      job = finding;
      afterFinding = paintFound;
      void finding.done.then((completed) => {
        if (job !== finding) return;
        job = null;
        afterFinding = null;
        if (completed) paintFound();
      });
    },
  };
}

/** The spans in the text's order, read off the page in one go: sorting thousands by asking which of two comes first took a quarter of a second on a slow phone. */
function inTextOrder(spans: HTMLElement[], root: ParentNode): HTMLElement[] {
  const wanted = new Set(spans);
  const onPage = [...root.querySelectorAll<HTMLElement>('[data-word]')].filter((span) => wanted.delete(span));
  // Those not on the page now (a part of the chapter held back) come last.
  return [...onPage, ...wanted];
}

/**
 * The spans in the order to paint them: from `first` (the first word on screen) on, in the text's order, then those
 * before it, nearest first. Without `first`, as given.
 */
export function fromScreen(spans: HTMLElement[], first: HTMLElement | null): HTMLElement[] {
  if (!first) return spans;
  const inOrder = inTextOrder(spans, first.getRootNode() as ParentNode & Node);
  let lo = 0;
  let hi = inOrder.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const span = inOrder[mid]!;
    if (span === first || first.compareDocumentPosition(span) & Node.DOCUMENT_POSITION_FOLLOWING) hi = mid;
    else lo = mid + 1;
  }
  return [...inOrder.slice(lo), ...inOrder.slice(0, lo).reverse()];
}
