/**
 * Ranks the pages and cards of the app by the strain of the task a reader usually does there, and says how sure the
 * order is.
 *
 * The hand holds the phone as it does while the reader goes from word to word, because that is where it is when any
 * other page opens. So a button high up costs the way there, as it does for a reader.
 */
import { movedNumbers } from '../strain/doubt.mjs';
import { HOW_OFTEN } from './app-pages.mjs';
import { taskOf } from './app-tasks.mjs';
import { fitWhenOff } from './fit.mjs';
import { NUMBERS } from './numbers.mjs';
import { simulate } from './simulate.mjs';

/** The page whose easiest grip the reader keeps everywhere. */
const HELD_FOR = 'word-panel';
/** Two pages are told apart when one is harder in at least this share of the tries. */
const SURE = 0.95;

/** One result for each task, in the same order, for one reader and one set of numbers. */
function strainOfAll(tasks, reader, changed = {}) {
  const held = tasks.find((t) => t.design.id === HELD_FOR);
  const { gripMm } = simulate(held.design, reader, { session: held.session, changed });
  return tasks.map(({ design, session }) => simulate(design, reader, { session, changed: { ...changed, gripLowMm: gripMm, gripHighMm: gripMm } }));
}

/** The strain of every page in each of `tries` sets of moved numbers. */
function strainInManyTries(tasks, reader, tries) {
  const sets = movedNumbers(NUMBERS, tries, (moved, random) => fitWhenOff(() => 2 * random() - 1, moved));
  return sets.map((changed) => strainOfAll(tasks, reader, changed).map((r) => r.effortPerWord));
}

/** The places a page takes over the tries, without the five lowest and the five highest of a hundred. */
function placesTaken(strains, index) {
  const places = strains.map((strain) => strain.filter((s) => s < strain[index]).length + 1).sort((a, b) => a - b);
  return { from: places[Math.floor(places.length * 0.05)], to: places[Math.ceil(places.length * 0.95) - 1] };
}

/** Whether a page is surely easier or harder than the word panel, which every reader knows. 'same' when it cannot be told. */
function besideTheWordPanel(strains, index, wordPanel) {
  const harder = strains.filter((strain) => strain[index] > strain[wordPanel]).length / strains.length;
  const easier = strains.filter((strain) => strain[index] < strain[wordPanel]).length / strains.length;
  if (harder >= SURE) return 'harder';
  return easier >= SURE ? 'easier' : 'same';
}

/** Every page with its strain (in easy presses), its presses, its place and its group, the easiest first. */
export function rankPages(pages, places, reader = {}, tries = 100) {
  const tasks = pages.map((page) => taskOf(page, places));
  const strains = strainInManyTries(tasks, reader, tries);
  const wordPanel = pages.findIndex((page) => page.id === HELD_FOR);
  const rows = strainOfAll(tasks, reader).map((result, index) => ({
    page: pages[index],
    strain: result.effortPerWord,
    presses: result.touchesPerWord,
    strainInADay: result.effortPerWord * HOW_OFTEN[pages[index].often].times,
    moves: result.moves,
    places: placesTaken(strains, index),
    besideWordPanel: besideTheWordPanel(strains, index, wordPanel),
  }));
  return rows.sort((a, b) => a.strain - b.strain).map((row, i) => ({ ...row, place: i + 1 }));
}
