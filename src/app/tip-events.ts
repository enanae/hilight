/**
 * What the reader does that tips are about (tips.ts, round A story MA8): a gesture a tip teaches, which makes its tip
 * done, and the longer ways a tip has a shorter way for, which bring it.
 *
 * Heard where the app already tells it: a phrase's sheet opening and closing, a word opened by a tap or a click on the
 * page (wordOpenedByTap, from actions.ts). The drag of an end and the arrows are told by their own code
 * (end-handles.ts, word-mode.ts).
 */
import type { StopRule } from '../reader/word-stops';
import { effect, untracked } from '@preact/signals';
import { phrase } from '../phrases/selection';
import { offerTip, tipDone } from './tips';

/** Opening the next new word by tapping it this many times in a row brings the › tip (or, with a mouse, the keys). */
export const TAPS_IN_A_ROW = 3;
/** Two words side by side opened within this long bring the phrase tip. */
export const NEIGHBOURS_MS = 4000;

/** The word last opened by a tap, when, and how many times in a row a tap opened the next new word. */
let last: { span: HTMLElement; at: number } | null = null;
let inARow = 0;

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The word beside another on the page (Reader.wordBeside), by the rule of which words it stops at. */
type WordBeside = (from: HTMLElement, dir: 1 | -1, rule: StopRule) => { span: HTMLElement } | null;

/** A word was opened by a tap or a click on the page. */
export function wordOpenedByTap(span: HTMLElement, wordBeside: WordBeside): void {
  const at = now();
  const before = last;
  last = { span, at };
  if (!before || before.span === span) {
    inARow = 0;
    return;
  }
  const beside = [wordBeside(before.span, 1, 'every')?.span, wordBeside(before.span, -1, 'every')?.span];
  if (at - before.at <= NEIGHBOURS_MS && beside.includes(span)) offerTip('neighbours');
  inARow = wordBeside(before.span, 1, 'not-known')?.span === span ? inARow + 1 : 0;
  if (inARow >= TAPS_IN_A_ROW) {
    inARow = 0;
    offerTip('next-word-by-tap');
  }
}

/** The words of the phrase last closed, to know when the same phrase is selected again with other ends. */
let closedPhrase: readonly HTMLElement[] | null = null;

/** Start hearing them. Returns a function that stops. */
export function startTipEvents(): () => void {
  let open: readonly HTMLElement[] | null = null;
  const stops = [
    effect(() => {
      const shown = phrase.value;
      untracked(() => {
        if (shown === null) {
          if (open) closedPhrase = open;
          open = null;
          return;
        }
        if (shown.saved) return;
        tipDone('phrase');
        const words = shown.words;
        const again = closedPhrase !== null && words.some((word) => closedPhrase!.includes(word));
        const otherEnds = closedPhrase !== null && (words[0] !== closedPhrase[0] || words.at(-1) !== closedPhrase.at(-1));
        if (open === null && again && otherEnds) offerTip('phrase-again');
        open = words;
      });
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
