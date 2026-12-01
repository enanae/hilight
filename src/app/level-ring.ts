/**
 * The ring of levels while a finger holds it open (hold a word, then slide:
 * gestures.ts; drawn by components/LevelRing.tsx; geometry in
 * levels/ring.ts), and the reader's setting that turns the tap's level
 * change off for readers who choose levels with the ring and the popup only.
 */
import { effect, signal } from '@preact/signals';
import { placeRing, ringAnchor, ringOuter, sectorAt, type RingBox, type RingShape } from '../levels/ring';
import { readStored, writeStored } from '../storage';

export interface OpenRing {
  /** The ring's centre on screen: on the finger for a whole ring, on the held word's edge for a half (ringAnchor), moved where that put it past an edge of the reading area (placeRing). */
  centre: { x: number; y: number };
  /** Its outer radius, which grows with the number of levels (ringOuter). */
  outer: number;
  /** The word's level now, as a stored id. */
  current: number;
  /** The sector under the finger (an index into the levels), or null in the hole or outside the ring. */
  hover: number | null;
  /** How many sectors: the number of levels when it opened. */
  count: number;
  /** The held word's box on screen, which the ring leaves in view where it was moved over it (LevelRing.tsx). */
  word?: RingBox;
  /** A whole ring, or its top only (the hold menu: levels/ring.ts). */
  shape: RingShape;
}

/** The ring on screen, or null. */
export const levelRing = signal<OpenRing | null>(null);

/** Open the ring for a finger that came down at (x, y), inside `area` (the reading area between the bars). */
export function showRing(x: number, y: number, area: RingBox, current: number, count: number, shape: RingShape = 'half', word?: RingBox): void {
  const outer = ringOuter(count, shape);
  const anchor = ringAnchor({ x, y }, word, shape);
  const centre = placeRing(anchor.x, anchor.y, area, { shape, outer });
  levelRing.value = { centre: { x: centre.x, y: centre.y }, outer, current, hover: null, count, shape, ...(word && { word }) };
}

/** The finger moved to (x, y): the sector under it is the one shown as chosen. */
export function hoverRing(x: number, y: number): void {
  const ring = levelRing.value;
  if (!ring) return;
  const hover = sectorAt(x - ring.centre.x, y - ring.centre.y, ring.count, { shape: ring.shape, outer: ring.outer });
  if (hover !== ring.hover) levelRing.value = { ...ring, hover };
}

/** Close the ring; returns the sector under (x, y), or null when nothing is chosen (lifted in the hole, outside, or cancelled). */
export function closeRing(at: { x: number; y: number } | null): number | null {
  const ring = levelRing.value;
  levelRing.value = null;
  if (!ring || !at) return null;
  return sectorAt(at.x - ring.centre.x, at.y - ring.centre.y, ring.count, { shape: ring.shape, outer: ring.outer });
}

/** Where the reader's choice "a tap changes the word's level" is kept: 'off' when turned off. */
export const TAP_CHANGES_LEVEL_KEY = 'hilight-tap-changes-level';

/** Whether a tap on a word moves it one level along (the default); off, a tap on a word does nothing to it. */
export const tapChangesLevel = signal(readStored(TAP_CHANGES_LEVEL_KEY) !== 'off');
effect(() => void writeStored(TAP_CHANGES_LEVEL_KEY, tapChangesLevel.value ? 'on' : 'off'));
