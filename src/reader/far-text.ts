/**
 * A long chapter's paragraphs far from the screen are left out of the layout, each run of them replaced by one empty
 * block of the same height. Every press that changes a word's look (a tap, a mark, Next word, closing the panel) makes
 * the browser lay out the page again, and that cost grows with what is laid out: in a 30,000-word chapter a tap took
 * 322 ms on an iPhone and marking a level 164 ms, against 111 and 90 ms in a short chapter. With the far paragraphs
 * left out the same chapter took 105 and 43 ms (thread "Remove lag from Next and Previous word", 22 Dec 2026).
 *
 * The text itself stays in the page: the word lists, search, counts and the voice read it as before. Only its boxes
 * are gone, so what measures a word far away asks boxOf, which answers with the box of the block that stands for it.
 *
 * Each block's place along the page is measured once, with the whole chapter laid out, and each empty block is sized
 * so that what follows it lies exactly where it lay: nothing on screen moves, and the page keeps its length (the pages
 * left, the scroll bar). Paragraphs come back before the reader reaches them, and a jump to a word brings back those
 * around it first (bringBackAround). When the text changes size (text size, line spacing) or width (a column opened
 * beside it, a turned phone), the paragraphs left out stay out, taken to have changed height as those laid out did
 * (reshape). Just before a change of the text's size, more of them are left out (narrow): the browser lays out all
 * that is left again before it can show the change.
 *
 * Vertical text is cut into pages from the text drawn (vertical-pages.ts), so all of it is kept in the layout, except
 * while it changes size: then the far paragraphs are left out for the change alone and brought back a few at a time
 * (bringBackSome), as changing them all at once took 2 to 3 s in a chapter of 60,000 characters on a slow phone.
 */

import { blockAt, firstBlockFrom, measure, measureAgain, reshape, whatChanged, type Measured } from './block-places';
import { outAfterScroll, outForAChangeOfSize, outWithNearestBack, runsOf } from './blocks-left-out';
import { createTextRuler } from './text-ruler';

/** Marks a block left out of the layout (book-words.css). */
export const FAR = 'data-hl-far';
/** Marks an empty block that stands for a run of blocks left out (book-words.css). */
export const SPACE = 'data-hl-far-space';

/** Blocks are brought back when an empty block comes within this share of a screen of the screen. */
const COMING = '300%';
/** The block that stands for each block left out, for boxOf. */
const spaceOf = new WeakMap<Element, HTMLElement>();

/**
 * The element's box, or, for an element inside a block left out of the layout (it has none), the box of the empty
 * block that stands for it: above the screen if its text is, below it if its text is.
 */
export function boxOf(element: Element): DOMRect {
  const box = element.getBoundingClientRect();
  if (box.width + box.height > 0) return box;
  const far = element.closest(`[${FAR}]`);
  const space = far ? spaceOf.get(far) : undefined;
  return space?.isConnected ? space.getBoundingClientRect() : box;
}

/** The far text of each shown long section, for bringBackFar and topOf. */
const following = new Set<FarText>();

/**
 * Where the element starts on the page, from the top of the window, also inside a run of blocks left out. boxOf gives
 * the whole run's box: taken for a chapter's end, it said "13 pages left" for 36 as soon as the far blocks were out,
 * and stayed at 6 page after page (simulated readers, 27 Dec 2026).
 */
export function topOf(element: Element): number {
  for (const far of following) {
    const top = far.topOf(element);
    if (top !== null) return top;
  }
  return element.getBoundingClientRect().top;
}

/**
 * Bring back the paragraphs around node, if it is in one left out of the layout, before something outside the reader
 * scrolls it into view (word-mode.ts: the word panel going to a word off screen).
 */
export function bringBackFar(node: Node): void {
  for (const far of following) far.bringBackAround(node);
}

export interface FarText {
  /** Measure the chapter and leave its far paragraphs out (the whole chapter must be laid out). */
  start(): void;
  /** Lay out what is near the screen and leave out what has gone far, as the page now lies (a scroll has rested). */
  follow(): void;
  /** Where node starts, from the top of the window, when it is left out of the layout; else null. */
  topOf(node: Element): number | null;
  /** Bring back the paragraphs around node before the page is taken to it (to the chapter end with none). */
  bringBackAround(node: Node | null): void;
  /**
   * The text is about to change size: leave out all but the few screens around the screen, which is laid out again.
   * Whether any of it is left out.
   */
  narrow(): boolean;
  /**
   * Bring back the paragraphs left out nearest the screen, about `chars` characters of them, keeping the text on screen
   * where it is; false once none is left out.
   */
  bringBackSome(chars: number): boolean;
  /** Bring every paragraph back and stop following the screen (another section is shown). */
  stop(): void;
}

