/**
 * The menu of levels while a finger holds it open (hold a word, then slide:
 * gestures.ts; drawn by components/LevelRing.tsx; geometry in
 * levels/strip.ts), and the reader's choice of what a mouse click does.
 * It was a ring, and keeps that name in the code: a strip of levels above the
 * word, like the phone's own edit menu.
 */
import { effect, signal } from '@preact/signals';
import { cellAt, layoutStrip, type StripBox, type StripLayout, type StripOrientation } from '../levels/strip';
import { readStored, writeStored } from '../storage';

export interface OpenRing {
  /** Where the strip is and how its cells lie. */
  layout: StripLayout;
  /** The word's level now, as a stored id. */
  current: number;
  /** The cell under the finger (an index into the levels), or null outside the strip's zone. */
  hover: number | null;
  /** How many cells: the number of levels when it opened. */
  count: number;
  /**
   * Set once the finger lifted without choosing, for a strip opened from a word in a panel (PanelWord.tsx): the strip
   * stays open, its cells take taps, and a tap gives the cell's index here. Absent while a finger holds the strip.
   */
  pick?: (index: number) => void;
}

/** The menu on screen, or null. */
export const levelRing = signal<OpenRing | null>(null);

/**
 * Open the menu for a finger on `word` (its box on screen), inside `area` (the reading area between the bars): a row
 * above the word, or a column right of it in vertical text.
 */
export function showRing(word: StripBox, area: StripBox, current: number, count: number, orientation: StripOrientation): void {
  levelRing.value = { layout: layoutStrip(count, word, area, orientation), current, hover: null, count };
}

/** The finger moved to (x, y): the cell under it is the one shown as chosen. */
export function hoverRing(x: number, y: number): void {
  const ring = levelRing.value;
  if (!ring) return;
  const hover = cellAt(ring.layout, ring.count, x, y);
  if (hover !== ring.hover) levelRing.value = { ...ring, hover };
}

/** Close the menu; returns the cell under (x, y), or null when nothing is chosen (lifted outside its zone, or cancelled). */
export function closeRing(at: { x: number; y: number } | null): number | null {
  const ring = levelRing.value;
  levelRing.value = null;
  if (!ring || !at) return null;
  return cellAt(ring.layout, ring.count, at.x, at.y);
}

/** Keep the strip open after the finger lifted without choosing: its cells then take taps, each calling `pick`. */
export function pinRing(pick: (index: number) => void): void {
  const ring = levelRing.value;
  if (ring) levelRing.value = { ...ring, hover: null, pick };
}

/** Where the reader's choice for a mouse is kept: 'on' (a click changes the word's level), 'off' (a click gives the meaning). */
export const TAP_CHANGES_LEVEL_KEY = 'hilight-tap-changes-level';

/**
 * What a click on a word does (Settings → Reading → Opening a word → When you click a word): off, the default, it shows the definition,
 * as a tap does on a phone, and a right-click moves the word one level along; on, the two swap. A click marked by
 * default until 25 Dec 2026, when Ane changed it for new readers: all three laptop readers of the first-visit
 * interviews expected a definition, and two marked words Known without wanting to. The value has always been kept from
 * the first visit on, so a device that used HiLight before has 'on' and keeps it.
 */
export const clickChangesLevel = signal(readStored(TAP_CHANGES_LEVEL_KEY) === 'on');
effect(() => void writeStored(TAP_CHANGES_LEVEL_KEY, clickChangesLevel.value ? 'on' : 'off'));
