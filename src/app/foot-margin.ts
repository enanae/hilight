/**
 * The foot margin of a vertical page on a phone (story VR1): the columns end above the height of the word's low panel,
 * so that the low panel never covers a word and opening it moves no text. The height is the low panel's own, as last
 * drawn with room for a definition of the most lines it shows (the panel is as tall as its definition), kept between
 * visits so that the page is laid out at the right height before the panel first opens.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

const KEY = 'hilight-low-panel-height';
/**
 * The low panel's height on a 375 × 812 phone with the default text size, until it has been drawn once: 206 px, 47 px
 * more since the row of Listen, Translate the sentence and Fix (WP2), and 7 px more for a definition of three lines,
 * the most it shows (focus group, 9 Dec), and 60 px more since ‹ and Next word have a row of their own above Close
 * (ergonomics round, 9 Dec).
 */
const FIRST_GUESS = 320;
/** A change smaller than this is the same height: the page is not laid out again for it. */
const SAME = 1;

function stored(): number {
  const value = Number(readStored(KEY));
  return Number.isFinite(value) && value > 0 ? value : FIRST_GUESS;
}

/** The low panel's height, in px, that the foot margin keeps room for. */
export const lowPanelHeight = signal(stored());

/** The low panel was drawn at this height: the foot margin follows it if it changed (another text size). */
export function lowPanelDrawn(height: number): void {
  if (Math.abs(height - lowPanelHeight.value) < SAME) return;
  const rounded = Math.round(height);
  lowPanelHeight.value = rounded;
  writeStored(KEY, String(rounded));
}

effect(() => {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--hl-low-panel', `${lowPanelHeight.value}px`);
});
