/**
 * Tips (round A, story MA8): a tip shows only right after the reader did something the long way, once each, ever, and
 * never once they have used the gesture it teaches. No tip shows as a book opens, and no word is outlined. What a tap
 * on a word does is said once, by a line in the box above page one (firstGestureLine).
 *
 * The four tips and what brings each:
 * - › in an open word: the reader opened the next new word by tapping it, three times in a row (tip-triggers.ts);
 * - with a mouse, → or Tab: the same with three clicks;
 * - a phrase: the reader opened two words side by side within a few seconds;
 * - dragging a phrase's ends: the reader closed a phrase and selected it again with different ends.
 *
 * A tip sits just above the open panel, or above the bottom bar when nothing is open, until × or the reader's next
 * step. Only new readers get tips: a device that has shown the earlier first-visit hint (first-hint, before
 * 2026-12-02) belongs to a reader who knows the gestures. Help turns tips on and off.
 */
import { computed, signal } from '@preact/signals';
import { keptSetting, onceChosen } from '../kept-setting';
import { readStored } from '../storage';
import { gestureScheme, tapGivesMeaning } from './gesture-scheme';
import { firstLevelName, nextLevelOnPath } from './level-order';
import { levels, rtlShown, verticalShown } from './state';
import { clickChangesLevel } from './level-ring';
import { pointsWithMouse } from './input-modality';

export const TIPS_KEY = 'hilight-tips';
/** Written by the first-visit hint that the tips replace: its reader has read with HiLight before. */
const OLD_HINT_KEY = 'hilight-first-hint';

/**
 * Something a reader did that a tip teaches. 'word-by-word' is stepping with the arrows, or opening the first word
 * from the keyboard (the name stays as stored by earlier versions).
 */
export type TipEvent = 'meaning' | 'level-menu' | 'level-tap' | 'phrase' | 'ends' | 'word-by-word' | 'first-click';

/** How the small drawing beside a tip moves (tips.css, .tip-demo); 'arrows' and 'key' show the key or button to press. */
export type TipDemo = 'tap' | 'hold' | 'hold-up' | 'hold-along' | 'slide-along' | 'drag-dot' | 'click' | 'right-click' | 'drag' | 'key' | 'arrows';

export interface Tip {
  /** Done once the reader has done this, or once the tip has shown. */
  event: TipEvent;
  text: string;
  demo: TipDemo;
  /** A button beside the text, for a tip that offers a choice. */
  action?: { label: string; run(): void };
}

/** How the reader touches the page, which decides the tips. */
export type TipWay = 'tap-for-meaning' | 'tap-for-level' | 'mouse' | 'click-for-meaning';

/** What the reader did the long way, which a tip has a shorter way for. */
export type LongWay = 'next-word-by-tap' | 'neighbours' | 'phrase-again';

/** Dragging a phrase's ends, after the reader selected the phrase again with different ends. */
const DRAG_ENDS: Tip = { event: 'ends', text: 'Drag either end of a phrase to make it longer or shorter.', demo: 'drag-dot' };
/**
 * The arrow key that goes forward through the book, as the keys do (shortcuts.ts, popup-keys.ts): ← in a right-to-left
 * book and in vertical text, where the text runs left (R23 youssef-7: the tip said → in an Arabic book, where → goes back).
 */
export function forwardKeyArrow(): '←' | '→' {
  return rtlShown.value || verticalShown.value ? '←' : '→';
}

/** The word panel's step button to the next word, as drawn (PanelControls.tsx): ‹ in right-to-left text, ˅ in vertical text. */
export function nextWordButton(): '›' | '‹' | '˅' {
  return verticalShown.value ? '˅' : rtlShown.value ? '‹' : '›';
}

/** The arrows in an open word's panel (story R9), after three taps on the next new word. */
const ARROWS: Tip = {
  event: 'word-by-word',
  get text() {
    return `When a word is open, the ${nextWordButton()} arrow takes you to the next new word.`;
  },
  demo: 'arrows',
};
/** The keyboard way (seam fix Q5), after three clicks on the next new word. */
const KEYBOARD: Tip = {
  event: 'word-by-word',
  get text() {
    return `Press ${forwardKeyArrow()} or Tab to open the first new word on screen.`;
  },
  demo: 'key',
};

/** The phrase tip by how the reader touches the page. */
const PHRASE: Record<TipWay, Tip> = {
  'tap-for-meaning': { event: 'phrase', text: 'Hold a word and slide along the line to select a phrase.', demo: 'hold-along' },
  'tap-for-level': { event: 'phrase', text: 'Slide along the line from a word to select a phrase.', demo: 'slide-along' },
  mouse: { event: 'phrase', text: 'Drag across words to select a phrase.', demo: 'drag' },
  'click-for-meaning': { event: 'phrase', text: 'Drag across words to select a phrase.', demo: 'drag' },
};

/** The tip for a longer way, by how the reader touches the page. */
export function tipFor(way: LongWay, how: TipWay): Tip {
  if (way === 'phrase-again') return DRAG_ENDS;
  if (way === 'neighbours') return PHRASE[how];
  return how === 'mouse' || how === 'click-for-meaning' ? KEYBOARD : ARROWS;
}

