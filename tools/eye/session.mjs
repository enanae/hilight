/**
 * What the eyes do for one marked word, with a design.
 *
 * A design is:
 *   { id, name, scene, path, wordStays }
 *   scene      what stands on the screen while a word is open: see scene-from-page.mjs, which reads it off a page.
 *              `looks` in it names the places the eyes go to: `word`, `definition`, and every button in `path`.
 *   path       the buttons that are pressed to choose a level and go on, in order: ['level', 'next'].
 *   wordStays  true when the page moves for every word, so that the open word always stands at the height in the drawing.
 *              Otherwise the open word can stand anywhere above the panel, and the average of five heights is used.
 */
import { chanceOfMissing, clutterMs, degreesOf, mmOf, travelMs } from './gaze.mjs';
import { withSurroundings } from './likeness.mjs';
import { atEveryHeight, lineWith, linesOf, pitchOf } from './page.mjs';

/** A line that lies this many times further away than usual has something between it and the line before. */
const SPLIT = 1.5;
const NOTHING = { travel: 0, clutter: 0, place: 0, split: 0, mm: 0 };

const sum = (list) => list.reduce((a, b) => Object.fromEntries(Object.keys(NOTHING).map((k) => [k, a[k] + b[k]])), NOTHING);
const times = (cost, share) => Object.fromEntries(Object.entries(cost).map(([k, c]) => [k, c * share]));

export function faultsInDesign({ scene, path = [] }) {
  const missing = ['word', 'definition', ...path].filter((name) => !scene?.looks[name]);
  const faults = missing.map((name) => `its scene does not say where "${name}" is`);
  if (scene && !scene.words.some((w) => w.book)) faults.push('no words in its scene belong to the book');
  return faults;
}

const isOn = (word, place) => Math.abs(word.x - place.x) <= place.w / 2 + 1 && Math.abs(word.y - place.y) <= place.h / 2 + 1;

/** The place as something to look for: its own words, how they look, and where among them the eyes land. */
function targetAt(place, words) {
  const on = words.filter((w) => isOn(w, place));
  const look = [...on].sort((a, b) => b.size - a.size)[0];
  if (!look) return { x: place.x, y: place.y, own: new Set() };
  const partOfIt = (w) => on.includes(w) || (w.cluster === look.cluster && w.size === look.size && w.bold === look.bold && w.book === look.book && !w.book);
  return { x: look.x, y: look.y, look, own: new Set(words.filter(partOfIt)) };
}

/** One word at one height of the open word. */
function oneScene(scene, path, v, reader) {
  const words = withSurroundings(scene);
  const targets = Object.fromEntries(Object.entries(scene.looks).map(([name, place]) => [name, targetAt(place, words)]));
  const lines = linesOf(words);
  const pitch = pitchOf(lines) || Infinity;

  const go = (fromName, toName) => {
    const [from, to] = [targets[fromName], targets[toName]];
    const px = Math.hypot(to.x - from.x, to.y - from.y);
    if (px < 1) return NOTHING;
    const others = words.filter((w) => !from.own.has(w) && !to.own.has(w));
    const wrongLine = toName === 'word' ? chanceOfMissing(degreesOf(px, v), degreesOf(pitch / 2, v), v) : 0;
    return { travel: travelMs(px, v), clutter: clutterMs(from, to, others, v, reader.isNew), place: wrongLine * v.lostMs * v.markedPlaceShare, split: 0, mm: mmOf(px) };
  };
  const along = (names) => sum(names.slice(1).map((name, i) => go(names[i], name)));

  const open = lineWith(lines, scene.looks.word);
  const gaps = lines.slice(open + 1).map((line, i) => [lines[open + i], line]).filter(([a, b]) => b.y - a.y > SPLIT * pitch);

  /** Reading on from the open word, over whatever stands between the lines. */
  const readOn = () => sum(gaps.map(([before, after]) => {
      const [from, to] = [before.words.reduce((a, b) => (b.x > a.x ? b : a)), after.words.reduce((a, b) => (b.x < a.x ? b : a))];
      const across = to.x - from.x;
      const longer = Math.hypot(across, to.y - from.y) - Math.hypot(across, pitch);
      const between = words.filter((w) => !w.book && w.y > before.y && w.y < after.y);
      const passed = clutterMs({ x: to.x, y: before.y }, { ...to, look: to }, between, v, true);
      return { ...NOTHING, split: travelMs(Math.hypot(across, to.y - from.y), v) - travelMs(Math.hypot(across, pitch), v) + passed, mm: mmOf(longer) };
    }));

  /** The lines move under the reader's eyes, either all of them or those below an opening in the text. */
  const textMoves = scene.wordStays || gaps.length > 0;
  const looks = reader.isNew ? 1 : v.looksAtButtons;
  const moved = { ...NOTHING, place: textMoves ? v.movedTextShare * v.lostMs * v.markedPlaceShare : 0 };
  return sum([go('word', 'definition'), times(along(['definition', ...path, 'word']), looks), times(go('definition', 'word'), 1 - looks), readOn(), moved]);
}

export const READERS = { usual: { isNew: false }, new: { isNew: true } };

/** What one word costs the eyes, in milliseconds, by what it is spent on, and how far they go in millimetres. */
export function costOfWord({ scene, path, wordStays }, v, reader = READERS.usual) {
  const scenes = atEveryHeight({ ...scene, wordStays });
  const cost = times(sum(scenes.map((s) => oneScene(s, path, v, reader))), 1 / scenes.length);
  return { ...cost, ms: cost.travel + cost.clutter + cost.place + cost.split };
}

/**
 * One look for something on a real screen, for a walk through the app: `place` is what the reader looks for, with its
 * middle at x and y. Gives a function that says what the look costs from `from`, for any set of numbers.
 */
export function lookFor(scene, place) {
  const words = withSurroundings(scene);
  const target = targetAt(place, words);
  const others = words.filter((w) => !target.own.has(w));
  return (from, v, reader = READERS.usual) => {
    const px = Math.hypot(target.x - from.x, target.y - from.y);
    return { ms: travelMs(px, v) + clutterMs(from, target, others, v, reader.isNew), mm: mmOf(px) };
  };
}
