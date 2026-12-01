/**
 * The ring of levels a finger opens on a phone (hold a word, then slide;
 * gestures.ts): the reader's levels as equal sectors of an annulus, the
 * first (unknown) centred at the top and the others clockwise in the order
 * of the levels. Lifting the finger on a sector chooses it; lifting in the
 * hole in the middle or outside the outer edge chooses nothing.
 *
 * Near an edge of the reading area the ring is moved, whole, to stay inside
 * it (placeRing): the sector chosen is always the one drawn under the finger,
 * measured from the ring's drawn centre, so every sector can be reached at
 * any edge. Where the finger came down is drawn as a dot.
 *
 * The 'half' shape (the phone's: the thumb hides whatever is drawn below
 * it) is a half disc standing on the held word's top edge (ringAnchor), its
 * sectors side by side from left to right, first on the left: the word stays
 * whole below it, and below and beside the finger stays free for sliding
 * along the line to select a phrase. 'side' is the same half turned to stand
 * on the word's right edge, for vertical text, whose lines run down. A half
 * grows with the number of levels (ringOuter), so that five or six names fit.
 */

/** The hub in the middle: lifting within it chooses nothing. */
export const RING_INNER_PX = 30;
/** The outer edge of a whole ring, and of a half with up to three levels: lifting beyond it chooses nothing. */
export const RING_OUTER_PX = 112;
/** The least width a half gives a label: "Unknown" whole at the smaller size five or six levels use. */
export const HALF_LABEL_MIN_PX = 64;
/** The gap between the held word's edge and the flat side of a half. */
export const RING_WORD_GAP_PX = 4;
/** The least space kept between the ring and the edge of the reading area. */
export const RING_MARGIN_PX = 8;

/** A box on screen, in the coordinates of getBoundingClientRect. */
export interface RingBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A whole ring, its top half, or its right half (see the top of this file). */
export type RingShape = 'full' | 'half' | 'side';

/** How wide a half's band is, centred on straight up (or right): a half turn, so that its flat side lies along the word. */
export const HALF_ARC_DEGREES = 180;

/** The outer edge for `count` levels: a half grows with the count, so that its sectors stay wide enough for a name. */
export function ringOuter(count: number, shape: RingShape): number {
  if (shape === 'full' || count <= 3) return RING_OUTER_PX;
  return count === 4 ? 128 : 148;
}

/**
 * Where a ring for a finger at `finger` on a word with box `word` is centred, before placeRing keeps it inside the
 * reading area: a whole ring on the finger; a half on the middle of the word's top edge (right edge for 'side'),
 * just clear of it, so that the finger starts below the half's flat side, where nothing is chosen.
 */
export function ringAnchor(finger: { x: number; y: number }, word: RingBox | undefined, shape: RingShape): { x: number; y: number } {
  if (!word || shape === 'full') return finger;
  if (shape === 'side') return { x: word.right + RING_WORD_GAP_PX, y: (word.top + word.bottom) / 2 };
  return { x: (word.left + word.right) / 2, y: word.top - RING_WORD_GAP_PX };
}

/** Where a half shape's band is centred, in degrees clockwise from straight up. */
function facing(shape: RingShape): number {
  return shape === 'side' ? 90 : 0;
}

/** How many degrees one of `count` sectors spans. */
function sectorWidth(count: number, shape: RingShape): number {
  return (shape === 'full' ? 360 : HALF_ARC_DEGREES) / count;
}

/** The angle, in degrees clockwise from straight up, at which sector `i` of `count` is centred. */
export function sectorAngle(i: number, count: number, shape: RingShape = 'full'): number {
  if (shape === 'full') return (360 * i) / count;
  return facing(shape) - HALF_ARC_DEGREES / 2 + sectorWidth(count, shape) * (i + 0.5);
}

/**
 * The sector under a point at (dx, dy) from the ring's centre (y grows
 * downwards), or null in the hole or beyond the outer edge.
 */
export function sectorAt(dx: number, dy: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX, shape = 'full' as RingShape } = {}): number | null {
  if (count < 1) return null;
  const distance = Math.hypot(dx, dy);
  if (distance < inner || distance > outer) return null;
  const width = sectorWidth(count, shape);
  if (shape !== 'full') {
    // Clockwise from the middle of the band, -180 to 180.
    const angle = ((((Math.atan2(dx, -dy) * 180) / Math.PI - facing(shape) + 540) % 360) - 180);
    if (Math.abs(angle) >= HALF_ARC_DEGREES / 2) return null;
    return Math.min(count - 1, Math.floor((angle + HALF_ARC_DEGREES / 2) / width));
  }
  // Clockwise from straight up, 0 to 360.
  const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return Math.floor(((angle + width / 2) % 360) / width);
}

