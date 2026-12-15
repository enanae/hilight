/**
 * A simple model of how one thumb reaches a phone screen in a one-handed grip, for tools/reach-report.mjs.
 *
 * The phone rests on the little finger and the thumb's base sits beside the screen's edge on the holding side, a little
 * above the bottom. The thumb tip sweeps an arc around that base:
 *
 * - "curl":    closer than CURL_MM to the base. The thumb has to bend hard into the palm and the wrist bends with it,
 *              the slowest and least precise taps on a phone (Trudeau et al. 2012: the bottom corner on the holding
 *              side scored worst of 12 keys, with the most thumb flexion and a bent wrist).
 * - "easy":    between CURL_MM and STRETCH_MM: the thumb's comfortable sweep (Bergstrom-Lehtovirta & Oulasvirta 2014).
 * - "stretch": past STRETCH_MM. The thumb is straight and the hand has to shift on the phone to reach (Hoober 2013;
 *              Karlson et al. 2008: the far top corner was the hardest).
 *
 * The numbers are for a 6.1-inch phone (about 64 × 139 mm of screen, 390 × 844 points) and an average adult hand; they
 * are a model to compare places on one screen, not a measurement of any one reader.
 */

/** Millimetres per CSS pixel on an iPhone (about 6 points to the millimetre). */
export const MM_PER_PX = 1 / 6.0;

/** Where the thumb's base sits: this far outside the screen's side edge, and this far above its bottom edge. */
export const BASE_OUTSIDE_MM = 8;
export const BASE_ABOVE_BOTTOM_MM = 28;

export const CURL_MM = 34;
export const STRETCH_MM = 68;

/**
 * The zone and distance of a box's centre from the thumb's base, for a right or left hand.
 * box: { x, y, w, h } in CSS px; viewport: { width, height } in CSS px.
 */
export function reachOf(box, viewport, hand) {
  const widthMm = viewport.width * MM_PER_PX;
  const heightMm = viewport.height * MM_PER_PX;
  const baseX = hand === 'right' ? widthMm + BASE_OUTSIDE_MM : -BASE_OUTSIDE_MM;
  const baseY = heightMm - BASE_ABOVE_BOTTOM_MM;
  const cx = (box.x + box.w / 2) * MM_PER_PX;
  const cy = (box.y + box.h / 2) * MM_PER_PX;
  const distanceMm = Math.round(Math.hypot(cx - baseX, cy - baseY));
  const zone = distanceMm < CURL_MM ? 'curl' : distanceMm > STRETCH_MM ? 'stretch' : 'easy';
  return { zone, distanceMm };
}
