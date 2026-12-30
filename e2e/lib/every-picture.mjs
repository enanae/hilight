/**
 * Watches every picture the browser draws, from a press until everything rests, and lists what a reader would see as a
 * glitch (Ane, 29 Dec 2026: "make sure everything works smoothly doesn't jump and doesn't glitch"):
 *
 * - turned:  something moved one way and then back
 * - jumped:  something that stood still was higher or lower in the next picture, and stood still there. To the side is
 *            left out: the button after a word stands where the word ends.
 * - flashed: something was there for less than a fifth of a second, or gone for as long. What a sheet slides over is
 *            covered, not gone: the footline is there for a moment between the menu that closes and the sheet that comes.
 */
import { pause } from './drawn-frames.mjs';

/** What is watched: whatever can be pressed or read, outside the text of the book. */
const WATCHED = 'button, a[href], h1, h2, h3, p, label, li, input, [role=dialog], [role=tab], .word-panel-low-word, .word-panel-low-gloss, .practice-word, .sort-word';
/** Less than this, in px, is not seen as a move back. */
const TURN_PX = 4;
/** Less than this, in px, is not seen as a jump. */
const JUMP_PX = 10;
const FLASH_MS = 200;
/** It stood still when it was in one place for this many pictures: a page that has just begun to move is no jump. */
const STILL_FOR = 3;
/** After a gap this long, in ms, a busy computer may have left out most of a movement, and what glided seems to jump. */
const GAP_MS = 60;

const WATCH = `(() => {
  // The word panel says another word after Next, and is the same panel.
  const nameOf = (el) => (el.getAttribute('aria-label') || (el.matches('[role=dialog]') ? '' : el.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
  const kindOf = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '.' + ([...el.classList].find((name) => name !== 'held') ?? '')) + ' in ' + (el.parentElement.closest('[id]')?.id ?? 'the page');
  // The low word panel has its new height at once; its paper is what is seen to move (use-top-edge.ts).
  const topOf = (el) => { const moved = el.matches('.hl-popup') ? getComputedStyle(el, '::before').transform : 'none'; return el.getBoundingClientRect().top + (moved === 'none' ? 0 : new DOMMatrix(moved).m42); };
  const COVERED = 'covered';
  const SHOWN = { opacityProperty: true, visibilityProperty: true };
  // A wait's words and grey lines are there unseen at first (WaitWords.tsx): what holds only them is not seen either.
  const holdsSomething = (el) => el.matches('button, a, input, [role=dialog]') || [...el.querySelectorAll('*'), el].some((part) => part.checkVisibility(SHOWN) && [...part.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== ''));
  const isUncovered = ({ left, top, width, height }, el) => { const over = document.elementFromPoint(left + width / 2, Math.min(top + height / 2, innerHeight - 1)); return over !== null && el.contains(over); };
  // The next card can say the same sentence as the last: another part in another place, and no jump.
  const numbers = new WeakMap();
  let parts = 0;
  const numberOf = (el) => numbers.get(el) ?? (numbers.set(el, ++parts), parts);
  const pictures = (window.__pictures = []);
  const look = () => {
    if (window.__pictures !== pictures) return;
    const times = new Map();
    const picture = {};
    for (const el of document.querySelectorAll(${JSON.stringify(WATCHED)})) {
      if (el.closest('[inert], .hidden') || !el.checkVisibility(SHOWN) || !holdsSomething(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || box.bottom <= 0 || box.top >= innerHeight) continue;
      const name = kindOf(el) + ' "' + nameOf(el) + '"';
      const nth = times.get(name) ?? 0;
      times.set(name, nth + 1);
      picture[nth === 0 ? name : name + ' ' + (nth + 1)] = isUncovered(box, el) ? [Math.round(box.left), Math.round(topOf(el)), numberOf(el)] : COVERED;
    }
    pictures.push([document.timeline.currentTime, picture]);
    // First of all that waits once the picture is drawn: later, the page may have changed again and nothing is drawn yet.
    requestAnimationFrame(() => scheduler.postTask(look, { priority: 'user-blocking' }));
  };
  look();
})()`;

/** Does `action` and gives the glitches seen from its beginning until `rest` ms after it. */
export async function glitchesDuring(page, action, rest = 1000) {
  await page.evaluate(WATCH);
  await action();
  await pause(rest);
  const pictures = await page.evaluate(() => { const seen = window.__pictures; window.__pictures = null; return seen; });
  return glitchesIn(pictures);
}

/** The glitches in pictures of [time in ms, { name: [left, top, which part of the page], or 'covered' }], each as a sentence. */
export function glitchesIn(looks) {
  // A busy computer can be looked at twice in one picture: the second look is no picture in which a thing stood still.
  const pictures = looks.filter(([at], i) => at !== looks[i + 1]?.[0]);
  const names = new Set(pictures.flatMap(([, picture]) => Object.keys(picture)));
  const began = pictures[0][0];
  return [...names].flatMap((name) => {
    const seen = pictures.map(([at, picture]) => ({ at: Math.round(at - began), place: Array.isArray(picture[name]) ? picture[name] : null, isCovered: picture[name] === 'covered' }));
    return [...flashes(seen), ...turns(seen, 0), ...turns(seen, 1), ...jumps(seen, 1)].map((what) => `${name} ${what}`);
  });
}

/** Being there or not, from picture to picture: [{ there, from, to, places, isCoveredNext }]. */
function stays(seen) {
  const found = [];
  for (const { at, place, isCovered } of seen) {
    const last = found.at(-1);
    if (last) last.to = at;
    if (!last || last.there !== (place !== null)) {
      if (last) last.isCoveredNext = isCovered;
      found.push({ there: place !== null, from: at, to: at, places: [], isCoveredNext: false });
    }
    if (place) found.at(-1).places.push(place.join());
  }
  return found;
}

function flashes(seen) {
  return stays(seen)
    .slice(1, -1)
    .filter(({ from, to, places, isCoveredNext }) => !isCoveredNext && to - from < FLASH_MS && new Set(places).size <= 1)
    .map(({ there, from, to }) => `flashed: ${there ? 'there' : 'gone'} for ${to - from} ms after ${from} ms`);
}

/** The steps from one picture to the next in which it is there in both. */
function steps(seen, axis) {
  return seen.slice(1).flatMap(({ at, place }, i) => (place && seen[i].place && place[2] === seen[i].place[2] ? [{ at, after: at - seen[i].at, by: place[axis] - seen[i].place[axis] }] : []));
}

function turns(seen, axis) {
  let far = 0;
  let way = 0;
  for (const { at, by } of steps(seen, axis)) {
    if (by * far < 0) {
      if (Math.abs(far) >= TURN_PX) way = Math.sign(far);
      far = 0;
    }
    far += by;
    if (way !== 0 && Math.sign(far) === -way && Math.abs(far) >= TURN_PX) return [`turned back after ${at} ms`];
  }
  return [];
}

function jumps(seen, axis) {
  const all = steps(seen, axis);
  const isStill = (from, to) => from >= 0 && all.slice(from, to).every(({ by }) => Math.abs(by) < 1);
  return all.filter(({ by, after }, i) => Math.abs(by) >= JUMP_PX && after < GAP_MS && isStill(i - STILL_FOR, i) && isStill(i + 1, i + 2)).map(({ at, by }) => `jumped by ${by} px at ${at} ms`);
}
