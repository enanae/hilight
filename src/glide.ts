/**
 * The book scrolled by the app itself (a step to a word out of sight, room for the word panel, a sentence opened from
 * Vocabulary): the page is moved as a hand would move it (Ane, 29 Dec 2026: "does it jump or does it move upwards like
 * as if moving a physical page?"). It starts from where it is and at the speed it has, speeds up and slows down, and
 * can be taken over by the reader's finger or wheel at any moment. Style guide 2.13.
 *
 * Nothing waits for it: whatever is placed beside the text is placed at once for where the text will come to rest
 * (rectAtRest). With reduced motion the page is there at once.
 */
import { reducedMotion, springShare } from './motion';

/** How quickly the page settles over a long way, in 1/s: slower than a sheet (drag-motion.ts), so that the eyes can follow the lines. */
const LONG_PACE = 13;
/** Over a short way it settles as quickly as a sheet: the lines are easily followed, and the reader waits for the next word. */
const SHORT_PACE = 24;
/** The longest short way, in px: about what the low word panel grows and shrinks by from word to word. */
const SHORT_WAY = 240;
/**
 * From farther away only the last of the way is shown, in screens: many screens rushing past cannot be followed. A
 * reader who has looked on for two screens still sees the page move all the way back to the word.
 */
const MOST_SCREENS = 2.5;
/** This close to its end, in px, the page is there. */
const REST_PX = 0.5;
/** The page moved this much, in px, by something else on the way: text above it was laid out anew. */
const MOVED_PX = 1.5;
const FRAME_MS = 1000 / 60;

interface Glide {
  scroller: HTMLElement;
  /** Where the page comes to rest. */
  to: number;
  /** In px per second, downwards. */
  speed: number;
  /** Leaves the page where it has got to. */
  stop(): void;
}

/** One at a time: there is one book on screen. */
let glide: Glide | null = null;

/** How quickly what moves `px` settles, in 1/s: the page, and the word panel's edge beside it. */
export const glidePace = (px: number): number => (Math.abs(px) > SHORT_WAY ? LONG_PACE : SHORT_PACE);

/** Whether `scroller` is being scrolled by the app now, and not by the reader. */
export function isGliding(scroller: EventTarget | null): boolean {
  return glide !== null && glide.scroller === scroller;
}

/** Where `element`, in the book's text, will be on screen once the page rests; where it is now when the page is still. */
export function rectAtRest(element: Element): DOMRect {
  const { x, y, width, height } = element.getBoundingClientRect();
  return new DOMRect(x, y - (glide ? glide.to - glide.scroller.scrollTop : 0), width, height);
}

/** How far `scroller` is scrolled once the page rests. */
export function topAtRest(scroller: HTMLElement): number {
  return isGliding(scroller) ? glide!.to : scroller.scrollTop;
}

/** Leaves the page where it has got to. */
export function stopGlide(): void {
  glide?.stop();
}

/**
 * Shows `scroller` going where `scroll` takes it: `scroll` is run at once, as if the page already rested where it was
 * going, and what it reads and measures is the page at its new place. The page is then drawn on its way there. `done`
 * runs once it is there, or once the reader has taken over; not when the page did not have to move.
 */
export function glideThrough(scroller: HTMLElement, scroll: () => void, done: () => void = () => {}): void {
  const before = scroller.scrollTop;
  const speed = isGliding(scroller) ? glide!.speed : 0;
  scroller.scrollTop = topAtRest(scroller);
  stopGlide();
  scroll();
  const to = scroller.scrollTop;
  if (Math.abs(to - before) < REST_PX) return;
  if (reducedMotion()) return done();
  const most = MOST_SCREENS * scroller.clientHeight;
  run(scroller, Math.max(to - most, Math.min(to + most, before)), to, speed, done);
}

function run(scroller: HTMLElement, start: number, to: number, startSpeed: number, done: () => void): void {
  const pace = glidePace(to - start);
  let frame = 0;
  let from = start;
  let at = start;
  let began: number | null = null;
  let last = 0;
  const over = new AbortController();
  const own: Glide = {
    scroller,
    to,
    speed: startSpeed,
    stop() {
      glide = null;
      cancelAnimationFrame(frame);
      over.abort();
    },
  };
  glide = own;
  const end = () => {
    own.stop();
    done();
  };
  for (const takesOver of ['wheel', 'touchstart']) scroller.addEventListener(takesOver, end, { passive: true, signal: over.signal });
  const place = (top: number) => {
    scroller.scrollTop = top;
    at = scroller.scrollTop;
  };
  const step = (now: number) => {
    // The first frame moves the page already, so that a press is answered at once.
    began ??= last = now - FRAME_MS;
    const moved = scroller.scrollTop - at;
    if (Math.abs(moved) > MOVED_PX) {
      from += moved;
      own.to += moved;
    }
    const way = own.to - from;
    const share = springShare((now - began) / 1000, startSpeed / way, pace);
    const next = from + way * share;
    own.speed = ((next - at) * 1000) / Math.max(1, now - last);
    last = now;
    const there = Math.abs(own.to - next) < REST_PX;
    place(there ? own.to : next);
    // Ended a frame after the last move, once its scroll event has been sent: until then it is told apart from the reader's.
    frame = requestAnimationFrame(there ? end : step);
  };
  place(start);
  frame = requestAnimationFrame(step);
}
