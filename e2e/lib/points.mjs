/**
 * The points a finger or the mouse passes on its way from one place to another, both ends included: one every `step` px,
 * or `count` even moves. For `dragFinger`, `dragMouse` and `moveFinger` (page.mjs).
 */
export function pointsAlong(from, to, { step = 8, count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step)) } = {}) {
  const between = (a, b, i) => a + ((b - a) * i) / count;
  return Array.from({ length: count + 1 }, (_, i) => ({ x: between(from.x, to.x, i), y: between(from.y, to.y, i) }));
}
