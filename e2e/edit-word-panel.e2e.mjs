/**
 * The reader edits the word panel by dragging what is on it (Ane, 28 Dec 2026: "the holding on the panel works well on
 * phone. let's use it"). Two promises are checked: what the reader is shown while dragging is what happens (29 Dec: "all this
 * breaks user trust"), and a finger that scrolls or presses moves nothing by accident.
 */
import assert from 'node:assert/strict';
import { openCasa } from './low-sheet.e2e.mjs';

export const knownDefects = {};
export const timeouts = { aThingStandsWhereItWasShown: 180_000 };

const LAPTOP = { width: 1280, height: 800, mobile: false };
const HOLD_MS = 620;
/** Until everything has come to rest after a change. */
const SETTLED_MS = 350;

const as = (look, ...ids) => ids.map((id) => ({ id, look }));

const PANEL = {
  letters: 1,
  line: [...as('line', 'word', 'definition', 'article', 'dictionaryForm'), { id: 'edit', look: 'icon', side: 'end' }, { id: 'listen', look: 'icon', side: 'end' }],
  shown: ['definitions'],
  rows: [as('name', 'sentence', 'more'), as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'ignore', 'close')]],
  more: { line: [], shown: ['times'], rows: [as('name', 'lists', 'fix')] },
};

const wait = (page, ms) => page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);

async function openPanel(ctx, settings = {}) {
  const page = await openCasa(ctx, { ...settings, setup: `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: PANEL } }))})` });
  await wait(page, SETTLED_MS);
  return page;
}

async function edit(page) {
  await page.clickButton('Edit panel', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.edit-panel-bar') !== null, { message: 'the bar with Undo and Done' });
  // The tilting that shows what can be moved is over.
  await wait(page, 1300);
}

/** Where each part of the panel is, with its middle. */
const parts = (page) =>
  page.evaluate(() => {
    const elementsOf = (frame) => (frame.classList.contains('own-line-part') ? [...frame.children] : [frame]);
    return Object.fromEntries(
      [...document.querySelectorAll('.hl-popup [data-panel-part]')].flatMap((frame) => {
        const boxes = elementsOf(frame).map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0);
        if (boxes.length === 0) return [];
        const [left, top] = [Math.min(...boxes.map((one) => one.left)), Math.min(...boxes.map((one) => one.top))];
        const [right, bottom] = [Math.max(...boxes.map((one) => one.right)), Math.max(...boxes.map((one) => one.bottom))];
        return [[frame.dataset.panelPart, { left, right, top, bottom, x: (left + right) / 2, y: (top + bottom) / 2 }]];
      }),
    );
  });

const rowOf = (all, id) =>
  Object.keys(all)
    .filter((other) => all[other].top < all[id].y && all[other].bottom > all[id].y)
    .sort((a, b) => all[a].left - all[b].left);

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-word-panel')).all.now);
const isEdited = (page) => page.evaluate(() => document.querySelector('.edit-panel-bar') !== null);
const isDragging = (page) => page.evaluate(() => document.querySelector('.own-held') !== null);

/** What is shown at this moment: a line where the thing goes, that there is no room, or neither. */
const shown = (page) =>
  page.evaluate(() => {
    const said = document.querySelector('.own-above-thumb');
    if (said?.matches('.own-above-thumb-noRoom')) return 'no room';
    if (!document.querySelector('.own-place-line')) return 'nothing';
    return document.querySelector('.own-place-line-upright') ? 'beside' : 'row';
  });

const steps = (from, to, count = 6) => Array.from({ length: count + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count }));

export async function aThingThatWasHeldIsDraggedWhileReading(ctx) {
  const page = await openPanel(ctx);
  const before = await parts(page);
  const [from, to] = [before.ignore, { x: before.sentence.left + 6, y: before.sentence.y }];
  await page.touch('touchStart', [from]);
  await wait(page, HOLD_MS);
  await page.moveFinger(steps(from, to).slice(1));
  assert.equal(await shown(page), 'beside', 'a line shows where it goes');
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  const now = await parts(page);
  assert.deepEqual(rowOf(now, 'ignore'), ['ignore', 'sentence', 'more'], 'it stands where the line was');
  assert.ok(await isEdited(page), 'the reader sees Undo and Done');
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL, 'Undo gives back the panel as it was');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.edit-panel-bar'), { message: 'the panel as when reading' });
}

