/** How the reader follows its scroller: scrolling, a change of size, and a mouse wheel over vertical text. */
import { effect } from '@preact/signals-core';
import { isGliding } from '../glide';
import { scrollAxis, wheelScrollsInside } from './axis';

/** How far one line of a mouse wheel scrolls vertical text. */
const WHEEL_LINE_PX = 40;
/**
 * The first word on screen is noted once the scroll has rested this long, not at every frame: finding it measures words
 * on the page, a few milliseconds a frame on a phone in a long chapter (thread "Find why dragging feels laggy").
 */
const NOTE_AFTER_MS = 120;

/** A page opened at its place has no words to note until they are marked: asked again this often, at most this many times. */
const NOTE_AGAIN_MS = 400;
const NOTE_TRIES = 25;

export interface ScrollerWatch {
  /** The text runs top to bottom, right to left. */
  vertical(): boolean;
  /** The first word on screen, or null. */
  firstWord(): HTMLElement | null;
  /** The word in focus (an open word's panel), kept in view when the lines rewrap. */
  inFocus?(): HTMLElement | null;
  /** The reader moved the scroller: at most once per frame. */
  onScrolled(): void;
  /** The scroller moved, by the reader or gliding by itself: at most once per frame, after onScrolled. */
  onMoved?(): void;
  /** The scroll has rested for a moment (NOTE_AFTER_MS), in text that runs across. */
  onRested?(): void;
  /** A press on the text is over, and it did not scroll the page. */
  onPressed?(): void;
}

/** How each watched scroller takes in a change of its width (see followWidth). */
const widthFollowers = new WeakMap<HTMLElement, () => void>();

/**
 * Put the page back at the reader's place now, if the scroller or its text has another width than when it was last
 * looked at. The watch does so by itself once the browser has laid out the new width, but what takes the place before then (the text
 * making room beside an open column, page-room.ts) got whatever words the browser had left on screen: with Contents
 * open, turning an iPad or opening a folding phone moved the book by up to 1,200 words (24 Dec 2026).
 *
 * The text's width counts too: an Android phone gets its new width first and its new height a moment later, and on the
 * low screen the text beside an open word is narrower. The turn moved the book by 330 words (24 Dec 2026).
 */
export function followWidth(scroller: HTMLElement): void {
  widthFollowers.get(scroller)?.();
}

/** Watch the scroller, and the width of the `text` in it, which can change while the scroller stays as wide. Returns a function that stops watching. */
export function watchScroller(scroller: HTMLElement, watch: ScrollerWatch, text: HTMLElement = scroller): () => void {
  const axis = () => scrollAxis(watch.vertical());
  // Progress follows scrolling at most once per frame.
  let frame = 0;
  // Vertical text is measured from its right edge, the browser's scroll position from the left one. When the
  // scroller's height changes (a bar appears or goes), the columns reflow, the text gets wider, and the
  // browser keeps the distance to the left edge: the view lands thousands of pixels from where it was. The
  // offset before the change is put back, and the word in focus is brought into view again.
  let lastOffset = 0;
  // Across, a change of width (the phone turned on its side, and back) rewraps the lines. Safari keeps the scroll
  // in px, which then shows a later page and leaves an open word's panel off screen (bug check, 4 Dec): the word
  // in focus is brought back to the middle, else the first word on screen to where it was.
  const widths = () => ({ scroller: scroller.clientWidth, text: text.clientWidth });
  let last = widths();
  let seen: { span: HTMLElement; from: number } | null = null;
  // Where the page was left after the last change of width. While it stands there the first word on screen is not noted
  // anew: the reader's own is kept, and turning back shows the page as they had it, not a line or more off each time.
  let putAt: number | null = null;
  const noteFirstWord = () => {
    const span = watch.firstWord();
    seen = span ? { span, from: span.getBoundingClientRect().top - scroller.getBoundingClientRect().top } : null;
  };
  const keepAcross = () => {
    const screen = scroller.getBoundingClientRect();
    if (seen?.span.isConnected) axis().setOffset(scroller, axis().offset(scroller) + seen.span.getBoundingClientRect().top - screen.top - seen.from);
    const focus = watch.inFocus?.();
    const box = focus?.isConnected ? focus.getBoundingClientRect() : null;
    if (box && (box.top < screen.top || box.bottom > screen.bottom)) axis().setOffset(scroller, axis().offset(scroller) + box.top + box.height / 2 - (screen.top + screen.height / 2));
    putAt = axis().offset(scroller);
  };
  /** Whether the width changed since last asked; the place is then brought back in text that runs across. */
  const takeInWidth = () => {
    const now = widths();
    if (now.scroller === last.scroller && now.text === last.text) return;
    last = now;
    if (now.scroller > 0 && !watch.vertical()) keepAcross();
  };
  widthFollowers.set(scroller, takeInWidth);
  const resized =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          takeInWidth();
          // Whole pages keep the reader's page themselves (vertical-pages.ts).
          if (!watch.vertical() || scroller.dataset.pages !== undefined) return;
          axis().setOffset(scroller, lastOffset);
          watch.inFocus?.()?.scrollIntoView?.({ block: 'center' });
        });
  resized?.observe(scroller);
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  const noteOnceMarked = (tries = NOTE_TRIES) => {
    noteFirstWord();
    if (!seen && tries > 1) noteTimer = setTimeout(() => noteOnceMarked(tries - 1), NOTE_AGAIN_MS);
  };
  const onScroll = () => {
    lastOffset = axis().offset(scroller);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      // The places the app takes the page through are not read: only where it comes to rest counts (glide.ts).
      if (!isGliding(scroller)) watch.onScrolled();
      watch.onMoved?.();
    });
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      if (watch.vertical()) return;
      watch.onRested?.();
      if (putAt !== null && Math.abs(axis().offset(scroller) - putAt) < 1) return;
      putAt = null;
      noteOnceMarked();
    }, NOTE_AFTER_MS);
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  const onPointerUp = () => {
    const from = axis().offset(scroller);
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      if (axis().offset(scroller) === from) watch.onPressed?.();
    }, NOTE_AFTER_MS);
  };
  scroller.addEventListener('pointerup', onPointerUp, { passive: true });
  // A mouse wheel turns downwards; vertical text scrolls sideways, so the wheel pages it forward to the left.
  const onWheel = (event: WheelEvent) => {
    if (!watch.vertical() || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || wheelScrollsInside(event, scroller)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? axis().screen(scroller) : 1;
    axis().scrollBy(scroller, event.deltaY * unit);
  };
  // Listened for only while the text runs top to bottom. A wheel listener that may cancel the scroll makes the browser
  // wait for the page's code before each turn of the wheel moves the text: in text that runs across, the wheel scrolls
  // on the browser's own, even while the page is busy (thread "Make browser scrolling always smooth", 14 Dec 2026).
  // `vertical` may read a signal: the listener then follows it.
  let wheelHeard = false;
  const stopFollowing = effect(() => {
    const want = watch.vertical();
    if (want === wheelHeard) return;
    wheelHeard = want;
    if (want) scroller.addEventListener('wheel', onWheel, { passive: false });
    else scroller.removeEventListener('wheel', onWheel);
  });
  return () => {
    scroller.removeEventListener('scroll', onScroll);
    resized?.disconnect();
    widthFollowers.delete(scroller);
    stopFollowing();
    scroller.removeEventListener('wheel', onWheel);
    cancelAnimationFrame(frame);
    clearTimeout(noteTimer);
    clearTimeout(pressTimer);
    scroller.removeEventListener('pointerup', onPointerUp);
  };
}
