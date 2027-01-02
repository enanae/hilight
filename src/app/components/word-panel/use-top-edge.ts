/**
 * The phone's low word panel grows and shrinks upwards as what it says gets longer or shorter: the next word, a
 * definition that arrives, a sentence's translation. Its top edge goes to the new height as the page beside it goes to
 * its new place (glide.ts), as quickly as any sheet, and all that is read above the row of buttons goes with the edge; before,
 * the edge jumped by up to 139 px in one frame (Ane, 29 Dec 2026). The buttons under it do not move, and on a panel of
 * the reader's own what is read ends at them all the way.
 *
 * Only what is seen moves. The panel has its new height from the first frame, so whatever measures it reads that.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { canAnimate } from '../../../motion';
import { cutAtFoot, lowered, OnItsWay } from '../../on-its-way';
import { isChangingPanel } from '../../own-word-panel';
import { endAtTheLevels } from './own/moves-on-screen';
import { scrollingPart } from './own/on-panel';
import type { OpenPanel } from './open-panel';

/** What is read above the first row of buttons: on a panel of the reader's own, as one part. */
const READ = [
  '.word-panel-low.own-panel',
  '.word-panel-low:not(.own-panel, .word-panel-low-slot) > :not(.word-panel-low-actions-wrap, .marked-phrase-buttons)',
  '.word-panel-low ~ :has(~ .word-panel-low-actions-wrap)',
  '.word-panel-low-actions-wrap > :not(.word-panel-low-actions)',
].join();
/** What stands above all that, and goes with the top edge too. */
const ABOVE = ':scope > .panel-message-line, :scope > .word-panel-state';
/** The paper under it all: its round top, and the plain rest (word-panel-low.css). */
const PAPER = ['::before', '::after'];
/** Returns what to call when the panel may have grown with no render of it. */
export function useTopEdge({ element, placement, pose, lowShown }: OpenPanel): () => void {
  /** The low panel's height when last seen, null while it is not one at rest, or is being arranged (own/moves-on-screen.ts). */
  const height = useRef<number | null>(null);
  const way = useRef(new OnItsWay());
  /** The height of what is read on a panel of the reader's own, all of it. */
  const textHeight = useRef(0);

  const rest = () => delete element.current?.dataset.edgeMoves;
  const stop = () => {
    way.current.stop();
    rest();
  };

  const follow = () => {
    const el = element.current;
    const atRest = el !== null && lowShown && !isChangingPanel() && placement?.sheet && !placement.overKeyboard && !pose && !('settling' in el.dataset);
    const was = height.current;
    const scrolling = el && scrollingPart(el);
    const text = scrolling ? scrolling.firstElementChild!.getBoundingClientRect().height : 0;
    // The part that scrolls has its height from the way it is on, and the panel with it, so that is given up where another
    // word or a late text comes meanwhile: the panel goes on from there to the height it has now.
    const goesElsewhere = way.current.isGoing && text !== textHeight.current;
    textHeight.current = text;
    if (goesElsewhere) scrolling?.getAnimations().forEach((one) => one.cancel());
    height.current = atRest ? el.getBoundingClientRect().height : null;
    if (height.current === null) return stop();
    const read = [...el!.querySelectorAll(READ)];
    if (was === null || (Math.abs(height.current - was) < 0.5 && !goesElsewhere) || read.length === 0 || !canAnimate(el!)) return;
    // Its paper is a part of its own only while it moves (word-panel-low.css), so it is there before it is moved.
    el!.dataset.edgeMoves = '';
    way.current.go(
      height.current - was,
      (going) => {
        const bottoms = read.map((part) => part.getBoundingClientRect().bottom);
        const foot = Math.max(...bottoms);
        const paper = going.frames(lowered);
        const options = { duration: going.duration };
        return [
          ...PAPER.map((pseudoElement) => el!.animate(paper, { ...options, pseudoElement })),
          ...[...el!.querySelectorAll(ABOVE)].map((part) => part.animate(paper, options)),
          // What scrolls ends at the levels by itself. An iPhone draws the cut a picture late, and it went through the button
          // "Scroll down to see more", which stands at that edge (2 Jan 2027).
          ...read.map((part, i) => part.animate(going.frames((px) => ({ ...lowered(px), ...(part.contains(scrolling) ? {} : cutAtFoot(px - (foot - bottoms[i]!))) })), options)),
          ...(scrolling ? endAtTheLevels(scrolling, (part, drawn) => part.animate(going.frames((px) => drawn(-px)), options)) : []),
        ];
      },
      rest,
    );
  };
  const latest = useRef(follow);
  latest.current = follow;
  useLayoutEffect(follow);
  useLayoutEffect(() => stop, []);
  return () => latest.current();
}
