/**
 * The phone's low word panel grows and shrinks upwards as what it says gets longer or shorter: the next word, a
 * definition that arrives, a sentence's translation. Its top edge goes to the new height as the page beside it goes to
 * its new place, at the same pace (glide.ts), and the word's line goes with the edge; before, the edge jumped by up to
 * 139 px in one frame (Ane, 29 Dec 2026). The new word is there at once and the buttons under it do not move.
 *
 * Only what is seen moves. The panel has its new height from the first frame, so whatever measures it reads that.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Spring } from '../../../drag-motion';
import { glidePace } from '../../../glide';
import { canAnimate } from '../../../motion';
import { isChangingPanel } from '../../own-word-panel';
import type { OpenPanel } from './open-panel';

/** The word's line; on a panel of the reader's own, with all that is read under it. */
const LINE = '.word-panel-low.own-panel, .word-panel-low:not(.own-panel) .word-panel-low-line';
/** What stands above the panel's first row of buttons, and so goes with the top edge. */
const ABOVE_THE_BUTTONS = `:scope > .panel-message-line, :scope > .word-panel-state, ${LINE}`;
/** Around the word's line, in px: room for what stands out of its box (a focus ring, the marks on letters). */
const AROUND = 12;

const lowered = (px: number): Keyframe => ({ transform: `translateY(${px}px)` });
/** The line's last rows come out from behind the buttons as it rises, never over them. */
const loweredLine = (px: number): Keyframe => ({ ...lowered(px), clipPath: `inset(-${AROUND}px -${AROUND}px ${Math.max(0, px) - (px > 0 ? 0 : AROUND)}px)` });

/** Returns what to call when the panel may have grown with no render of it. */
export function useTopEdge({ element, placement, pose, lowShown }: OpenPanel): () => void {
  /** The low panel's height when last seen, null while it is not one at rest, or is being arranged (own/moves-on-screen.ts). */
  const height = useRef<number | null>(null);
  const spring = useRef<Spring | null>(null);
  const moves = useRef<Animation[]>([]);

  const stop = () => {
    moves.current.forEach((move) => move.cancel());
    moves.current = [];
    spring.current = null;
    delete element.current?.dataset.edgeMoves;
  };

  const follow = () => {
    const el = element.current;
    const atRest = el !== null && lowShown && !isChangingPanel() && placement?.sheet && !placement.overKeyboard && !pose && !('settling' in el.dataset);
    const was = height.current;
    height.current = atRest ? el.getBoundingClientRect().height : null;
    if (height.current === null) return stop();
    const line = el!.querySelector(LINE);
    if (was === null || Math.abs(height.current - was) < 0.5 || !line || !canAnimate(el!)) return;
    const { value, speed } = spring.current?.now() ?? { value: 0, speed: 0 };
    stop();
    // How far below its place the edge is drawn: where it was, or had got to.
    const below = value + height.current - was;
    const going = new Spring(below, 0, speed, glidePace(below));
    const paper = going.frames(lowered);
    const options = { duration: going.duration };
    el!.dataset.edgeMoves = '';
    spring.current = going;
    moves.current = [
      el!.animate(paper, { ...options, pseudoElement: '::before' }),
      ...[...el!.querySelectorAll(ABOVE_THE_BUTTONS)].map((part) => part.animate(part === line ? going.frames(loweredLine) : paper, options)),
    ];
    moves.current[0]!.onfinish = stop;
  };
  const latest = useRef(follow);
  latest.current = follow;
  useLayoutEffect(follow);
  useLayoutEffect(() => stop, []);
  return () => latest.current();
}
