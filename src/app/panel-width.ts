/**
 * The vocabulary panel's width, chosen by dragging its edge wider than a
 * phone, and kept for next time. Stored in CSS pixels; null means the panel's
 * own width (a phone's, PHONE_LAYOUT_WIDTH). The CSS keeps the book at least BOOK_ROOM_REM wide
 * however wide the stored width is (vocab-panel.css, --hl-vocab-w).
 */
import { readStored, writeStored } from '../storage';
import { PHONE_LAYOUT_WIDTH } from '../screen-size';

export const PANEL_WIDTH_KEY = 'hilight-vocab-width';
/** Set on the root while an edge of a column is dragged (PanelResizer.tsx). */
export const RESIZING_CLASS = 'resizing-panel';
/** Sent on the window when a drag of an edge ends, so that what waited for it (the page's rewrap, page-room.ts) happens once. */
export const PANEL_RESIZED = 'hl-panel-resized';

/** The panel's own width, which is also the narrowest a drag makes it. */
export const DEFAULT_WIDTH_REM = PHONE_LAYOUT_WIDTH / 16;
/** The widest a drag makes it: past this the lines of a sentence get too long to read. */
export const MAX_WIDTH_REM = 48;
/** What a drag leaves of the window for the book, at the least. */
export const BOOK_ROOM_REM = 22.5;
/** One press of an arrow key on the edge. */
export const KEY_STEP_PX = 16;

/** Vocabulary with a word open beside its list (VT10): a width of its own, kept apart from the list's alone. */
export const VOCAB_WORD_PLACE = 'vocab-word';

/** How far a place's edge may be dragged, in rem, where its own width is not the narrowest. */
export interface WidthLimits {
  min: number;
  max: number;
}

/**
 * Places whose edge drags both ways from their own width. Sort shows its list (12.5rem) beside the card: at 30rem the
 * card keeps 17.5rem; at 60rem the panel is as wide as Vocabulary with a word open beside its list. Vocabulary with a
 * word open beside its list (VT10) opens at 48rem and drags between 42.1875rem (the list keeps a phone's 23.4375rem, the word 18.75rem,
 * about a phone's width) and 60rem (Ane 8 Dec: 60rem was too wide, and its edge could not be dragged narrower).
 */
export const PLACE_LIMITS_REM: Readonly<Record<string, WidthLimits>> = {
  sort: { min: 30, max: 60 },
  [VOCAB_WORD_PLACE]: { min: 42.1875, max: 60 },
};

/**
 * The narrowest and widest the panel may be, in pixels, for a window of that width and a rem of that size. Without
 * limits the panel's own width is the narrowest; the book always keeps BOOK_ROOM_REM.
 */
export function widthBounds(viewportPx: number, remPx: number, ownPx = DEFAULT_WIDTH_REM * remPx, limits?: WidthLimits): { min: number; max: number } {
  const min = limits ? limits.min * remPx : ownPx;
  const widest = (limits?.max ?? MAX_WIDTH_REM) * remPx;
  const max = Math.max(min, Math.min(widest, viewportPx - BOOK_ROOM_REM * remPx));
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
