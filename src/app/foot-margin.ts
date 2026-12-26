/**
 * The foot margin of a vertical page on a phone (story VR1): the columns end above the height of the word's low panel,
 * so that the low panel never covers a word and opening it moves no text. The height is the low panel's own, as last
 * drawn with room for a definition of the most lines it shows (the panel is as tall as its definition), kept between
 * visits so that the page is laid out at the right height before the panel first opens.
 *
 * It is the height of the tallest panel of the usual parts drawn so far, not the last one's: some words have a reading
 * over them or a line for their ending and others have neither, and a margin that followed each word's panel laid the
 * whole page out again at nearly every new word (24 Dec 2026). A panel with more in it (a phrase the word is part of, a
 * translation) mostly fits in that room, which is kept for the longest definition; where it does not, the margin is as
 * tall as that panel until the next word.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

const KEY = 'hilight-low-panel-height';
/**
 * The low panel's height for a Japanese word with its reading, on a phone 375 px wide at the default text size, with
 * room for a definition of three lines, the most it shows: until it has been drawn once.
 */
const FIRST_GUESS = 382;
/**
 * A panel at most this much taller than the margin's room still fits in it, and the page is not laid out again for it:
 * the columns end 16 px above that room (reader-area.css).
 */
const FITS_PX = 8;

/** The usual height, and the text size and width it was measured at: at another, the panel has other line heights. */
interface UsualHeight {
  px: number;
  shape: string;
}

/** Kept as "382 375px 18px"; earlier versions kept the height alone. */
function stored(): UsualHeight {
  const [height, ...shape] = (readStored(KEY) ?? '').split(' ');
  const px = Number(height);
  return Number.isFinite(px) && px > 0 ? { px, shape: shape.join(' ') } : { px: FIRST_GUESS, shape: '' };
}

let usual = stored();

/** The low panel's height, in px, that the foot margin keeps room for. */
export const lowPanelHeight = signal(usual.px);

export interface DrawnPanel {
  /** Its height as it stands. */
  height: number;
  /** How much taller it would be with the longest definition; null when it holds more than the parts every word can have. */
  growth: number | null;
  /** Its text size and width. */
  shape: string;
}

/** The low panel was drawn: the foot margin keeps room for it, and for the tallest usual one before it. */
export function lowPanelDrawn({ height, growth, shape }: DrawnPanel): void {
  if (growth !== null) keepUsual(height + growth, shape);
  lowPanelHeight.value = height - usual.px > FITS_PX ? Math.round(height) : usual.px;
}

function keepUsual(height: number, shape: string): void {
  const taller = height - usual.px;
  const fits = shape === usual.shape ? taller <= FITS_PX : Math.abs(taller) <= FITS_PX;
  if (fits && shape === usual.shape) return;
  usual = { px: fits ? usual.px : Math.round(height), shape };
  writeStored(KEY, `${usual.px} ${shape}`);
}

effect(() => {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--hl-low-panel', `${lowPanelHeight.value}px`);
});
