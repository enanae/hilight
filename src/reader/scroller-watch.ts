/** How the reader follows its scroller: scrolling, a change of size, and a mouse wheel over vertical text. */
import { effect } from '@preact/signals-core';
import { scrollAxis, wheelScrollsInside } from './axis';

/** How far one line of a mouse wheel scrolls vertical text. */
const WHEEL_LINE_PX = 40;
/**
 * The first word on screen is noted once the scroll has rested this long, not at every frame: finding it measures words
 * on the page, a few milliseconds a frame on a phone in a long chapter (thread "Find why dragging feels laggy").
 */
const NOTE_AFTER_MS = 120;

export interface ScrollerWatch {
  /** The text runs top to bottom, right to left. */
  vertical(): boolean;
  /** The first word on screen, or null. */
  firstWord(): HTMLElement | null;
  /** The word in focus (an open word's panel), kept in view when the lines rewrap. */
  inFocus?(): HTMLElement | null;
  /** The scroller moved: at most once per frame. */
  onScrolled(): void;
  /** The scroll has rested for a moment (NOTE_AFTER_MS), in text that runs across. */
  onRested?(): void;
}

/** Watch the scroller; returns a function that stops watching. */
export function watchScroller(scroller: HTMLElement, watch: ScrollerWatch): () => void {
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
  let lastWidth = scroller.clientWidth;
  let seen: { span: HTMLElement; from: number } | null = null;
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
  };
  const resized =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          const width = scroller.clientWidth;
          const across = width !== lastWidth;
          lastWidth = width;
          if (!watch.vertical()) {
            if (across && width > 0) keepAcross();
            return;
          }
          axis().setOffset(scroller, lastOffset);
          watch.inFocus?.()?.scrollIntoView?.({ block: 'center' });
        });
  resized?.observe(scroller);
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  const onScroll = () => {
    lastOffset = axis().offset(scroller);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      watch.onScrolled();
    });
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      if (watch.vertical()) return;
      watch.onRested?.();
      noteFirstWord();
    }, NOTE_AFTER_MS);
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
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
    stopFollowing();
    scroller.removeEventListener('wheel', onWheel);
    cancelAnimationFrame(frame);
    clearTimeout(noteTimer);
  };
}
