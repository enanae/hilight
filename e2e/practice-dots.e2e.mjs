/**
 * The row of dots at the top of a practice session never draws one dot over another (Ane, 9 Dec: on an iPhone the
 * answered dots were drawn on top of each other, green over purple rings). A session of every word due for the
 * well-used reader (fixtures/full-book.mjs), so the row is as full as it gets; answered with some misses, so the
 * answered run holds both kinds; checked after each card at the narrowest phone (320 px), common phones and a laptop.
 *
 * E2E_SHOTS=<dir> also writes screenshots of the row on a phone every few cards.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

export const timeouts = { phoneDotsNeverOverlap: 240_000, laptopDotsNeverOverlap: 240_000, longSessionRowStaysWhole: 300_000 };

const PHONE_WIDTHS = [320, 375, 390, 430];
const CARDS = 12;
/** Room for rounding: dots that share a pixel's edge do not overlap. */
const SLACK = 0.5;

/** Where each dot of the session's row is drawn, and where the line that says what to do is, as seen (inside its run's clip). */
function rowDrawing() {
  const row = document.querySelector('.practice-dots-area .practice-dots');
  if (!row) return null;
  const rtl = getComputedStyle(row).direction === 'rtl';
  const clip = (r, box) => ({ left: Math.max(r.left, box.left), right: Math.min(r.right, box.right) });
  const shapes = [];
  // A run drawn as one bar (too many cards for dots): its segments sit side by side by design; the bar is one shape.
  const bars = [...row.querySelectorAll('.practice-run[data-bar]')].map((run) => {
    const r = run.getBoundingClientRect();
    return { what: `bar of ${run.className}`, left: r.left, right: r.right, full: true, width: r.width };
  });
  shapes.push(...bars);
  for (const dot of row.querySelectorAll('.practice-run:not([data-bar]) > .practice-dot, .practice-dots > .practice-dot')) {
    const slot = dot.getBoundingClientRect();
    const width = parseFloat(getComputedStyle(dot, '::before').width);
    const drawn = rtl ? { left: slot.right - width, right: slot.right } : { left: slot.left, right: slot.left + width };
    const box = (dot.closest('.practice-run') ?? row).getBoundingClientRect();
    const seen = clip(drawn, box);
    if (seen.right - seen.left > 0) shapes.push({ what: dot.className, ...seen, full: seen.left === drawn.left && seen.right === drawn.right, width });
  }
  const rowBox = row.getBoundingClientRect();
  const task = row.parentElement.querySelector('.practice-task').getBoundingClientRect();
  const faded = [...row.querySelectorAll('.practice-run')].some((run) => !['', 'none'].includes(getComputedStyle(run).maskImage || getComputedStyle(run).webkitMaskImage || ''));
  return { faded, shapes, rowBox: { left: rowBox.left, right: rowBox.right }, task: { left: task.left, right: task.right }, screen: innerWidth };
}

/** The row as drawn once the card says what to do: it says so only when it is known whether it has answers to pick from. */
async function drawnRow(page) {
  await page.waitFor(() => document.querySelector('.practice-task')?.textContent !== '', { timeout: 15_000, message: 'what to do on the card' });
  return page.evaluate(rowDrawing);
}

/** No two dots drawn over each other or over the line that says what to do; that line whole on the screen; every whole dot big enough to see. */
function checkRow(drawing, where) {
  assert.ok(drawing, `the row of dots (${where})`);
  const { shapes, task, rowBox, screen } = drawing;
  assert.ok(task.right > task.left && task.left >= 0 && task.right <= screen, `what to do, whole on the screen (${where}: ${JSON.stringify(task)})`);
  const sorted = [...shapes, { what: 'what to do', ...task }].sort((a, b) => a.left - b.left);
  for (let i = 1; i < sorted.length; i++) {
    const [a, b] = [sorted[i - 1], sorted[i]];
    assert.ok(b.left >= a.right - SLACK, `"${a.what}" and "${b.what}" overlap by ${(a.right - b.left).toFixed(1)} px (${where})`);
  }
  for (const s of shapes) if (s.full) assert.ok(s.width >= 3, `"${s.what}" is drawn ${s.width.toFixed(1)} px wide (${where})`);
  // Nothing faded or cut: every shape whole inside the row (Ane, 10 Dec).
  for (const s of shapes) assert.ok(s.left >= rowBox.left - SLACK && s.right <= rowBox.right + SLACK, `"${s.what}" whole in the row (${where})`);
  assert.equal(drawing.faded, false, `no run fades out (${where})`);
}

