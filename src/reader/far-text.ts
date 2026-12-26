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

import { scrollAxis } from './axis';
import { leafBlocks } from './held-back';

/** Marks a block left out of the layout (book-words.css). */
export const FAR = 'data-hl-far';
/** Marks an empty block that stands for a run of blocks left out (book-words.css). */
export const SPACE = 'data-hl-far-space';

/** Blocks within this many screens of the screen are always laid out. */
const NEAR_SCREENS = 6;
/** Blocks further than this many screens from the screen are left out; between the two, each stays as it is. */
const FAR_SCREENS = 12;
/** Blocks are brought back when an empty block comes within this share of a screen of the screen. */
const COMING = '300%';
/**
 * Blocks further than this many screens from the screen are left out just before the text changes size (narrow): a
 * little more than COMING, so that smaller text does not bring them back at once.
 */
const NARROW_SCREENS = 4;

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

/** The far text of each shown long section, for bringBackFar. */
const following = new Set<FarText>();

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

interface Measured {
  blocks: Element[];
  /** Where each block starts along the page, from the top of the text, then where the text ends. */
  starts: number[];
  indexOf: Map<Element, number>;
  /** Whether each block is left out. */
  out: boolean[];
  spaces: HTMLElement[];
  height: number;
  /** What the size of every block depends on: the text's width, size and line spacing when it was measured. */
  shape: string;
  /** The heights of the blocks left out were worked out from a change of the text's width, not measured (reshape). */
  estimated?: boolean;
}

/** A box read along the way its text's lines follow each other: downwards, or leftwards in vertical text. */
function readAlong(vertical: boolean) {
  return {
    start: (box: DOMRect) => (vertical ? -box.right : box.top),
    size: (box: DOMRect) => (vertical ? box.width : box.height),
  };
}

/** Which blocks stay left out once those nearest the screen, about `chars` characters of them, are brought back. */
function withNearestBack(m: Measured, screen: { from: number; to: number }, chars: number): boolean[] {
  const distance = (i: number) => Math.max(m.starts[i]! - screen.to, screen.from - m.starts[i + 1]!);
  const nearestFirst = m.out.flatMap((out, i) => (out ? [i] : [])).sort((a, b) => distance(a) - distance(b));
  const out = [...m.out];
  let given = 0;
  for (const i of nearestFirst) {
    if (given >= chars) break;
    out[i] = false;
    given += m.blocks[i]!.textContent?.length ?? 0;
  }
  return out;
}

