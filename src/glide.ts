/**
 * The book scrolled by the app itself (a step to a word out of sight, room for the word panel, a sentence opened from
 * Vocabulary), and what is read on a full word panel of the reader's own (what a button there has opened): the page is moved as a hand would move it (Ane, 29 Dec 2026: "does it jump or does it move upwards like
 * as if moving a physical page?"). It starts from where it is and at the speed it has, speeds up and slows down, and
 * can be taken over by the reader's finger or wheel at any moment. Style guide 2.13.
 *
 * Nothing waits for it: whatever is placed beside the text is placed at once for where the text will come to rest
 * (rectAtRest). With reduced motion the page is there at once.
 */
import { SHEET_PACE } from './drag-motion';
import { reducedMotion, springShare } from './motion';

/** How quickly the page settles over a long way, in 1/s: slower than a sheet (drag-motion.ts), so that the eyes can follow the lines. */
const LONG_PACE = 13;
/**
 * The longest short way, in px, over which it settles as quickly as a sheet: the lines are easily followed, and the
 * reader waits for the next word. About what the low word panel grows and shrinks by from word to word.
 */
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

/** One for each thing that scrolls: the book, and what is read on a full word panel. */
const glides = new Map<EventTarget, Glide>();

/** How quickly the page settles over a way of `px`, in 1/s. */
const glidePace = (px: number): number => (Math.abs(px) > SHORT_WAY ? LONG_PACE : SHEET_PACE);

/** Whether `scroller` is being scrolled by the app now, and not by the reader. */
export function isGliding(scroller: EventTarget | null): boolean {
  return scroller !== null && glides.has(scroller);
}

/** Where `element` will be on screen once the page it is on rests; where it is now when the page is still. */
export function rectAtRest(element: Element): DOMRect {
  const { x, y, width, height } = element.getBoundingClientRect();
  const leftToGo = [...glides.values()].filter(({ scroller }) => isOn(scroller, element)).reduce((sum, { to, scroller }) => sum + to - scroller.scrollTop, 0);
  return new DOMRect(x, y - leftToGo, width, height);
}

/** The book's text is in a tree of its own. */
function isOn(scroller: HTMLElement, element: Element): boolean {
  const root = element.getRootNode();
  return scroller.contains(root instanceof ShadowRoot ? root.host : element);
}

/** How far `scroller` is scrolled once the page rests. */
export function topAtRest(scroller: HTMLElement): number {
  return glides.get(scroller)?.to ?? scroller.scrollTop;
}

/** Leaves every page where it has got to. */
export function stopGlide(): void {
  for (const glide of glides.values()) glide.stop();
}

/** The page is at the end of its way at once. */
export function endGlide(scroller: HTMLElement): void {
  const glide = glides.get(scroller);
  if (!glide) return;
  glide.stop();
  scroller.scrollTop = glide.to;
}

/**
 * Shows `scroller` going where `scroll` takes it: `scroll` is run at once, as if the page already rested where it was
 * going, and what it reads and measures is the page at its new place. The page is then drawn on its way there. `done`
 * runs once it is there, or once the reader has taken over; not when the page did not have to move.
 */
export function glideThrough(scroller: HTMLElement, scroll: () => void, done: () => void = () => {}): void {
  const before = scroller.scrollTop;
  const speed = glides.get(scroller)?.speed ?? 0;
  endGlide(scroller);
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
      glides.delete(scroller);
      cancelAnimationFrame(frame);
      over.abort();
    },
  };
  glides.set(scroller, own);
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
