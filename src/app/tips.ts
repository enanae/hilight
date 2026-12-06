/**
 * First-time teaching (launch plan D2): one tip at a time on the reading page,
 * each for one gesture, shown when the reader is ready for it and gone for
 * good once they have done what it says. A gesture the reader finds before its
 * tip comes is never taught. No slideshow before reading.
 *
 * Which tips, and in what order, follows how the reader touches the page: a
 * finger in the scheme where a tap gives the meaning (the hold menu, the
 * default), a finger in a scheme where a tap changes the level, or a mouse,
 * whose click changes the level or, with the gesture map's mouse row swapped,
 * gives the meaning.
 *
 * Only new readers get tips: a device that has shown the earlier first-visit
 * hint (first-hint, before 2026-12-02) belongs to a reader who knows the
 * gestures. The × on a tip turns all tips off; Help can start them over.
 */
import { computed, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { gestureScheme, tapGivesMeaning } from './gesture-scheme';
import { firstLevelName } from './level-order';
import { levels } from './state';
import { clickChangesLevel } from './level-ring';

export const TIPS_KEY = 'hilight-tips';
/** Written by the first-visit hint that the tips replace: its reader has read with HiLight before. */
const OLD_HINT_KEY = 'hilight-first-hint';

/**
 * Something a reader did that a tip teaches. 'word-by-word' is stepping with the arrows, or opening the first word
 * from the keyboard (the name stays as stored by earlier versions).
 */
export type TipEvent = 'meaning' | 'level-menu' | 'level-tap' | 'phrase' | 'ends' | 'word-by-word';

/** How the small drawing beside a tip moves (style.css, .tip-demo); 'arrows' and 'key' show the key or button to press. */
export type TipDemo = 'tap' | 'hold' | 'hold-up' | 'hold-along' | 'slide-along' | 'drag-dot' | 'click' | 'right-click' | 'drag' | 'key' | 'arrows';

/** Where a tip shows: the line under the text, or inside the phrase's sheet. */
export type TipPlace = 'page' | 'phrase';

export interface Tip {
  /** Done once the reader has done this. */
  event: TipEvent;
  text: string;
  demo: TipDemo;
  place: TipPlace;
}

/** How the reader touches the page, which decides the tips. */
export type TipWay = 'tap-for-meaning' | 'tap-for-level' | 'mouse' | 'click-for-meaning';

const DRAG_ENDS: Tip = { event: 'ends', text: 'Drag a dot at either end to make the phrase longer or shorter.', demo: 'drag-dot', place: 'phrase' };

/** The arrows in an open word's panel (story R9), taught after the first meaning (seam fix C1). */
const ARROWS: Tip = { event: 'word-by-word', text: 'In an open word, › goes on to the next new word.', demo: 'arrows', place: 'page' };
/** The keyboard way in (seam fix Q5), in place of the earlier Tab tip. */
const KEYBOARD: Tip = { event: 'word-by-word', text: 'Press → or Tab to open the first new word on screen.', demo: 'key', place: 'page' };

/** The tips for the reading screen of 3 Dec 2026 (seam fix C1, round 6 Q10): a word first, then the arrows, then a phrase. */
export const TIPS: Record<TipWay, readonly Tip[]> = {
  'tap-for-meaning': [
    { event: 'meaning', text: 'Tap a word to see its definition.', demo: 'tap', place: 'page' },
    ARROWS,
    { event: 'phrase', text: 'Hold a word and slide along the line to select a phrase.', demo: 'hold-along', place: 'page' },
    DRAG_ENDS,
  ],
  'tap-for-level': [
    { event: 'level-tap', text: 'Tap a word to mark it Learning. Tap again for Known.', demo: 'tap', place: 'page' },
    { event: 'meaning', text: 'Long-press a word and let go to see its definition.', demo: 'hold', place: 'page' },
    ARROWS,
    { event: 'phrase', text: 'Slide along the line from a word to select a phrase.', demo: 'slide-along', place: 'page' },
    DRAG_ENDS,
  ],
  mouse: [
    { event: 'level-tap', text: 'Click a word to mark it Learning. Click again for Known.', demo: 'click', place: 'page' },
    // Right after the first click (story RT9, Ane's pick): what a click does, also with a card open, and the other way.
    { event: 'meaning', text: 'A click changes a word\'s level, also while a word is open. Right-click a word for its definition.', demo: 'right-click', place: 'page' },
    { event: 'phrase', text: 'Drag across words to select a phrase.', demo: 'drag', place: 'page' },
    KEYBOARD,
  ],
  'click-for-meaning': [
    { event: 'meaning', text: 'Click a word to see its definition.', demo: 'click', place: 'page' },
    { event: 'level-tap', text: 'Right-click a word to mark it Learning. Right-click again for Known.', demo: 'right-click', place: 'page' },
    { event: 'phrase', text: 'Drag across words to select a phrase.', demo: 'drag', place: 'page' },
    KEYBOARD,
  ],
};

/** The ends tip goes after it has been shown in this many phrases, dragged or not. */
const ENDS_SHOWINGS = 2;

interface Stored {
  off: boolean;
  done: TipEvent[];
  endsShown: number;
}

function readTips(): Stored {
  const raw = readStored(TIPS_KEY);
  if (raw === null) return { off: readStored(OLD_HINT_KEY) !== null, done: [], endsShown: 0 };
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    return { off: value.off === true, done: Array.isArray(value.done) ? value.done : [], endsShown: Number(value.endsShown) || 0 };
  } catch {
    return { off: true, done: [], endsShown: 0 };
  }
}

