import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { SceneFile, scenesIn } from '../e2e/simulated-reader/scenes.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { beside, keyPressOf, strainOfRecord, touchesOf } from '../e2e/simulated-reader/strain.mjs';

const PHONE = { width: 393, height: 659 };
const BUTTON = { kind: 'control', name: 'Next word', w: 150, h: 44 };
const tap = (press: number, y: number, more = {}) => ({ version: 1, task: 1, action: 'tap', press, x: 200, y, pressed: BUTTON, ...more });
const key = (press: number, name: string) => ({ version: 1, task: 1, action: 'key', press, name });

const word = (text: string, x: number, y: number) => ({ text, x, y, w: 60, h: 20, size: 17, bold: false, family: 'Sans', ink: [30, 30, 30], mark: '', surfaces: [0], book: false });
const sceneWithButtonAt = (y: number, others = 5) => ({
  page: PHONE,
  surfaces: [{ colour: [255, 255, 255], edge: false, x: 196, y: 330, w: 393, h: 659 }],
  words: [word('Next', 200, y), ...Array.from({ length: others }, (_, i) => word('other', 60, 40 + i * 60))],
  looks: { target: { x: 200, y, w: 150, h: 44 } },
});

const folders: string[] = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

function recordOf(lines: object[], { setup = 'iphone-15', screen = PHONE, scenes = [] as [number, object][] } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'record-'));
  folders.push(folder);
  const opened = { version: 1, task: 0, action: 'version opened', setup, screen };
  writeFileSync(join(folder, 'actions.jsonl'), [opened, ...lines].map((line) => JSON.stringify(line)).join('\n'));
  const file = new SceneFile(folder);
  for (const [press, scene] of scenes) file.add(press, scene);
  return folder;
}

describe('the touches in a record', () => {
  it('are none for typing, one for a press, and one for each stretch of a long scroll', () => {
    expect(touchesOf({ action: 'type', text: 'hola' })).toEqual([]);
    expect(touchesOf(tap(1, 500))).toEqual([{ x: 200, y: 500, w: 150, h: 44 }]);
    expect(touchesOf({ action: 'scroll', dy: -900 })).toHaveLength(3);
  });

  it('keep how long a finger was held and where it went', () => {
    expect(touchesOf({ action: 'hold', x: 1, y: 2, ms: 900 })[0].holdMs).toBe(900);
    expect(touchesOf({ action: 'holdslide', x1: 1, y1: 2, x2: 30, y2: 2 })[0]).toMatchObject({ to: { x: 30, y: 2 }, holdMs: 550 });
  });
});

describe('the keys in a record', () => {
  it.each([
    ['ArrowRight', { keys: ['ArrowRight'], shift: false }],
    ['n', { keys: ['N'], shift: false }],
    ['Shift+3', { keys: ['Digit3'], shift: true }],
    ['+', { keys: ['+'], shift: false }],
  ])('%s is told to the keyboard simulation as it wants it', (name, press) => {
    expect(keyPressOf(name)).toEqual(press);
  });
});

describe('what a walk asks of the reader', () => {
  // The first to ask for the thumb simulation, which takes 4 s to get ready, and longer on a busy machine (28 Dec 2026).
  it('is given for each task, with the thumb on a phone', { timeout: 30_000 }, () => {
    const [first, second] = strainOfRecord(recordOf([{ version: 1, task: 1, action: 'task', note: 'read' }, tap(1, 500), { ...tap(2, 500), task: 2 }]));
    expect(first).toMatchObject({ task: 1, note: 'read', presses: 1, keys: null });
    expect(first.thumb.total).toBeGreaterThan(0);
    expect(second.task).toBe(2);
  });

  it('is more for a button at the top of the phone than for one in the middle, which needs no other grip', () => {
    const strainAt = (y: number) => strainOfRecord(recordOf([tap(1, 450), tap(2, y)]))[0].thumb;
    expect(strainAt(10).total).toBeGreaterThan(strainAt(400).total);
    expect(strainAt(400).outOfReach).toEqual([]);
  });

  it('counts keys and no thumb on a laptop, and names a key it does not know', () => {
    const [task] = strainOfRecord(recordOf([key(1, 'ArrowRight'), key(2, 'PageDown')], { setup: 'laptop-chrome', screen: { width: 1440, height: 900 } }));
    expect(task.thumb).toBeNull();
    expect(task.keys.total).toBeGreaterThan(0);
    expect(task.keys.notMeasured).toEqual(['PageDown']);
  });

  it('is less for the eyes the second time, when the reader knows where the button is', () => {
    const [{ eyes }] = strainOfRecord(recordOf([tap(1, 500), tap(2, 200, { pressed: { ...BUTTON, name: 'Menu' } }), tap(3, 500)], { scenes: [[1, sceneWithButtonAt(500)], [3, sceneWithButtonAt(500)]] }));
    expect(eyes.each.map((look: { isNew: boolean }) => look.isNew)).toEqual([true, false]);
    expect(eyes.each[1].cost).toBeLessThan(eyes.each[0].cost);
  });
});

describe('two walks beside each other', () => {
  const result = (total: number, tries: number[]) => ({ total, tries });

  it('are called easier or harder only when nearly every try says so', () => {
    const first = result(10, Array(100).fill(10));
    expect(beside(first, result(5, Array(100).fill(5)))).toEqual({ size: 50, verdict: 'easier' });
    expect(beside(first, result(12, Array(100).fill(12)))).toEqual({ size: 120, verdict: 'harder' });
    expect(beside(first, result(9, [...Array(90).fill(9), ...Array(10).fill(11)])).verdict).toBe('not sure');
  });
});

describe('the screens in a record', () => {
  it('are read back by the number of their press, also when one could not be taken', () => {
    const folder = recordOf([], { scenes: [[1, { page: PHONE }], [4, { page: PHONE }]] });
    new SceneFile(folder).add(5, null);
    expect([...scenesIn(folder).keys()]).toEqual([1, 4]);
  });
});