/**
 * Every gesture tip in the reader's way, for Help's Tips card: what a tap (or click) on a word does, a phrase, a
 * phrase's ends, and the next new word.
 */
export function gestureTips(how: TipWay): Tip[] {
  const mouse = how === 'mouse' || how === 'click-for-meaning';
  const first: Tip = { event: 'meaning', text: firstGestureLine(how), demo: mouse ? 'click' : 'tap' };
  return [first, PHRASE[how], DRAG_ENDS, tipFor('next-word-by-tap', how)];
}

/** The line in the box above page one (MA8): what a tap (or a click) on a word does, in the reader's way. */
export function firstGestureLine(how: TipWay): string {
  const first = firstLevelName();
  switch (how) {
    case 'tap-for-meaning':
      return 'Tap a word to see its definition.';
    case 'tap-for-level':
      return `Tap a word to mark it ${first}. Tap again to mark it ${secondClickName()}.`;
    case 'mouse':
      return `Click a word to mark it ${first}. Click again to mark it ${secondClickName()}.`;
    case 'click-for-meaning':
      return 'Click a word to see its definition.';
  }
}

/** The level a second tap or click gives a new word: the next on the path after the first (Known with the three default levels). */
function secondClickName(): string {
  const second = nextLevelOnPath(nextLevelOnPath(0));
  return levels.value.find((level) => level.id === second)?.name ?? 'Known';
}

interface Stored {
  off: boolean;
  done: TipEvent[];
}

function tipsIn(raw: string | null): Stored {
  if (raw === null) return { off: readStored(OLD_HINT_KEY) !== null, done: [] };
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    return { off: value.off === true, done: Array.isArray(value.done) ? value.done : [] };
  } catch {
    return { off: true, done: [] };
  }
}

const state = keptSetting<Stored>(TIPS_KEY, onceChosen({ read: tipsIn, write: (tips) => JSON.stringify(tips) }));

function save(next: Stored): void {
  state.value = next;
}

/** How the reader touches the page now. */
export const tipWay = computed<TipWay>(() => {
  if (pointsWithMouse()) return clickChangesLevel.value ? 'mouse' : 'click-for-meaning';
  return tapGivesMeaning(gestureScheme.value) ? 'tap-for-meaning' : 'tap-for-level';
});

/** The tip on screen and when it came (performance.now()), or null. */
export const shownTip = signal<{ tip: Tip; at: number } | null>(null);

/** The reader just did `way` the long way: its tip shows, unless tips are off or it was shown or used before. */
export function offerTip(way: LongWay): void {
  const { off, done } = state.peek();
  const tip = tipFor(way, tipWay.peek());
  if (off || done.includes(tip.event) || shownTip.peek()?.tip.event === tip.event) return;
  // Once ever: shown is as good as used.
  save({ ...state.peek(), done: [...done, tip.event] });
  shownTip.value = { tip, at: typeof performance === 'undefined' ? Date.now() : performance.now() };
}

/**
 * The first click that marked a word on a laptop, for a reader whose clicks mark (the default until 25 Dec 2026,
 * level-ring.ts) and whose right-click shows the definition: the word's card opens with it once, and this tip says how to see a definition, with
 * the choice to swap the two. The start page had drawn a definition for a click, and a reader in the walks of 21 Dec
 * 2026 got a mark they never chose; interviews settled on telling them at the first click (thread "Walk through new,
 * returning and long-time use").
 */
export const FIRST_CLICK_TIP: Tip = {
  event: 'first-click',
  text: 'Click a word to mark it. To see its definition, right-click it or click with two fingers.',
  demo: 'right-click',
  action: { label: 'Show definitions on click', run: () => void (clickChangesLevel.value = false) },
};

/** Whether the first click that marks a word has yet to be told about (FIRST_CLICK_TIP): once ever, unless tips are off. */
export function firstClickToTell(): boolean {
  const { off, done } = state.peek();
  return pointsWithMouse() && clickChangesLevel.peek() && !off && !done.includes('first-click');
}

/** Tell the reader what their first click did (FIRST_CLICK_TIP). */
export function tellFirstClick(): void {
  if (!firstClickToTell()) return;
  save({ ...state.peek(), done: [...state.peek().done, 'first-click'] });
  shownTip.value = { tip: FIRST_CLICK_TIP, at: typeof performance === 'undefined' ? Date.now() : performance.now() };
}

/** × on the tip, or the reader's next step after it came at `when` (story MA9): it goes. */
export function closeTip(when?: number): void {
  const shown = shownTip.peek();
  if (shown && (when === undefined || shown.at < when)) shownTip.value = null;
}

/** The reader did something a tip teaches: that tip is never shown again, and goes if it is showing. */
export function tipDone(event: TipEvent): void {
  if (shownTip.peek()?.tip.event === event) shownTip.value = null;
  const now = state.peek();
  if (now.off || now.done.includes(event)) return;
  save({ ...now, done: [...now.done, event] });
}

/** Help's Tips off. */
export function turnTipsOff(): void {
  shownTip.value = null;
  save({ ...state.peek(), off: true });
}

/** Help's "Show the tips again": every tip can come again, as for a new reader. */
export function startTipsAgain(): void {
  save({ off: false, done: [] });
}

/** Whether tips are on (for Help's wording). */
export const tipsOn = computed(() => !state.value.off);