export async function aFingerThatMovesAtOnceDragsNothingWhileReading(ctx) {
  const page = await openPanel(ctx);
  const { ignore, more } = await parts(page);
  await page.touch('touchStart', [ignore]);
  await page.moveFinger(steps(ignore, more).slice(1));
  assert.equal(await isDragging(page), false, 'nothing came loose');
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL);
  assert.equal(await isEdited(page), false);
}

export async function aThingStandsWhereItWasShown(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const before = await parts(page);
  const [left, right] = [12, 363];
  for (const id of ['ignore', 'listen', 'levels', 'definitions']) {
    for (const over of ['word', 'definitions', 'sentence', 'levels', 'next']) {
      for (const x of [left, (left + right) / 2, right]) {
        const to = { x, y: before[over].y };
        await page.touch('touchStart', [before[id]]);
        await page.moveFinger(steps(before[id], to, 3).slice(1));
        const promise = await shown(page);
        await page.touch('touchEnd', []);
        await wait(page, SETTLED_MS);
        const what = `${id} let go over ${over} at ${x}`;
        const isMoved = JSON.stringify(await stored(page)) !== JSON.stringify(PANEL);
        assert.equal(isMoved, promise === 'beside' || promise === 'row', `${what}: ${promise} was shown`);
        if (!isMoved) continue;
        const now = await parts(page);
        if (promise === 'row') assert.deepEqual(rowOf(now, id), [id], `${what}: a row of its own`);
        else assert.notDeepEqual(rowOf(now, id), rowOf(before, id), `${what}: beside others`);
        await page.clickButton('Undo', { within: '.edit-panel-bar' });
        await wait(page, SETTLED_MS);
      }
    }
  }
}

export async function aPressWhileEditingDoesNotDoWhatTheButtonDoes(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const word = () => page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-word').textContent);
  const { next, ignore, close, learning = null } = await parts(page);
  assert.equal(learning, null);
  for (const { x, y } of [next, ignore, close]) await page.click(x, y);
  await wait(page, SETTLED_MS);
  assert.equal(await word(), 'casa', 'the same word, not ignored, and the panel is open');
  assert.ok(await isEdited(page));
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.own-panel-more') !== null, { message: 'what is under More, which can be arranged too' });
}

export async function aPressInTheListAddsAndTheNextOneTakesBack(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await page.waitFor(() => document.querySelector('.edit-panel-choices') !== null, { message: 'the list' });
  const top = () => page.evaluate(() => [...document.querySelectorAll('.edit-panel-choices button')].find((one) => one.textContent.includes('Vocabulary page')).getBoundingClientRect().top);
  await page.evaluate(() => void (document.querySelector('.edit-panel-choices').scrollTop = 9999));
  const before = await top();
  await page.clickButton('Vocabulary page', { within: '.edit-panel-choices' });
  await wait(page, SETTLED_MS);
  assert.ok((await parts(page)).vocabulary, 'it is on the panel');
  assert.ok(Math.abs((await top()) - before) <= 1, `the pressed button is still under the finger: ${before}, now ${await top()}`);
  await page.clickButton('Vocabulary page', { within: '.edit-panel-choices' });
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL, 'taken back');
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await page.waitFor(() => document.querySelector('.edit-panel-choices') === null, { message: 'the list is closed' });
}

export async function aMouseDragsAtOnceAndFromTheListBesideThePanel(ctx) {
  const page = await openPanel(ctx, LAPTOP);
  const before = await parts(page);
  await page.dragMouse(steps(before.ignore, { x: before.sentence.left + 6, y: before.sentence.y }));
  await wait(page, SETTLED_MS);
  assert.deepEqual(rowOf(await parts(page), 'ignore').slice(0, 2), ['ignore', 'sentence'], 'moved without holding first');
  const list = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.edit-panel-choices button')].find((one) => one.textContent.includes('My note')).getBoundingClientRect();
    return { x: button.left + button.width / 2, y: button.top + button.height / 2 };
  });
  const { levels } = await parts(page);
  await page.dragMouse(steps(list, { x: levels.x, y: levels.bottom + 4 }));
  await wait(page, SETTLED_MS);
  const now = await parts(page);
  assert.ok(now.note && now.note.top >= now.levels.bottom - 1 && now.note.bottom <= now.next.top + 1, 'the note stands under the levels');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.edit-panel-bar'), { message: 'Escape ends the editing and leaves the panel open' });
}