/**
 * Where the ring's centre goes for a finger that came down at (x, y): there,
 * unless the ring would cross an edge of `area` (the reading area, between
 * the bars); then moved along that axis just far enough to be inside it with
 * RING_MARGIN_PX to spare. `shifted` says whether it moved.
 */
export function placeRing(x: number, y: number, area: RingBox, { outer = RING_OUTER_PX, margin = RING_MARGIN_PX, shape = 'full' as RingShape } = {}): { x: number; y: number; shifted: boolean } {
  const reach = outer + margin;
  // Room `before` the centre (left or above) and `after` it; a half needs room on its own side only.
  const fit = (at: number, low: number, high: number, before: number, after: number) => (high - low < before + after ? (low + high) / 2 : Math.min(Math.max(at, low + before), high - after));
  const cx = fit(x, area.left, area.right, shape === 'side' ? margin : reach, reach);
  const cy = fit(y, area.top, area.bottom, reach, shape === 'half' ? margin : reach);
  return { x: cx, y: cy, shifted: Math.abs(cx - x) > 0.5 || Math.abs(cy - y) > 0.5 };
}

/** An annular sector as an SVG path around (0, 0), from `inner` to `outer` (an `inner` of 0 makes a wedge), with `gap` px left on each side between sectors (none by default: the sectors' edges are drawn as lines, and a gap would show the text through it). */
export function sectorPath(i: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX, gap = 0, shape = 'full' as RingShape } = {}): string {
  const point = (radius: number, degrees: number) => {
    const r = (degrees * Math.PI) / 180;
    return `${(radius * Math.sin(r)).toFixed(2)} ${(-radius * Math.cos(r)).toFixed(2)}`;
  };
  const centre = sectorAngle(i, count, shape);
  const half = sectorWidth(count, shape) / 2;
  if (count === 1 && shape === 'full') {
    // A whole annulus: two half circles each way.
    return `M ${point(outer, 0)} A ${outer} ${outer} 0 1 1 ${point(outer, 180)} A ${outer} ${outer} 0 1 1 ${point(outer, 0)} M ${point(inner, 0)} A ${inner} ${inner} 0 1 0 ${point(inner, 180)} A ${inner} ${inner} 0 1 0 ${point(inner, 0)} Z`;
  }
  // The gap is a width, so its angle is larger at the inner edge.
  const outerGap = (gap / outer) * (180 / Math.PI);
  const innerGap = (gap / inner) * (180 / Math.PI);
  const large = 2 * half > 180 ? 1 : 0;
  return [
    `M ${point(outer, centre - half + outerGap)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${point(outer, centre + half - outerGap)}`,
    `L ${point(inner, centre + half - innerGap)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${point(inner, centre - half + innerGap)}`,
    'Z',
  ].join(' ');
}

/**
 * The widest a sector's label can be: the chord of the sector where the
 * label sits (labelPoint), at most 104 px; in a half at least HALF_LABEL_MIN_PX.
 */
export function labelWidth(count: number, shape: RingShape = 'full', { outer = RING_OUTER_PX } = {}): number {
  const at = labelPoint(0, count, { shape, outer });
  const halfAngle = (Math.min(sectorWidth(Math.max(count, 2), shape), 180) / 2) * (Math.PI / 180);
  const chord = Math.floor(2 * Math.hypot(at.x, at.y) * Math.sin(halfAngle));
  // A half's narrowest sectors still take a short name whole, just over their hairlines, rather than break it.
  return Math.min(104, shape === 'full' ? chord : Math.max(HALF_LABEL_MIN_PX, chord));
}

/** Where a sector's label is centred, from the ring's centre: halfway across the band, a little outward with few sectors. */
export function labelPoint(i: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX, shape = 'full' as RingShape } = {}): { x: number; y: number } {
  const radius = inner + (outer - inner) * (shape !== 'full' ? (count <= 3 ? 0.6 : 0.68) : count <= 3 ? 0.56 : 0.52);
  const r = (sectorAngle(i, count, shape) * Math.PI) / 180;
  return { x: radius * Math.sin(r), y: -radius * Math.cos(r) };
}
