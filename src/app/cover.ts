/**
 * The loading page (Ane, 17 Dec: "a proper loading screen opening immediately onto a finished loaded site, instead of
 * elements popping in one after the other"). One page stands in the book's place from the first moment a book opens
 * with none on screen (index.html draws the same page before the script runs) until the page under it is finished:
 * the text laid out with its marks and, for a language with a language pack, the pack ready. Then it lifts in one
 * short fade. Nothing on the reading screen appears piece by piece under it: the frame (the place at the foot, the
 * book's strip under its name) waits for the lift too (pageCovered).
 *
 * The rule for the whole app (style guide 2.13, motion rule 4, and design guidelines): a screen that takes time to
 * get ready is shown once, finished. Until then the reader sees one loading page, never a half-drawn screen.
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { opening, type Opening } from './opening';
import { openFailure } from './open-failure';
import { languagePackLoading, wordsBeingMarked } from './state';
import { motionMs, reducedMotion } from '../motion';
import { afterFrame } from '../browser-turns';
import { inTime } from '../in-time';

export interface Cover {
  /** The opening the page shows: its title, where the book came from, and the step reached. */
  open: Opening;
  /** The book is shown under it and the language pack is still getting ready: the last step names the pack. */
  pack: boolean;
  /** Fading out over the finished page (--dur-panel); it no longer takes taps. */
  lifting: boolean;
}

/** The loading page shown now, or null. */
export const cover = signal<Cover | null>(null);

/** True while the loading page hides the page under it (not while it fades out): the frame waits for it too. */
export const pageCovered = computed(() => cover.value !== null && !cover.value.lifting);

/**
 * How long the loading page stays up before it says what takes longer (Ane, 18 Dec: long books and the heavy language
 * packs). A usual opening is over well before this, so it never shows the line.
 */
export const LONG_WAIT_MS = 3000;

/** True once the loading page has been up for LONG_WAIT_MS, until it goes. */
export const coverLong = signal(false);

let longTimer: ReturnType<typeof setTimeout> | undefined;

/** Time the loading page from when it comes until it goes. */
effect(() => {
  const up = cover.value !== null;
  if (!up) {
    clearTimeout(longTimer);
    longTimer = undefined;
    coverLong.value = false;
    return;
  }
  if (longTimer !== undefined || coverLong.peek()) return;
  longTimer = setTimeout(() => {
    longTimer = undefined;
    if (cover.peek() !== null) coverLong.value = true;
  }, LONG_WAIT_MS);
});

/** Each change of opening starts a new wait; a wait that a newer one replaced does nothing. */
let turn = 0;

/** Resolves once `busy` is false: at once when it is now. */
function over(busy: ReadonlySignal<boolean>): Promise<void> {
  if (!busy.peek()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = busy.subscribe((still) => {
      if (still) return;
      queueMicrotask(() => stop());
      resolve();
    });
  });
}

/**
 * How long the page waits for the words of the section to be marked again with the pack. Only a very long section
 * takes longer: it is shown then, with the line that says how far its words are (Waiting in ReaderArea.tsx).
 */
const MARKED_AGAIN_WAIT_MS = 1500;

function lift(mine: number): void {
  const now = cover.peek();
  if (!now || mine !== turn) return;
  // As long as a screen takes to replace another (--dur-panel); at once with reduced motion.
  if (reducedMotion()) return void (cover.value = null);
  cover.value = { ...now, lifting: true };
  setTimeout(() => {
    if (mine === turn) cover.value = null;
  }, motionMs('--dur-panel'));
}

/** Once the opening is over: hold the page while the pack gets ready, then lift it. */
async function liftWhenFinished(mine: number): Promise<void> {
  // A file that did not open says why in the page's place at once (story O4).
  if (openFailure.peek() !== null) return lift(mine);
  // The language pack starts right after the book is shown (offerAnalyser), in the same task as the opening ends.
  await afterFrame();
  if (mine !== turn) return;
  if (languagePackLoading.peek()) {
    const now = cover.peek();
    if (now) cover.value = { ...now, pack: true };
    await over(languagePackLoading);
    // The page is split again with the pack's words, and marked, before it is shown (startAnalyser in analysers.ts
    // starts that in the same task as the pack is ready).
    await afterFrame();
    await inTime(over(wordsBeingMarked), MARKED_AGAIN_WAIT_MS);
    if (mine !== turn) return;
    await afterFrame();
  }
  lift(mine);
}

/** Follow the opening: the page comes with a first opening and is held past its end until the page is finished. */
effect(() => {
  const now = opening.value;
  const mine = ++turn;
  if (now?.first) {
    cover.value = { open: now, pack: now.pack ?? false, lifting: false };
    return;
  }
  const held = cover.peek();
  if (!held || held.lifting) return;
  // Another book opening over the one on screen shows that one meanwhile (the footline says what opens).
  if (now) {
    cover.value = null;
    return;
  }
  void liftWhenFinished(mine);
});