const state = signal<Stored>(readTips());

function save(next: Stored): void {
  state.value = next;
  writeStored(TIPS_KEY, JSON.stringify(next));
}

/** Whether the reader last touched the page with a finger or pen (else a mouse); at first, what the screen offers. */
const fingerInUse = signal(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => void (fingerInUse.value = event.pointerType !== 'mouse'), true);
}

/** How the reader touches the page now. */
export const tipWay = computed<TipWay>(() => {
  if (!fingerInUse.value) return clickChangesLevel.value ? 'mouse' : 'click-for-meaning';
  return tapGivesMeaning(gestureScheme.value) ? 'tap-for-meaning' : 'tap-for-level';
});

/** The tip the reader is at: the first of their way not yet done, or null when all are done or tips are off. */
export const currentTip = computed<Tip | null>(() => {
  const { off, done } = state.value;
  if (off) return null;
  const tip = TIPS[tipWay.value].find((tip) => !done.includes(tip.event)) ?? null;
  return tip && withLevelNames(tip);
});

/** A tip about marking says the reader's own level names: "mark it New" when their first level is New. */
function withLevelNames(tip: Tip): Tip {
  if (tip.event !== 'level-tap') return tip;
  const known = levels.value.at(-1)?.name ?? 'Known';
  return { ...tip, text: tip.text.replace('Learning', firstLevelName()).replace(/Known\.$/, `${known}.`) };
}

/** The reader did something a tip teaches: that tip is never shown again, wherever it is in the order. */
export function tipDone(event: TipEvent): void {
  const now = state.peek();
  if (now.off || now.done.includes(event)) return;
  save({ ...now, done: [...now.done, event] });
}

/** The ends tip was shown in a phrase's sheet; after ENDS_SHOWINGS phrases it counts as done. */
export function endsTipShown(): void {
  const now = state.peek();
  const endsShown = now.endsShown + 1;
  save({ ...now, endsShown, done: endsShown >= ENDS_SHOWINGS && !now.done.includes('ends') ? [...now.done, 'ends'] : now.done });
}

/** The × on a tip: no more tips. */
export function turnTipsOff(): void {
  save({ ...state.peek(), off: true });
}

/** Help's "Show the tips again": from the first tip, as for a new reader. */
export function startTipsAgain(): void {
  save({ off: false, done: [], endsShown: 0 });
}

/** Whether tips are on (for Help's wording). */
export const tipsOn = computed(() => !state.value.off);

/** For tests: as stored now, as on a fresh load. */
export function reloadTips(): void {
  state.value = readTips();
}
