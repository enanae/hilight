/**
 * What a walk asked of the reader's thumb, fingers and eyes, worked out from the record with the three simulations:
 * docs/thumb-simulation.md, docs/keyboard-simulation.md and docs/eye-simulation.md. Each task of a walk is one result.
 *
 * The presses are the ones the reader really made, wrong ones too. How long an agent waits between two presses says
 * nothing about a person, so the pauses are the simulations' own.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NUMBERS as EYE_NUMBERS, valuesOf as eyeValues } from '../../tools/eye/numbers.mjs';
import { lookFor, READERS } from '../../tools/eye/session.mjs';
import { NUMBERS as KEY_NUMBERS } from '../../tools/keyboard/numbers.mjs';
import { outOfReach, simulate as simulateKeys } from '../../tools/keyboard/simulate.mjs';
import { movedNumbers } from '../../tools/strain/doubt.mjs';
import { fitWhenOff } from '../../tools/thumb/fit.mjs';
import { NUMBERS as THUMB_NUMBERS } from '../../tools/thumb/numbers.mjs';
import { simulate as simulateThumb } from '../../tools/thumb/simulate.mjs';
import { scenesIn } from './scenes.mjs';
import { HOLD_BEFORE_SLIDE_MS, HOLD_MS, SCROLL_PX } from './session.mjs';
import { setupNamed } from './setups.mjs';

/** The simulations go through jobs with these names. A walk's task is done once, as one job. */
const JOB = 'markAndGoOn';
const ONCE = { words: 1, often: { [JOB]: 1 } };
/** A laptop reader has one hand on the mouse, since these readers use both the mouse and the keys. */
const AT_THE_LAPTOP = { way: 'rightOnMouse' };
const FINGERTIP_PX = 60;
const TRIES = 100;

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/** The touches of the thumb for one line of the record: none for typing and the like, several for a long scroll. */
export function touchesOf(line) {
  const { action, x, y, pressed } = line;
  const size = { w: pressed?.w || FINGERTIP_PX, h: pressed?.h || FINGERTIP_PX };
  const slide = (holdMs) => ({ x: line.x1, y: line.y1, w: FINGERTIP_PX, h: FINGERTIP_PX, to: { x: line.x2, y: line.y2 }, holdMs });
  switch (action) {
    case 'tap':
    case 'click':
    case 'choosefile':
      return [{ x, y, ...size }];
    case 'hold':
      return [{ x, y, ...size, holdMs: line.ms ?? HOLD_MS }];
    case 'slide':
    case 'drag':
      return [slide(0)];
    case 'holdslide':
      return [slide(HOLD_BEFORE_SLIDE_MS)];
    case 'scroll':
      return Array.from({ length: Math.ceil(Math.abs(line.dy ?? SCROLL_PX) / SCROLL_PX) }, () => 'scroll');
    default:
      return [];
  }
}

function thumbDesign(lines, page) {
  const all = lines.flatMap((line) => touchesOf(line).map((touch) => ({ touch, name: line.pressed?.name })));
  const moves = all.map(({ touch }, i) => (touch === 'scroll' ? 'scroll' : `touch ${i}`));
  const touches = all.map(({ touch }, i) => ({ ...touch, move: moves[i] })).filter(({ move }) => move !== 'scroll');
  return { design: { page, mirror: false, touches, steps: { [JOB]: moves } }, nameOf: (move) => (move === 'scroll' ? 'scroll' : all[moves.indexOf(move)].name) };
}

/** Every number moved at random, `TRIES` times, always in the same way: to see whether a comparison holds. */
const moved = {
  thumb: () => movedNumbers(THUMB_NUMBERS, TRIES, (numbers, random) => fitWhenOff(() => 2 * random() - 1, numbers)),
  keys: () => movedNumbers(KEY_NUMBERS, TRIES),
  eyes: () => movedNumbers(EYE_NUMBERS, TRIES),
};
const movedOnce = {};
const inManyTries = (kind, resultWith) => (movedOnce[kind] ??= moved[kind]()).map(resultWith);

function thumbStrain(lines, { setup, screen }) {
  const { phone, standalone } = setupNamed(setup);
  const { design, nameOf } = thumbDesign(lines, screen);
  if (!phone || design.steps[JOB].length === 0) return null;
  const reader = { phone, opened: standalone ? 'home' : 'browser' };
  const run = (changed) => simulateThumb(design, reader, { session: ONCE, changed });
  const { effortPerWord: total, moves } = run({});
  return {
    total,
    presses: design.steps[JOB].length,
    outOfReach: moves.filter((m) => m.regrip).map((m) => nameOf(m.move)),
    each: moves.map((m) => ({ name: nameOf(m.move), cost: m.each })),
    tries: inManyTries('thumb', (changed) => run(changed).effortPerWord),
  };
}

