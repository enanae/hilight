/**
 * The ring of levels while a finger holds it open (hold a word, then slide:
 * gestures.ts; drawn by components/LevelRing.tsx; geometry in
 * levels/ring.ts), and the reader's setting that turns the tap's level
 * change off for readers who choose levels with the ring and the popup only.
 */
import { effect, signal } from '@preact/signals';
import { placeRing, sectorAt, type RingBox, type RingShape } from '../levels/ring';
import { readStored, writeStored } from '../storage';

export interface OpenRing {
  /** Where the finger came down. */
  start: { x: number; y: number };
  /** The ring's centre on screen: the start, unless that put the ring past an edge of the reading area (placeRing). */
  centre: { x: number; y: number };
  /** The word's level now, as a stored id. */
  current: number;
  /** The sector under the finger (an index into the levels), or null in the hole or outside the ring. */
  hover: number | null;
  /** How many sectors: the number of levels when it opened. */
  count: number;
  /** The held word's box on screen, which the ring leaves in view (LevelRing.tsx). */
  word?: RingBox;
  /** A whole ring, or its top only (the hold menu: levels/ring.ts). */
  shape: RingShape;
}

/** The ring on screen, or null. */
export const levelRing = signal<OpenRing | null>(null);

/** Open the ring for a finger that came down at (x, y), inside `area` (the reading area between the bars). */
export function showRing(x: number, y: number, area: RingBox, current: number, count: number, shape: RingShape = 'full', word?: RingBox): void {
  const centre = placeRing(x, y, area, { shape });
  levelRing.value = { start: { x, y }, centre: { x: centre.x, y: centre.y }, current, hover: null, count, shape, ...(word && { word }) };
}

/** The finger moved to (x, y): the sector under it is the one shown as chosen. */
export function hoverRing(x: number, y: number): void {
  const ring = levelRing.value;
  if (!ring) return;
  const hover = sectorAt(x - ring.centre.x, y - ring.centre.y, ring.count, { shape: ring.shape });
  if (hover !== ring.hover) levelRing.value = { ...ring, hover };
}

/** Close the ring; returns the sector under (x, y), or null when nothing is chosen (lifted in the hole, outside, or cancelled). */
export function closeRing(at: { x: number; y: number } | null): number | null {
  const ring = levelRing.value;
  levelRing.value = null;
  if (!ring || !at) return null;
  return sectorAt(at.x - ring.centre.x, at.y - ring.centre.y, ring.count, { shape: ring.shape });
}

/** Where the reader's choice "a tap changes the word's level" is kept: 'off' when turned off. */
export const TAP_CHANGES_LEVEL_KEY = 'hilight-tap-changes-level';

/** Whether a tap on a word moves it one level along (the default); off, a tap on a word does nothing to it. */
export const tapChangesLevel = signal(readStored(TAP_CHANGES_LEVEL_KEY) !== 'off');
effect(() => void writeStored(TAP_CHANGES_LEVEL_KEY, tapChangesLevel.value ? 'on' : 'off'));
