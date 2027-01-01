/** One reader, one keyboard, one design: works through the session of the thumb simulation and keeps count of the strain. */
import { tiredAfter } from '../thumb/muscles.mjs';
import { FIFTY_WORDS, JOBS, jobsInOrder, waysOf } from '../thumb/session.mjs';
import { easyPress, effortOf, Hand, MUSCLES, waysToStroke } from './hands.mjs';
import { KEYBOARDS } from './keyboards.mjs';
import { valuesOf } from './numbers.mjs';
import { HANDS, USUAL_READER, WAYS } from './readers.mjs';
import { strokesFor } from './strokes.mjs';

/**
 * Says what is wrong with a design's description, or gives an empty list. A design is
 *
 *   {
 *     id, name,
 *     presses: [
 *       { move: 'next', keys: ['ArrowRight'] },            several keys: any of them does
 *       { move: 'lists', keys: ['+', '='] },               a letter in capitals or a sign: wherever the layout has it
 *       { move: 'known', keys: ['Digit3'], shift: true },  a place, as event.code names it, with Shift held
 *     ],
 *     claimed: ['Digit1', 'Shift+Digit2', ...],   presses that mean something else, also when their key types a sign that is wanted
 *     steps: { markAndGoOn: ['known', 'next'], ... },      the jobs, as in tools/thumb/session.mjs
 *   }
 */
export function faultsInDesign(design) {
  if (!Array.isArray(design.presses)) return ['presses is missing'];
  if (!design.steps?.markAndGoOn) return ['steps needs at least markAndGoOn'];
  const names = design.presses.map((p) => p.move);
  const twice = names.filter((name, i) => names.indexOf(name) !== i).map((name) => `two presses are called "${name}"`);
  const keyless = design.presses.filter((p) => !p.keys?.length).map((p) => `press "${p.move}" needs keys`);
  const steps = Object.keys(design.steps).flatMap((job) => [
    ...(job in JOBS ? [] : [`unknown job "${job}"`]),
    ...[...new Set(waysOf(design, job).flat())].filter((move) => !names.includes(move)).map((move) => `"${job}" uses "${move}", which is not among the presses`),
  ]);
  return [...twice, ...keyless, ...steps];
}

const secondsOf = (work) => work.reduce((sum, w) => sum + w.seconds, 0);
const lowest = (ways, value) => ways.reduce((best, way) => (best && value(best) <= value(way) ? best : way), null);

/** The reader's hands at their keyboard, and how each press of the design is made there. */
function setUp(design, reader, numbers) {
  const keyboard = KEYBOARDS[reader.keyboard];
  const way = WAYS[reader.way];
  const hands = Object.entries(way.hands).map(([side, startsAt]) => new Hand(side, startsAt, { keyboard, handMm: HANDS[reader.hand], fingers: way.fingers, numbers }));
  const strokes = new Map(design.presses.map((p) => [p.move, strokesFor(p, { keyboard, layout: reader.layout, claimed: design.claimed }).strokes]));
  return { hands, strokes };
}

/** How much the hardest worked finger or arm of a way has done so far. */
const doneSoFar = ({ parts }) => Math.max(...parts.flatMap(({ hand, work }) => work.flatMap((w) => MUSCLES.filter((m) => w[m]).map((m) => hand.done[m]))));

/** How a press is made from where the hands are now: with the least worked finger of those that are about as easy. Null when these hands cannot. */
function wayToPress(hands, strokes, numbers) {
  const ways = strokes.flatMap((stroke) => waysToStroke(hands, stroke).map((parts) => ({ stroke, parts, effort: effortOf(parts.flatMap((p) => p.work)) })));
  const least = lowest(ways, (w) => w.effort);
  const handsMoved = ({ parts }) => parts.filter((p) => p.moved).length;
  return lowest(ways.filter((w) => w.effort <= least.effort * numbers.nearlyAsEasy && handsMoved(w) <= handsMoved(least)), doneSoFar);
}

/** The moves of a design that this reader cannot make at all. */
export function outOfReach(design, reader = {}) {
  const numbers = valuesOf();
  const { hands, strokes } = setUp(design, { ...USUAL_READER, ...reader }, numbers);
  return design.presses.map((p) => p.move).filter((move) => !wayToPress(hands, strokes.get(move), numbers));
}

