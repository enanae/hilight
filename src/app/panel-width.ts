/**
 * The vocabulary panel's width, chosen by dragging its edge wider than a
 * phone, and kept for next time. Stored in CSS pixels; null means the panel's
 * own width (21.25rem). The CSS keeps the book at least BOOK_ROOM_REM wide
 * however wide the stored width is (style.css, --hl-vocab-w).
 */
import { readStored, writeStored } from '../storage';

export const PANEL_WIDTH_KEY = 'hilight-vocab-width';

/** The panel's own width, which is also the narrowest a drag makes it. */
export const DEFAULT_WIDTH_REM = 21.25;
/** The widest a drag makes it: past this the lines of a sentence get too long to read. */
export const MAX_WIDTH_REM = 48;
/** What a drag leaves of the window for the book, at the least. */
export const BOOK_ROOM_REM = 22.5;
/** One press of an arrow key on the edge. */
export const KEY_STEP_PX = 16;

/** The narrowest and widest the panel may be, in pixels, for a window of that width and a rem of that size. */
export function widthBounds(viewportPx: number, remPx: number, ownPx = DEFAULT_WIDTH_REM * remPx): { min: number; max: number } {
  const min = ownPx;
  const max = Math.max(min, Math.min(MAX_WIDTH_REM * remPx, viewportPx - BOOK_ROOM_REM * remPx));
  return { min, max };
}

/** A width brought inside the bounds, in whole pixels. */
export function clampWidth(widthPx: number, bounds: { min: number; max: number }): number {
  return Math.round(Math.min(Math.max(widthPx, bounds.min), bounds.max));
}

/**
 * Where a place's width is kept: Vocabulary's as before; every other place in the column on a computer its own
 * (round E, Frame A: a width the reader drags is kept per place).
 */
export function widthKey(place: string | null = null): string {
  return place === null ? PANEL_WIDTH_KEY : `hilight-column-width-${place}`;
}

/** The width stored last, or null when none is (or what is stored is not a width). */
export function readPanelWidth(place: string | null = null): number | null {
  const stored = Number(readStored(widthKey(place)));
  return Number.isFinite(stored) && stored > 0 ? stored : null;
}

/** Keep the width for next time; null goes back to the panel's own width. */
export function savePanelWidth(widthPx: number | null, place: string | null = null): void {
  writeStored(widthKey(place), widthPx === null ? '' : String(Math.round(widthPx)));
}
