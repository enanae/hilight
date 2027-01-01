/**
 * The loading page (Ane, 17 Dec: "a proper loading screen opening immediately onto a finished loaded site, instead of
 * elements popping in one after the other"). One page stands in the book's place from the first moment a book opens
 * with none on screen (index.html draws the same page before the script runs) until the page under it is finished:
 * the text laid out with its marks and, for a language with a language pack, the pack ready. Then it is gone at once:
 * in a fade its words lay across those of the book (filmed 29 Dec 2026). Nothing on the reading screen appears piece by
 * piece under it: the frame (the place at the foot, the book's strip under its name) waits for it too (pageCovered).
 *
 * The rule for the whole app (style guide 2.13, motion rule 4, and design guidelines): a screen that takes time to
 * get ready is shown once, finished. Until then the reader sees one loading page, never a half-drawn screen.
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { opening, type Opening } from './opening';
import { openFailure } from './open-failure';
import { languagePackLoading, wordsBeingMarked } from './state';
import { afterFrame } from '../browser-turns';
import { inTime } from '../in-time';

export interface Cover {
  /** The opening the page shows: its title, where the book came from, and the step reached. */
  open: Opening;
  /** The book is shown under it and the language pack is still getting ready: the last step names the pack. */
  pack: boolean;
  /** When the wait began, on performance.now()'s clock. */
  since: number;
}

/** The loading page shown now, or null. */
export const cover = signal<Cover | null>(null);

/** True while the loading page hides the page under it: the frame waits for it too. */
export const pageCovered = computed(() => cover.value !== null);

/**
 * True while the page index.html drew at launch stands there: what it does not draw, the house at the top, comes with
 * the book's text and not a moment before it. A book opened later slides in with its house (motion.css 4).
 */
export const coveredSinceLaunch = computed(() => cover.value?.since === 0);

/**
 * How long the loading page is an empty page, with the book's name at its foot, before it says what is being done. Most
 * openings are over by then, and their steps only flickered past (Ane, 29 Dec 2026: "glitchy looking loading
 * sequence"). index.html's page waits as long: --opening-steps-shown in theme-tokens.css.
 */
export const STEPS_WAIT_MS = 1000;

/**
 * How long the loading page stays up before it says what takes longer (Ane, 18 Dec: long books and the heavy language
 * packs). A usual opening is over well before this, so it never shows the line.
 */
export const LONG_WAIT_MS = 3000;

/** True once the loading page has been up for `ms`, until it goes. */
function coverUpFor(ms: number): ReadonlySignal<boolean> {
  const upFor = signal(false);
  const began = computed(() => cover.value?.since ?? null);
  effect(() => {
    const left = began.value === null ? null : began.value + ms - performance.now();
    // Over already, when index.html's page has waited it out: at once, so that no picture between the two is without it.
    upFor.value = left !== null && left <= 0;
    if (left === null || left <= 0) return;
    const timer = setTimeout(() => (upFor.value = true), left);
    return () => clearTimeout(timer);
  });
  return upFor;
}

export const coverSaysSteps = coverUpFor(STEPS_WAIT_MS);
export const coverLong = coverUpFor(LONG_WAIT_MS);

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

/** Once the opening is over: hold the page while the pack gets ready, then take it away. */
async function uncoverWhenFinished(mine: number): Promise<void> {
  // A file that did not open says why in the page's place at once (story O4).
  if (openFailure.peek() !== null) return void (cover.value = null);
  // The language pack starts right after the book is shown (offerAnalyser), in the same task as the opening ends. The
  // buttons at the chapter's start and end are drawn one picture after its text: hence two.
  await afterFrame();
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
    if (mine !== turn) return;
  }
  cover.value = null;
}

/** Follow the opening: the page comes with a first opening and is held past its end until the page is finished. */
effect(() => {
  const now = opening.value;
  const mine = ++turn;
  if (now?.first) {
    cover.value = { open: now, pack: now.pack ?? false, since: now.since ?? cover.peek()?.since ?? performance.now() };
    return;
  }
  const held = cover.peek();
  if (!held) return;
  // Another book opening over the one on screen shows that one meanwhile (the footline says what opens).
  if (now) {
    cover.value = null;
    return;
  }
  void uncoverWhenFinished(mine);
});