/** Goes through the jobs. Gives stretches of time, each with the work of every hand side by side, and what each press cost. */
function goThrough(design, jobs, { hands, strokes }, numbers) {
  const stretches = [];
  const costs = [];
  const add = (workOfHand) => {
    const seconds = Math.max(...hands.map((h) => secondsOf(workOfHand(h))));
    stretches.push(hands.map((h) => [...workOfHand(h), { seconds: seconds - secondsOf(workOfHand(h)) }]));
  };
  const rest = (seconds) => stretches.push(hands.map(() => [{ seconds }]));
  const timesDone = {};
  for (const job of jobs) {
    rest(numbers.lookSeconds);
    const ways = waysOf(design, job);
    timesDone[job] = (timesDone[job] ?? -1) + 1;
    ways[timesDone[job] % ways.length].forEach((move, i) => {
      if (i > 0) rest(numbers.chooseSeconds);
      const { stroke, parts, effort } = wayToPress(hands, strokes.get(move), numbers);
      add((hand) => parts.find((p) => p.hand === hand)?.work ?? []);
      for (const part of parts) part.hand.make(part);
      costs.push({ move, effort, keys: stroke.held ? 2 : 1, handMoves: parts.filter((p) => p.moved).length });
    });
    const back = new Map(hands.map((h) => [h, h.goBack()]));
    costs.push({ move: null, effort: effortOf([...back.values()].flat()), keys: 0, handMoves: [...back.values()].filter((w) => w.length).length });
    add((hand) => back.get(hand));
  }
  return { stretches, costs };
}

/** How the strain builds up in every finger and arm. Gives the highest at the end of each stretch, over time. */
function buildUp(stretches, numbers) {
  const tired = stretches[0].map(() => Object.fromEntries(MUSCLES.map((m) => [m, 0])));
  const line = [{ at: 0, tired: 0 }];
  let most = { tired: 0, hand: 0, muscle: null };
  let at = 0;
  for (const perHand of stretches) {
    perHand.forEach((work, hand) => {
      for (const w of work) {
        for (const muscle of MUSCLES) {
          tired[hand][muscle] = tiredAfter(tired[hand][muscle], w[muscle] ?? 0, w.seconds, numbers);
          if (tired[hand][muscle] > most.tired) most = { tired: tired[hand][muscle], hand, muscle };
        }
      }
    });
    at += secondsOf(perHand[0]);
    line.push({ at, tired: Math.max(...tired.flatMap((t) => Object.values(t))) });
  }
  return { line, most };
}

/** Per kind of press: how often, and what one costs in easy presses. The dearest first. */
function movesOf(costs, numbers) {
  const moves = new Map();
  for (const { move, effort } of costs.filter((c) => c.move)) {
    const m = moves.get(move) ?? { move, times: 0, effort: 0 };
    moves.set(move, { ...m, times: m.times + 1, effort: m.effort + effort / easyPress(numbers) });
  }
  return [...moves.values()].map((m) => ({ ...m, each: m.effort / m.times })).sort((a, b) => b.effort - a.effort);
}

/**
 * The strain of a design for one reader.
 *
 * builtUp: the most tired any finger or arm gets, 0 to 1. Only for comparing: see docs/keyboard-simulation.md.
 * cannotDo: the jobs left out because this reader cannot make their presses. The strain is then too kind.
 */
export function simulate(design, reader = {}, { session = FIFTY_WORDS, changed = {} } = {}) {
  const numbers = valuesOf(changed);
  const who = { ...USUAL_READER, ...reader };
  const missing = new Set(outOfReach(design, who));
  const drawn = Object.keys(session.often).filter((job) => waysOf(design, job).length > 0);
  const cannotDo = drawn.filter((job) => waysOf(design, job).flat().some((move) => missing.has(move)));
  const jobs = jobsInOrder(session).filter((job) => drawn.includes(job) && !cannotDo.includes(job));
  const { stretches, costs } = goThrough(design, jobs, setUp(design, who, numbers), numbers);
  const { line, most } = buildUp(stretches, numbers);
  const perWord = (count) => costs.reduce((sum, c) => sum + c[count], 0) / session.words;
  return {
    reader: who,
    builtUp: most.tired,
    hardest: { hand: Object.keys(WAYS[who.way].hands)[most.hand], muscle: most.muscle },
    line,
    effortPerWord: perWord('effort') / easyPress(numbers),
    keysPerWord: perWord('keys'),
    handMovesPerWord: perWord('handMoves'),
    cannotDo,
    moves: movesOf(costs, numbers),
  };
}