export function followFarText(content: HTMLElement, scroller: HTMLElement, vertical = false): FarText {
  const ruler = createTextRuler(content, scroller, vertical);
  let measured: Measured | null = null;
  /** Whether the whole chapter has been laid out (start), so that it may be measured again after a change. */
  let ready = false;
  let watching: { coming: IntersectionObserver; resized: ResizeObserver | null } | null = null;

  /** Measure the chapter, unless it has been, and leave out the blocks `choose` picks, if it picks any. */
  function leaveOut(choose: (m: Measured) => boolean[]): void {
    const m = measured ?? measure(content, ruler);
    if (!m) return;
    const out = choose(m);
    if (!out.some(Boolean)) return;
    measured = m;
    watch();
    apply(m, out);
  }

  /** Put an empty block in the place of each run of blocks left out, as high as they were measured to be. */
  function drawSpaces(m: Measured, runs: readonly [number, number][]): void {
    for (const space of m.spaces) space.remove();
    m.spaces = runs.map(([first, last]) => {
      const space = content.ownerDocument.createElement('div');
      space.setAttribute(SPACE, '');
      space.setAttribute('aria-hidden', 'true');
      space.style.blockSize = `${m.starts[last + 1]! - m.starts[first]!}px`;
      m.blocks[first]!.before(space);
      for (let i = first; i <= last; i++) spaceOf.set(m.blocks[i]!, space);
      return space;
    });
  }

  /**
   * Size each empty block so that the block after it starts where it was measured to (or the text ends there). Each
   * one's error moves everything after it: the error of one is what the block after it moved less what the one before
   * had moved.
   */
  function fitSpaces(m: Measured, runs: readonly [number, number][]): void {
    const from = ruler.top();
    const moved = runs.map(([, last]) => (last + 1 < m.blocks.length ? ruler.startOf(m.blocks[last + 1]!) - from : ruler.height()) - m.starts[last + 1]!);
    runs.forEach((_, r) => {
      const error = moved[r]! - (r > 0 ? moved[r - 1]! : 0);
      if (Math.abs(error) < 0.01) return;
      const space = m.spaces[r]!;
      space.style.blockSize = `${Math.max(0, parseFloat(space.style.blockSize) - error)}px`;
    });
  }

  /** Leave out the blocks marked in out and bring back the rest: one layout to read where they came, none after. */
  function apply(m: Measured, out: boolean[]): void {
    if (out.every((o, i) => o === m.out[i])) return;
    watching?.coming.disconnect();
    // A block brought back after the text's width changed may not be as high as it was taken to be (reshape): the text
    // on screen is kept where it is, and the places are read again.
    const { from } = ruler.screen();
    const anchor = m.estimated ? m.blocks.find((_, i) => !m.out[i] && !out[i] && m.starts[i + 1]! > from) : undefined;
    ruler.keepInPlace(anchor, () => {
      m.blocks.forEach((block, i) => {
        if (out[i] !== m.out[i]) block.toggleAttribute(FAR, out[i]);
      });
      m.out = out;
      const runs = runsOf(out);
      drawSpaces(m, runs);
      fitSpaces(m, runs);
    });
    if (anchor) measureAgain(m, ruler);
    for (const space of m.spaces) watching?.coming.observe(space);
  }

  /** Take in a change of the blocks' heights; when a block is gone, bring every block back for the next measure. */
  function takeIn(m: Measured): boolean {
    const change = whatChanged(m, ruler);
    if (change === 'gone') bringBack(true);
    else if (change === 'shape') reshape(m, ruler, (block) => spaceOf.get(block));
    else if (change === 'blocks') measureAgain(m, ruler);
    return change === 'gone';
  }

  function watch(): void {
    if (watching || typeof IntersectionObserver !== 'function') return;
    const coming = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) far.follow();
    }, { root: scroller, rootMargin: COMING });
    // Its first call, as it starts to watch, counts too: when it starts just before a change of size (narrow), it is the change.
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => void (measured && takeIn(measured))) : null;
    resized?.observe(content);
    watching = { coming, resized };
  }

  function unwatch(): void {
    watching?.coming.disconnect();
    watching?.resized?.disconnect();
    watching = null;
  }

  /** Bring every block back; with keep, the first block on screen stays where it is. */
  function bringBack(keep: boolean): void {
    const m = measured;
    measured = null;
    if (!m) return;
    const { from } = ruler.screen();
    const anchor = keep ? m.blocks.find((block, i) => !m.out[i] && block.isConnected && m.starts[i + 1]! > from) : undefined;
    ruler.keepInPlace(anchor, () => {
      for (const space of m.spaces) space.remove();
      for (const block of m.blocks) block.removeAttribute(FAR);
    });
  }

  const far: FarText = {
    start() {
      ready = true;
      // A chapter that is long but not far from the screen anywhere: measured again when a scroll rests (follow).
      if (!measured && !vertical) leaveOut((m) => outAfterScroll(m, ruler.screen()));
    },
    follow() {
      const m = measured;
      if (!m) return ready ? far.start() : undefined;
      if (!takeIn(m)) apply(m, outAfterScroll(m, ruler.screen(), [], !vertical));
    },
    topOf(node) {
      const m = measured;
      if (!m || !content.contains(node)) return null;
      const inside = blockAt(m, content, node);
      // A chapter's own element (a <div> or <section> around its blocks) starts where the first block in it does.
      const at = inside >= 0 ? inside : firstBlockFrom(m, node);
      if (!m.out[at]) return null;
      let first = at;
      while (m.out[first - 1]) first--;
      return spaceOf.get(m.blocks[at]!)!.getBoundingClientRect().top + m.starts[at]! - m.starts[first]!;
    },
    bringBackAround(node) {
      const m = measured;
      if (!m) return;
      const at = node ? blockAt(m, content, node) : m.blocks.length - 1;
      if (at >= 0 && m.out[at]) apply(m, outAfterScroll(m, ruler.screen(), [at]));
    },
    narrow() {
      if (ready) leaveOut((m) => outForAChangeOfSize(m, ruler.screen()));
      return measured?.out.some(Boolean) ?? false;
    },
    bringBackSome(chars) {
      const m = measured;
      if (!m || takeIn(m)) return false;
      const out = outWithNearestBack(m, ruler.screen(), chars);
      apply(m, out);
      if (out.some(Boolean)) return true;
      unwatch();
      measured = null;
      return false;
    },
    stop() {
      following.delete(far);
      ready = false;
      unwatch();
      bringBack(false);
    },
  };
  following.add(far);
  return far;
}