/** A key as the reader named it (Enter, n, 2, Shift+Tab) in the words of the keyboard simulation. */
export function keyPressOf(name) {
  const parts = name === '+' ? ['+'] : name.split('+');
  const key = parts.at(-1);
  const place = /^\d$/.test(key) ? `Digit${key}` : /^[a-z]$/i.test(key) ? key.toUpperCase() : key === ' ' ? 'Space' : key;
  return { keys: [place], shift: parts.includes('Shift') };
}

function keyStrain(lines) {
  const presses = lines.filter((line) => line.action === 'key').map((line, i) => ({ move: `key ${i}`, name: String(line.name), ...keyPressOf(String(line.name)) }));
  const missing = new Set(outOfReach({ presses }, AT_THE_LAPTOP));
  const known = presses.filter(({ move }) => !missing.has(move));
  if (known.length === 0) return null;
  const design = { presses: known, steps: { [JOB]: known.map(({ move }) => move) } };
  const run = (changed) => simulateKeys(design, AT_THE_LAPTOP, { session: ONCE, changed });
  const { effortPerWord: total, moves } = run({});
  return {
    total,
    presses: presses.length,
    notMeasured: presses.filter(({ move }) => missing.has(move)).map(({ name }) => name),
    each: moves.map((m) => ({ name: known.find(({ move }) => move === m.move).name, cost: m.each })),
    tries: inManyTries('keys', (changed) => run(changed).effortPerWord),
  };
}

/**
 * The looks for the buttons that were pressed. The eyes start where the last press was. A button that this reader has not
 * pressed before has to be looked for on the whole screen; after that its place is known.
 */
function eyeStrain(lines, scenes, screen, known) {
  let from = { x: screen.width / 2, y: screen.height / 2 };
  const looks = [];
  for (const line of lines) {
    const scene = scenes.get(line.press);
    if (scene) {
      const name = line.pressed.name;
      const [start, reader] = [from, known.has(name) ? READERS.usual : READERS.new];
      const look = lookFor(scene, scene.looks.target);
      looks.push({ name, isNew: reader.isNew, costWith: (v) => look(start, v, reader).ms });
      known.add(name);
    }
    if (Number.isFinite(line.x)) from = { x: line.x, y: line.y };
  }
  if (looks.length === 0) return null;
  const totalWith = (v) => sum(looks.map((look) => look.costWith(v)));
  const usual = eyeValues();
  return {
    total: totalWith(usual) / 1000,
    presses: looks.length,
    each: looks.map((look) => ({ name: look.name, isNew: look.isNew, cost: look.costWith(usual) / 1000 })),
    tries: inManyTries('eyes', (changed) => totalWith(eyeValues(changed)) / 1000),
  };
}

const linesIn = (record) => readFileSync(join(record, 'actions.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));

/** Every task of a record, in order: `{ version, task, note, presses, thumb, keys, eyes }`. What a device has not is null. */
export function strainOfRecord(record) {
  const lines = linesIn(record);
  const scenes = scenesIn(record);
  const opened = lines.filter((line) => line.action === 'version opened');
  return opened.flatMap(({ version, setup, screen }) => {
    const own = lines.filter((line) => line.version === version && 'press' in line);
    const known = new Set();
    return [...new Set(own.map((line) => line.task))].map((task) => {
      const presses = own.filter((line) => line.task === task);
      return {
        version,
        task,
        note: lines.find((line) => line.action === 'task' && line.version === version && line.task === task)?.note ?? '',
        presses: presses.length,
        thumb: thumbStrain(presses, { setup, screen }),
        keys: keyStrain(presses),
        eyes: eyeStrain(presses, scenes, screen, known),
      };
    });
  });
}

/** Easier or harder only when it is so in at least this share of the tries, as in the simulations' own guides. */
const SURE = 0.95;

/** The second result beside the first: its size with the first as 100, and what can be said of it. */
export function beside(first, second) {
  const lower = second.tries.filter((t, i) => t < first.tries[i]).length / first.tries.length;
  const higher = second.tries.filter((t, i) => t > first.tries[i]).length / first.tries.length;
  const verdict = lower >= SURE ? 'easier' : higher >= SURE ? 'harder' : 'not sure';
  return { size: Math.round((100 * second.total) / first.total), verdict };
}
