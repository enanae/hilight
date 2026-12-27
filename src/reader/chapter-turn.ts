/** The chapter's heading coming in as the reader turns to another chapter. Moved out of createReader as it was (23 Dec 2026). */
import { canAnimate, motionEase, motionMs } from '../motion';

/**
 * The next or previous chapter's title arrives (motion round 3 done wide, 9 Dec: the film title card, first for 25 of
 * 66 readers ranking from pictures and least wanted by none; Ane found the 24 px turn it replaces too quick to
 * notice). The chapter is there at once and readable; only its heading, the first one on screen, comes in a fifth
 * larger and faded, and settles to its place over --dur-notice, so the eye lands on where it now is. Only the
 * heading's transform and opacity change: nothing is laid out again, and the chapter buttons, one just pressed, stay
 * under the finger (2.1). A jump from Contents shows the chapter at once, as before. A heading nearly as wide as the
 * screen comes in less large, so that its end is never cut off by the screen's edge (films of 25 Dec 2026).
 */
export function turnChapter(text: HTMLElement, scroller: HTMLElement, vertical: boolean): void {
  if (!canAnimate(text)) return;
  const heading = chapterHeading(text, scroller, vertical);
  if (!heading) return;
  const style = getComputedStyle(heading);
  const centred = style.textAlign === 'center';
  const rightToLeft = style.direction === 'rtl';
  const align = style.textAlign;
  const startSide = align === 'right' || (align === 'end' && !rightToLeft) || (align !== 'left' && align !== 'end' && rightToLeft) ? 'right' : 'left';
  heading.style.transformOrigin = vertical ? 'right top' : centred ? 'center top' : `${startSide} top`;
  const from = vertical ? 'top' : centred ? 'center' : startSide;
  const scale = scaleWithin(textBox(heading), scroller.getBoundingClientRect(), from);
  heading.animate([{ transform: `scale(${scale})`, opacity: 0 }, { transform: 'none', opacity: 1 }], {
    duration: motionMs('--dur-notice'),
    easing: motionEase('--ease-arrive'),
  });
}

const LARGEST = 1.2;

type Edges = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** How large the heading's text may be drawn, growing from its `from` side, without passing the screen's edge. */
export function scaleWithin(text: Edges, screen: Edges, from: 'left' | 'right' | 'center' | 'top'): number {
  const width = text.right - text.left;
  const fits = {
    left: (screen.right - text.left) / width,
    right: (text.right - screen.left) / width,
    center: 1 + (2 * Math.min(text.left - screen.left, screen.right - text.right)) / width,
    top: (screen.bottom - text.top) / (text.bottom - text.top),
  }[from];
  return Math.min(LARGEST, Math.max(1, fits));
}

/** Where the heading's words are: the heading itself is as wide as the page, however short its text. */
function textBox(heading: HTMLElement): DOMRect {
  const words = heading.ownerDocument.createRange();
  words.selectNodeContents(heading);
  return words.getBoundingClientRect();
}

/** The chapter's own heading: the first h1 to h4 that starts within the first screen of the text, if any. */
function chapterHeading(text: HTMLElement, scroller: HTMLElement, vertical: boolean): HTMLElement | null {
  const screen = scroller.getBoundingClientRect();
  for (const heading of text.querySelectorAll<HTMLElement>('h1, h2, h3, h4')) {
    const box = heading.getBoundingClientRect();
    if (box.width + box.height === 0) continue;
    const within = vertical ? box.right > screen.left : box.top < screen.bottom;
    return within ? heading : null;
  }
  return null;
}