export function followFarText(content: HTMLElement, scroller: HTMLElement, vertical = false): FarText {
  const along = readAlong(vertical);
  const startOf = (element: Element) => along.start(element.getBoundingClientRect());
  const sizeOf = (element: Element) => along.size(element.getBoundingClientRect());
  let measured: Measured | null = null;
  /** Whether the whole chapter has been laid out (start), so that it may be measured again after a change. */
  let ready = false;
  let watching: { coming: IntersectionObserver; resized: ResizeObserver | null } | null = null;

  const top = () => startOf(content);

  /** The text moved by this much along the page: the scroller follows it, so that it stays where it was on screen. */
  function scrollBy(moved: number): void {
    const axis = scrollAxis(vertical);
    axis.setOffset(scroller, axis.offset(scroller) + moved);
  }

  function measure(): Measured | null {
    // Only blocks in the text's flow: one placed on its own (the place mark, position: absolute) lies where it is put,
    // not after the block before it, and would size the empty block before it wrongly.
    const view = content.ownerDocument.defaultView;
    const blocks = leafBlocks(content).filter((block) => {
      const style = view?.getComputedStyle(block);
      return !style || (style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed');
    });
    if (blocks.length === 0) return null;
    const from = top();
    const starts = blocks.map((block) => startOf(block) - from);
    const height = sizeOf(content);
    starts.push(height);
    return { blocks, starts, indexOf: new Map(blocks.map((block, i) => [block, i])), out: blocks.map(() => false), spaces: [], height, shape: shape() };
  }

  /** The screen, from the top of the text. */
  function screen(): { from: number; to: number; size: number } {
    const from = startOf(scroller) - top();
    const size = sizeOf(scroller);
    return { from, to: from + size, size };
  }

  /**
   * Which blocks to leave out: none within NEAR_SCREENS of the screen or of a block in around (indexes), and, when no
   * jump is coming (around is empty), every block further than FAR_SCREENS; the others stay as they are.
   */
  function wanted(m: Measured, around: number[]): boolean[] {
    const { from, to, size } = screen();
    const near = [[from - NEAR_SCREENS * size, to + NEAR_SCREENS * size]];
    for (const at of around) near.push([m.starts[at]! - NEAR_SCREENS * size, m.starts[at]! + (NEAR_SCREENS + 1) * size]);
    const [farFrom, farTo] = [from - FAR_SCREENS * size, to + FAR_SCREENS * size];
    return m.blocks.map((_, i) => {
      const start = m.starts[i]!;
      const end = m.starts[i + 1]!;
      if (near.some(([a, b]) => end >= a! && start <= b!)) return false;
      if (!vertical && around.length === 0 && (end < farFrom || start > farTo)) return true;
      return m.out[i]!;
    });
  }

  /** Every block further than NARROW_SCREENS from the screen, and those left out already. */
  function narrowed(m: Measured): boolean[] {
    const { from, to, size } = screen();
    return m.blocks.map((_, i) => m.out[i]! || m.starts[i + 1]! < from - NARROW_SCREENS * size || m.starts[i]! > to + NARROW_SCREENS * size);
  }

  /** Measure the chapter, unless it has been, and leave out the blocks `choose` picks, if it picks any. */
  function leaveOut(choose: (m: Measured) => boolean[]): void {
    const m = measured ?? measure();
    if (!m) return;
    const out = choose(m);
    if (!out.some(Boolean)) return;
    measured = m;
    watch();
    apply(m, out);
  }

  /**
   * Leave out the blocks marked in out and bring back the rest, then size each empty block so that the block after it
   * starts where it was measured to (or the text ends there): one layout to read where they came, none after.
   */
  function apply(m: Measured, out: boolean[]): void {
    if (out.every((o, i) => o === m.out[i])) return;
    watching?.coming.disconnect();
    // A block brought back after the text's width changed may not be as high as it was taken to be (reshape): the text
    // on screen is kept where it is, and the places are read again.
    const { from: fromScreen } = screen();
    const anchor = m.estimated ? m.blocks.find((_, i) => !m.out[i] && !out[i] && m.starts[i + 1]! > fromScreen) : undefined;
    const anchorTop = anchor && startOf(anchor);
    for (const space of m.spaces) space.remove();
    m.spaces = [];
    const runs: [number, number][] = [];
    for (let i = 0; i < out.length; i++) {
      if (out[i] !== m.out[i]) m.blocks[i]!.toggleAttribute(FAR, out[i]);
      if (!out[i]) continue;
      if (runs.length > 0 && runs[runs.length - 1]![1] === i - 1) runs[runs.length - 1]![1] = i;
      else runs.push([i, i]);
    }
    m.out = out;
    for (const [first, last] of runs) {
      const space = content.ownerDocument.createElement('div');
      space.setAttribute(SPACE, '');
      space.setAttribute('aria-hidden', 'true');
      space.style.blockSize = `${m.starts[last + 1]! - m.starts[first]!}px`;
      m.blocks[first]!.before(space);
      m.spaces.push(space);
      for (let i = first; i <= last; i++) spaceOf.set(m.blocks[i]!, space);
    }
    // Each empty block's error moves everything after it: the error of one is what the block after it moved less
    // what the one before had moved.
    const from = top();
    const moved = runs.map(([, last]) => (last + 1 < m.blocks.length ? startOf(m.blocks[last + 1]!) - from : sizeOf(content)) - m.starts[last + 1]!);
    runs.forEach((_, r) => {
      const error = moved[r]! - (r > 0 ? moved[r - 1]! : 0);
      if (Math.abs(error) < 0.01) return;
      const space = m.spaces[r]!;
      space.style.blockSize = `${Math.max(0, parseFloat(space.style.blockSize) - error)}px`;
    });
    if (anchor && anchorTop !== undefined) {
      const moved = startOf(anchor) - anchorTop;
      if (Math.abs(moved) >= 1) scrollBy(moved);
      measureAgain(m);
    }
    for (const space of m.spaces) watching?.coming.observe(space);
  }

  /** The block that holds node, as an index, or -1. */
  function blockAt(m: Measured, node: Node | null): number {
    for (let at: Node | null = node; at && at !== content; at = at.parentNode) {
      const index = m.indexOf.get(at as Element);
      if (index !== undefined) return index;
    }
    return -1;
  }

  function shape(): string {
    const style = content.ownerDocument.defaultView?.getComputedStyle(content);
    return [vertical ? content.clientHeight : content.clientWidth, style?.fontSize, style?.lineHeight, style?.fontFamily].join('|');
  }

  /**
   * What changed since the text was measured: nothing; 'blocks', when a block laid out changed size (the chapter's end
   * drawn below the text, a picture that came, a block put in by the app), which moves the blocks after it and changes
   * none left out; 'shape', when the text's width, size or line spacing did, which changes every block's height alike;
   * or 'gone', when a block was taken away.
   */
  function changed(m: Measured): 'blocks' | 'shape' | 'gone' | null {
    if (m.blocks.some((block) => !block.isConnected)) return 'gone';
    if (shape() !== m.shape) return 'shape';
    return Math.abs(sizeOf(content) - m.height) >= 1 ? 'blocks' : null;
  }

  /**
   * After a block laid out changed size: each block laid out is where it now is, and each one left out moved with the
   * block laid out before it. Only read: the empty blocks already keep what follows them where it now is.
   */
  function measureAgain(m: Measured): void {
    const from = top();
    let shift = 0;
    m.blocks.forEach((block, i) => {
      if (m.out[i]) {
        m.starts[i]! += shift;
        return;
      }
      const start = startOf(block) - from;
      shift = start - m.starts[i]!;
      m.starts[i] = start;
    });
    m.height = sizeOf(content);
    m.starts[m.blocks.length] = m.height;
  }

  /**
   * After the text's width, size or line spacing changed: each block laid out is measured where it now is, and each one left out is taken to
   * have grown or shrunk as the blocks laid out did together, so that the far paragraphs stay left out. Bringing them
   * all back laid out the whole chapter twice, at once and again to measure it: opening Vocabulary beside a
   * 14,506-word Finnish chapter took 0.38 s longer at phone speed (23 Dec 2026), and a press
   * of Larger text in a 30,000-word one 4.8 s (24 Dec 2026). The text on screen stays where it is.
   */
  function reshape(m: Measured): void {
    const from = top();
    const { blocks, out } = m;
    const tops = blocks.map((block, i) => (out[i] ? 0 : startOf(block) - from));
    /** Where a block laid out now ends: where the next block, or the empty block standing for it, starts. */
    const endOf = (i: number) => {
      const next = i + 1 < blocks.length ? (out[i + 1] ? spaceOf.get(blocks[i + 1]!) : blocks[i + 1]) : undefined;
      return next ? startOf(next) - from : sizeOf(content);
    };
    const heights = blocks.map((_, i) => m.starts[i + 1]! - m.starts[i]!);
    let before = 0;
    let after = 0;
    blocks.forEach((_, i) => {
      if (out[i]) return;
      before += heights[i]!;
      heights[i] = endOf(i) - tops[i]!;
      after += heights[i]!;
    });
    const ratio = before > 0 ? after / before : 1;
    const fromScreen = screen().from;
    const anchor = blocks.find((_, i) => !out[i] && tops[i]! + heights[i]! > fromScreen);
    const anchorTop = anchor && startOf(anchor);
    const starts = [out[0] ? m.starts[0]! : tops[0]!];
    blocks.forEach((_, i) => starts.push(starts[i]! + (out[i] ? heights[i]! * ratio : heights[i]!)));
    m.starts = starts;
    m.height = starts[blocks.length]!;
    m.shape = shape();
    m.estimated = true;
    for (const space of m.spaces) {
      const first = m.indexOf.get(space.nextElementSibling!)!;
      let last = first;
      while (last + 1 < blocks.length && out[last + 1]) last++;
      space.style.blockSize = `${starts[last + 1]! - starts[first]!}px`;
    }
    if (anchor && anchorTop !== undefined) {
      const moved = startOf(anchor) - anchorTop;
      if (Math.abs(moved) >= 1) scrollBy(moved);
    }
  }

  /** Take in a change of the blocks' heights; when a block is gone, bring every block back for the next measure. */
  function takeIn(m: Measured): boolean {
    const change = changed(m);
    if (change === 'gone') bringBack(true);
    else if (change === 'shape') reshape(m);
    else if (change === 'blocks') measureAgain(m);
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
    const { from } = screen();
    const anchor = keep ? m.blocks.find((block, i) => !m.out[i] && block.isConnected && m.starts[i + 1]! > from) : undefined;
    const before = anchor && startOf(anchor);
    for (const space of m.spaces) space.remove();
    for (const block of m.blocks) block.removeAttribute(FAR);
    if (anchor && before !== undefined) {
      const moved = startOf(anchor) - before;
      if (Math.abs(moved) >= 1) scrollBy(moved);
    }
  }

  const far: FarText = {
    start() {
      ready = true;
      // A chapter that is long but not far from the screen anywhere: measured again when a scroll rests (follow).
      if (!measured && !vertical) leaveOut((m) => wanted(m, []));
    },
    follow() {
      const m = measured;
      if (!m) return ready ? far.start() : undefined;
      if (!takeIn(m)) apply(m, wanted(m, []));
    },
    bringBackAround(node) {
      const m = measured;
      if (!m) return;
      const at = node ? blockAt(m, node) : m.blocks.length - 1;
      if (at >= 0 && m.out[at]) apply(m, wanted(m, [at]));
    },
    narrow() {
      if (ready) leaveOut(narrowed);
      return measured?.out.some(Boolean) ?? false;
    },
    bringBackSome(chars) {
      const m = measured;
      if (!m || takeIn(m)) return false;
      const out = withNearestBack(m, screen(), chars);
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
