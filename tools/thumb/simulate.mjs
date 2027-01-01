/**
 * One reader, one phone, one design: works through the session and keeps count of the strain.
 */
import { effortOf, easyPress, MUSCLES, Thumb } from './movements.mjs';
import { tiredAfter } from './muscles.mjs';
import { valuesOf } from './numbers.mjs';
import { HANDS, pageOnPhone, PHONES } from './phones.mjs';
import { thumbBase, thumbLength } from './posture.mjs';
import { FIFTY_WORDS, jobsInOrder, touchesOf, waysOf } from './session.mjs';

/** hand: small, usual, large. side: right, left. grip: one (hand holds and presses) or two (both hold, either thumb presses). */
export const USUAL_READER = { hand: 'usual', side: 'right', grip: 'one', phone: 'usual', opened: 'home' };

const GRIP_CHOICES = 5;

const turnedRound = (point, width) => ({ ...point, x: width - point.x });

/** The design's touches in mm on this reader's phone. */
export function touchesOnPhone(design, reader) {
  const page = pageOnPhone(design.page, PHONES[reader.phone], reader.opened);
  const leftHand = reader.side === 'left' && reader.grip === 'one';
  const turns = (move) => leftHand && (Array.isArray(design.mirror) ? design.mirror.includes(move) : design.mirror);
  const onPhone = (t) => {
    const place = (point) => page.toMm(turns(t.move) ? turnedRound(point, design.page.width) : point);
    const path = [...(t.via ?? []), ...(t.to ? [t.to] : [])].map(place);
    return { move: t.move, at: place(t), path, size: page.sizeToMm(t), holdSeconds: (t.holdMs ?? 0) / 1000 };
  };
  return new Map(touchesOf(design).map((t) => [t.move, onPhone(t)]));
}

function thumbsOf(reader, gripMm, numbers) {
  const phone = PHONES[reader.phone];
  const { sideRim } = pageOnPhone({ width: 1, height: 1 }, phone);
  const sides = reader.grip === 'two' ? ['right', 'left'] : [reader.side];
  return sides.map((side) => new Thumb(thumbBase({ side, gripMm, phoneWidthMm: phone.bodyMm.width, sideRimMm: sideRim }, numbers), thumbLength(HANDS[reader.hand], numbers), numbers));
}

/** Of two thumbs, the one for which this touch is easier. */
const easierThumb = (thumbs, touch) => thumbs.reduce((best, t) => (effortOf(t.workOf(touch).work) < effortOf(best.workOf(touch).work) ? t : best));

/** Goes through the jobs. Gives every stretch of work in order, with the thumb that did it, and what each touch cost. */
function goThrough(design, jobs, touches, thumbs, numbers) {
  const stretches = [];
  const costs = [];
  const wait = (seconds) => {
    // Both thumbs wait at the same time, so their work stands side by side.
    stretches.push(thumbs.map((t) => t.wait(seconds)));
  };
  const timesDone = {};
  for (const job of jobs) {
    wait(numbers.lookSeconds);
    const ways = waysOf(design, job);
    timesDone[job] = (timesDone[job] ?? -1) + 1;
    ways[timesDone[job] % ways.length].forEach((move, i) => {
      if (i > 0) wait(numbers.chooseSeconds);
      const touch = touches.get(move);
      const thumb = easierThumb(thumbs, touch);
      const { work, posture, regrip } = thumb.touch(touch);
      const seconds = work.reduce((sum, w) => sum + w.seconds, 0);
      stretches.push(thumbs.map((t) => (t === thumb ? work : [{ seconds, swinging: 0, bending: 0, holding: 0 }])));
      costs.push({ job, move, effort: effortOf(work), posture, regrip });
    });
  }
  return { stretches, costs };
}