async function setWidth(page, width, height) {
  await page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await settle(page, 200);
}

/** Answer the card shown: a choice by its first option (right or wrong as it falls), a recall card known or not by turns. */
async function answer(page, n) {
  const kind = await page.waitFor(
    () => {
      if (document.querySelector('.practice-end')) return 'end';
      if (document.querySelector('.practice-card .hl-placeholder')) return null;
      if (document.querySelector('.practice-choice')) return 'choice';
      return document.querySelector('.practice-show, .practice-knew') ? 'recall' : null;
    },
    { timeout: 30_000, message: 'a card or the end' },
  );
  if (kind === 'end') return false;
  if (kind === 'choice') {
    await page.key(n % 3 === 0 ? '3' : '1');
    await page.waitFor(() => document.querySelector('.practice-choice.right, .practice-choice.wrong'), { message: 'the pick shown' });
    await page.key('Enter');
  } else {
    await page.key(' ');
    await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
    await page.key(n % 2 === 0 ? '1' : '2');
  }
  await settle(page, 200);
  return true;
}

async function startAllDue(page) {
  await chooseDueOrNew(page);
  await page.clickButton('All', { within: '.practice' });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'a practice session' });
}

export async function phoneDotsNeverOverlap(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await startAllDue(page);
  for (let card = 0; card <= CARDS; card++) {
    for (const width of PHONE_WIDTHS) {
      await setWidth(page, width, PHONE.height);
      checkRow(await drawnRow(page), `${width} px, card ${card + 1}`);
    }
    await setWidth(page, PHONE.width, PHONE.height);
    if (process.env.E2E_SHOTS && card % 4 === 3) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    if (process.env.E2E_SHOTS && card % 4 === 3) await page.screenshot(`${process.env.E2E_SHOTS}/practice-dots-card-${card + 1}.png`);
    if (!(await answer(page, card))) break;
  }
}

export async function laptopDotsNeverOverlap(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Practice', '.practice-content:is([open], .practice-column)');
  await startAllDue(page);
  for (let card = 0; card <= CARDS; card++) {
    checkRow(await drawnRow(page), `laptop, card ${card + 1}`);
    if (!(await answer(page, card))) break;
  }
}

/**
 * A long session (Ane, 10 Dec: the row faded out at its edge and the dashed purple rings looked like glitches): the
 * answers given pass the room for dots and become one bar, whole inside the row; a missed answer is an empty ring in ink,
 * the ink of a right answer's filled dot (Ane, 10 Dec: no colour on answered dots).
 */
export async function longSessionRowStaysWhole(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await startAllDue(page);
  const LONG = 40;
  let bar = false;
  for (let card = 0; card < LONG; card++) {
    checkRow(await drawnRow(page), `375 px, card ${card + 1}`);
    const look = await page.evaluate(() => {
      const missed = document.querySelector('.practice-run:not([data-bar]) > .practice-dot.missed');
      const style = missed && getComputedStyle(missed, '::before');
      const done = document.querySelector('.practice-run:not([data-bar]) > .practice-dot.done');
      const doneStyle = done && getComputedStyle(done, '::before');
      // The ink: the card shown now's dot is drawn in it.
      const ink = getComputedStyle(document.querySelector('.practice-dots > .practice-dot.now'), '::before').backgroundColor;
      return {
        bar: document.querySelector('.practice-run.answered[data-bar]') !== null,
        ring: style ? style.borderStyle === 'solid' && style.borderTopColor === ink && style.backgroundColor !== ink : null,
        doneInk: doneStyle ? doneStyle.backgroundColor === ink : null,
      };
    });
    if (look.ring !== null) assert.equal(look.ring, true, `a missed dot is an empty ink ring (card ${card + 1})`);
    if (look.doneInk !== null) assert.equal(look.doneInk, true, `a right answer's dot is in ink (card ${card + 1})`);
    bar ||= look.bar;
    if (process.env.E2E_SHOTS && [6, 20, 39].includes(card)) {
      await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await page.screenshot(`${process.env.E2E_SHOTS}/practice-dots-long-${card + 1}.png`);
    }
    if (!(await answer(page, card))) break;
  }
  assert.ok(bar, 'the answers became a bar in a long session');
}
