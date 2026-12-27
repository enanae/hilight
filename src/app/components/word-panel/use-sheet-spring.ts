/** The phone's sheet going from one height to another, or away, on a spring; and its height once it stands still. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { springFrames } from '../../drag-motion';
import { lowPanelDrawn } from '../../foot-margin';
import { fixStep, wordTab } from '../../panel-state';
import { GAP, hasOnlyUsualParts, lowDefinitionGrowth, lowPanelShape, reducedMotion, stateHeight, type SheetHeight } from '../popup-place';
import type { SheetPose } from '../use-sheet-drag';
import type { OpenPanel } from './open-panel';
import type { PanelPlace } from './use-panel-place';

export interface SheetSpring {
  settleSheet(asked: SheetHeight | 'closed', from?: { height: number; shift: number }, speed?: number): void;
  /** Keeps the word clear of the sheet as it stands when this is called. */
  keepWordClear(): void;
}

export function useSheetSpring({ element, surface, popup, placement, pose, sheetHeight, lowFits, lowShown, memory, liveRect, liveScroller }: OpenPanel, { reveal, keepClear, setPose, close }: Pick<PanelPlace, 'reveal' | 'keepClear'> & { setPose(pose: SheetPose | null): void; close(): void }): SheetSpring {
  /** The pose a change of height starts from, animated to the new height once drawn. */
  const settleFrom = useRef<{ height: number; shift: number; speed: number } | null>(null);
  /**
   * The sheet's height as drawn, low or the whole panel, measured for drags that start at another height and for
   * scrolling the next word clear of it. Not while it settles, when it is drawn at a height on the way: once it has.
   */
  const measureDrawn = () => {
    const el = element.current;
    if (!el || !placement?.sheet || 'settling' in el.dataset) return;
    // The Fix step a word's low panel opened: a word lower than its top is scrolled up once, by the least.
    const page = memory.pageFor.current;
    if (sheetHeight === 'large' && lowFits && popup && !pose && memory.drawnFor.current === surface?.anchor && page?.anchor === surface?.anchor && !page.revealed) {
      page.revealed = true;
      reveal();
    }
    if (sheetHeight === 'large' || pose || placement.overKeyboard) return;
    const height = el.getBoundingClientRect().height;
    const changed = memory.drawnFor.current !== surface?.anchor || Math.abs(height - memory.shownHeight.current) > 0.5;
    memory.shownHeight.current = height;
    if (lowShown) memory.lowHeight.current = height;
    else memory.restHeight.current = height;
    // The foot margin of a vertical page keeps room for the low panel without its state line, with a definition of
    // the most lines it shows (VR1): a longer definition than this word's then covers no text and moves none.
    const growth = lowShown && surface?.vertical ? lowDefinitionGrowth(el) : null;
    if (growth !== null) keepWordInColumns(liveRect, liveScroller, () => lowPanelDrawn({ height: height - stateHeight(el), growth: hasOnlyUsualParts(el) ? growth : null, shape: lowPanelShape(el) }));
    memory.drawnFor.current = surface?.anchor ?? null;
    // Drawn for a new word, or grown for a longer definition: the word is kept clear of the sheet as drawn, by the
    // least scroll (story RT1); reveal does nothing when it is clear.
    if (changed) keepClear();
  };
  const latestMeasure = useRef(measureDrawn);
  latestMeasure.current = measureDrawn;
  /** The sheet at rest, drawn for this word, grew by itself: the word is kept clear of it as drawn now. */
  const keepWordClear = () => {
    const el = element.current;
    if (!el || !placement?.sheet || 'settling' in el.dataset || sheetHeight === 'large' || pose || placement.overKeyboard) return;
    if (memory.drawnFor.current !== surface?.anchor) return;
    keepClear();
  };
  const latestKeepClear = useRef(keepWordClear);
  latestKeepClear.current = keepWordClear;
  // Whatever grows the sheet (a sentence's translation, a longer definition arriving, a note), it is measured again
  // and the word kept clear above it: the word and its line stay in view while the panel is open (Ane, 10 Dec). Not
  // every growth renders this component (Translate the sentence grows the line inside it), so its size is watched.
  /** The sheet's spring to a new height while it runs, and the placement it was going to. */
  const running = useRef<{ animation: Animation; placed: string } | null>(null);
  // Placed again while the spring runs (Fix opened: its list, once drawn, sizes the page anew), the spring goes on
  // from where it has got to towards the new height. Before, it ran to the old height and the sheet then jumped by the
  // difference (frame by frame, 10 Dec: Fix rose to 487 px, then dropped to 406 px).
  useLayoutEffect(() => {
    const run = running.current;
    const el = element.current;
    if (!run || !el || !placement?.sheet) return;
    if (JSON.stringify(placement) === run.placed) return;
    const box = el.getBoundingClientRect();
    const shift = new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).m42;
    run.animation.onfinish = run.animation.oncancel = null;
    run.animation.cancel();
    running.current = null;
    delete el.dataset.settling;
    settleFrom.current = { height: box.height, shift, speed: 0 };
  });
  // A change of height animated from where it started.
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || !placement?.sheet) return;
    measureDrawn();
    const from = settleFrom.current;
    settleFrom.current = null;
    if (!from || reducedMotion() || typeof el.animate !== 'function') return;
    const to = el.getBoundingClientRect().height;
    // A spring on the sheet's visible top, from where the finger left it and at the finger's speed (drag-motion.ts).
    const fromTop = from.height - from.shift;
    const poseAt = (top: number): Keyframe => {
      const share = fromTop === to ? 1 : (top - fromTop) / (to - fromTop);
      const height = from.height + (to - from.height) * share;
      return { height: `${height}px`, maxHeight: `${height}px`, transform: `translateY(${from.shift * (1 - share)}px)` };
    };
    const { frames, duration } = springFrames(fromTop, to, -from.speed, poseAt);
    if (duration <= 0) return;
    // While it settles, what does not fit in it yet is hidden (word-panel-low.css).
    el.dataset.settling = '';
    const settling = el.animate(frames, { duration });
    running.current = { animation: settling, placed: JSON.stringify(placement) };
    settling.onfinish = settling.oncancel = () => {
      if (running.current?.animation === settling) running.current = null;
      delete el.dataset.settling;
      latestMeasure.current();
    };
  });

  /**
   * Take the sheet to a height, or close it, from how it stands now (`from`, or as drawn), carrying on at `speed`
   * (the finger's, in px per ms, positive downwards) when a drag let it go.
   */
  const settleSheet = (asked: SheetHeight | 'closed', from?: { height: number; shift: number }, speed = 0) => {
    const el = element.current;
    if (!surface || !el) return;
    const to = asked;
    const start = { ...(from ?? { height: el.getBoundingClientRect().height, shift: 0 }), speed };
    setPose(null);
    if (to === 'closed') {
      if (reducedMotion() || typeof el.animate !== 'function') return close();
      // It slides out of the screen at the finger's speed, then closes once it is all but gone.
      const { frames, duration } = springFrames(start.shift, start.height + GAP, speed, (shift) => ({ transform: `translateY(${shift}px)` }), 0.97);
      el.animate(frames, { duration, fill: 'forwards' }).onfinish = close;
      return;
    }
    settleFrom.current = start;
    // Low ends the Fix step (Back, the back gesture, a pull down); large opens it.
    if (to === 'low' && fixStep.peek()) {
      fixStep.value = false;
      wordTab.value = 'here';
    } else if (to === 'large') {
      fixStep.value = true;
      if (wordTab.peek() === 'here') wordTab.value = 'meanings';
    }
  };

  return { settleSheet, keepWordClear: () => latestKeepClear.current() };
}

/**
 * A vertical page's columns end above the low panel (VR1): a new height for it lays the columns out again, and the
 * words before the pressed one take more of them. The pressed word is kept where it was across the page, so that it
 * stays on screen (red team 21 Dec, S-1: the first tap in a Japanese vertical book moved the word off the left edge).
 */
function keepWordInColumns(word: () => DOMRect | null, scroller: () => HTMLElement | null, relayout: () => void): void {
  const before = word();
  relayout();
  const after = word();
  const box = scroller();
  if (before && after && box && Math.abs(after.left - before.left) >= 1) box.scrollBy({ left: after.left - before.left, behavior: 'instant' });
}
