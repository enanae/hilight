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
 */

/** The hole in the middle: lifting within it chooses nothing (about 24 px around where the finger came down). */
export const RING_INNER_PX = 26;
/** How far out the ring is drawn clear, so that a held word of usual length shows through it; the band fades in from here (LevelRing.tsx). Only drawing: choosing still starts at RING_INNER_PX. */
export const RING_CLEAR_PX = 40;
/** The outer edge: lifting beyond it chooses nothing. Six sectors are then 71 px wide halfway out, 84 px deep. */
export const RING_OUTER_PX = 110;
/** The least space kept between the ring and the edge of the reading area. */
export const RING_MARGIN_PX = 8;

/** A box on screen, in the coordinates of getBoundingClientRect. */
export interface RingBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The angle, in degrees clockwise from straight up, at which sector `i` of `count` is centred. */
export function sectorAngle(i: number, count: number): number {
  return (360 * i) / count;
}

/**
 * The sector under a point at (dx, dy) from the ring's centre (y grows
 * downwards), or null in the hole or beyond the outer edge.
 */
export function sectorAt(dx: number, dy: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX } = {}): number | null {
  if (count < 1) return null;
  const distance = Math.hypot(dx, dy);
  if (distance < inner || distance > outer) return null;
  // Clockwise from straight up, 0 to 360.
  const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  const width = 360 / count;
  return Math.floor(((angle + width / 2) % 360) / width);
}

/**
 * Where the ring's centre goes for a finger that came down at (x, y): there,
 * unless the ring would cross an edge of `area` (the reading area, between
 * the bars); then moved along that axis just far enough to be inside it with
 * RING_MARGIN_PX to spare. `shifted` says whether it moved.
 */
export function placeRing(x: number, y: number, area: RingBox, { outer = RING_OUTER_PX, margin = RING_MARGIN_PX } = {}): { x: number; y: number; shifted: boolean } {
  const reach = outer + margin;
  const fit = (at: number, low: number, high: number) => (high - low < 2 * reach ? (low + high) / 2 : Math.min(Math.max(at, low + reach), high - reach));
  const cx = fit(x, area.left, area.right);
  const cy = fit(y, area.top, area.bottom);
  return { x: cx, y: cy, shifted: Math.abs(cx - x) > 0.5 || Math.abs(cy - y) > 0.5 };
}

/** An annular sector as an SVG path around (0, 0), from `inner` to `outer`, with `gap` px left on each side between sectors (none by default: the sectors' edges are drawn as lines, and a gap would show the text through it). */
export function sectorPath(i: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX, gap = 0 } = {}): string {
  const point = (radius: number, degrees: number) => {
    const r = (degrees * Math.PI) / 180;
    return `${(radius * Math.sin(r)).toFixed(2)} ${(-radius * Math.cos(r)).toFixed(2)}`;
  };
  const centre = sectorAngle(i, count);
  const half = 180 / count;
  if (count === 1) {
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

/** Where a sector's label is centred, from the ring's centre: halfway across the band, a little outward with few sectors. */
export function labelPoint(i: number, count: number, { inner = RING_INNER_PX, outer = RING_OUTER_PX } = {}): { x: number; y: number } {
  const radius = inner + (outer - inner) * (count <= 3 ? 0.56 : 0.52);
  const r = (sectorAngle(i, count) * Math.PI) / 180;
  return { x: radius * Math.sin(r), y: -radius * Math.cos(r) };
}