/** How the strain builds up in every muscle of every thumb. Gives the highest at the end of each stretch, over time. */
function buildUp(stretches, numbers) {
  const tired = stretches[0].map(() => Object.fromEntries(MUSCLES.map((m) => [m, 0])));
  const line = [{ at: 0, tired: 0 }];
  let at = 0;
  let most = { tired: 0, muscle: null };
  for (const perThumb of stretches) {
    perThumb.forEach((work, thumb) => {
      for (const w of work) {
        for (const m of MUSCLES) {
          tired[thumb][m] = tiredAfter(tired[thumb][m], w[m], w.seconds, numbers);
          if (tired[thumb][m] > most.tired) most = { tired: tired[thumb][m], muscle: m };
        }
      }
    });
    at += Math.max(...perThumb.map((work) => work.reduce((sum, w) => sum + w.seconds, 0)));
    line.push({ at, tired: Math.max(...tired.flatMap((t) => Object.values(t))) });
  }
  return { line, most, seconds: at };
}

function atGrip(design, reader, jobs, gripMm, numbers) {
  const touches = touchesOnPhone(design, reader);
  const thumbs = thumbsOf(reader, gripMm, numbers);
  const { stretches, costs } = goThrough(design, jobs, touches, thumbs, numbers);
  const effort = effortOf(stretches.flat(2));
  return { gripMm, stretches, costs, effort };
}

/** People hold a phone where the thing they do is easiest, so of the usual heights the easiest one is taken. */
function easiestGrip(run, numbers) {
  const heights = Array.from({ length: GRIP_CHOICES }, (_, i) => numbers.gripLowMm + ((numbers.gripHighMm - numbers.gripLowMm) * i) / (GRIP_CHOICES - 1));
  return heights.map(run).reduce((best, r) => (r.effort < best.effort ? r : best));
}

/**
 * The strain of a design for one reader.
 *
 * effortPerWord: in easy presses. 3 means as much work per word as three presses on a large button in an easy place.
 * builtUp: the most tired any muscle gets, 0 to 1. Only for comparing: see docs/thumb-simulation.md.
 */
export function simulate(design, reader = {}, { session = FIFTY_WORDS, changed = {} } = {}) {
  const numbers = valuesOf(changed);
  const who = { ...USUAL_READER, ...reader };
  const jobs = jobsInOrder(session).filter((job) => waysOf(design, job).length > 0);
  const best = easiestGrip((gripMm) => atGrip(design, who, jobs, gripMm, numbers), numbers);
  const { line, most, seconds } = buildUp(best.stretches, numbers);
  return {
    reader: who,
    gripMm: best.gripMm,
    effortPerWord: best.effort / easyPress(numbers) / session.words,
    builtUp: most.tired,
    hardestMuscle: most.muscle,
    line,
    seconds,
    touchesPerWord: best.costs.length / session.words,
    awkward: best.costs.filter((c) => !c.posture.easy).length,
    regrips: best.costs.filter((c) => c.regrip).length,
    moves: movesOf(best.costs, numbers),
  };
}

/**
 * What one press costs at every place on the phone, in easy presses, for a thumb that comes from where it rests: the map
 * in the reports. Gives squares of `cellMm`, with x from the left and `up` from the bottom of the phone.
 */
export function effortMap(reader, gripMm, cellMm) {
  const who = { ...USUAL_READER, ...reader };
  const numbers = valuesOf();
  const phone = PHONES[who.phone].bodyMm;
  const thumbs = thumbsOf(who, gripMm, numbers);
  const cells = [];
  for (let x = cellMm / 2; x < phone.width; x += cellMm) {
    for (let up = cellMm / 2; up < phone.height; up += cellMm) {
      const touch = { at: { x, up }, path: [], size: { w: 9, h: 9 }, holdSeconds: 0 };
      cells.push({ x, up, effort: effortOf(easierThumb(thumbs, touch).workOf(touch).work) / easyPress(numbers) });
    }
  }
  return cells;
}

/** Per kind of touch: how often, and what one costs in easy presses. The dearest first. */
function movesOf(costs, numbers) {
  const moves = new Map();
  for (const c of costs) {
    const m = moves.get(c.move) ?? { move: c.move, times: 0, effort: 0, posture: c.posture, regrip: c.regrip };
    m.times += 1;
    m.effort += c.effort / easyPress(numbers);
    moves.set(c.move, m);
  }
  return [...moves.values()].map((m) => ({ ...m, each: m.effort / m.times })).sort((a, b) => b.effort - a.effort);
}
