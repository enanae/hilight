/**
 * Practice's row of dots (R21 C, the pick): always one line, the cards answered closing into a run, the card shown now
 * opening into its step's circle and name (no count, and no name repeated under the word), so the card under the row
 * never moves as cards are answered. The well-used reader's longest session, on a small phone.
 *
 * E2E_SHOTS=<dir> also writes screenshots of the row there.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace, settle } from './lib/full-reader.mjs';

/** Written for the settings tests started with before 7 Dec 2026 (a tap changes the level): see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const STEPS = ['Recognise', 'Remember', 'Choose', 'Produce'];

async function startSession(ctx, size) {
  const page = await openFullReader(ctx, size);
  await openPlace(page, 'Practice', '.practice-content[open]');
  // The most the start offers, so that the row holds as many cards as a session can.
  const most = await page.evaluate(() => {
    const options = [...document.querySelectorAll('.practice-content button')].filter((b) => /^(\d+|All due)$/.test(b.textContent.trim()));
    const last = options.at(-1);
    last?.click();
    return last?.textContent.trim() ?? null;
  });
  await settle(page, 200);
  await page.evaluate(() => document.querySelector('.practice-content .btn-primary').click());
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  await settle(page);
  return { page, most };
}

const rowNow = (page) =>
  page.evaluate(() => {
    const row = document.querySelector('.practice-dots');
    const box = row.getBoundingClientRect();
    const dots = [...row.querySelectorAll('.practice-dot')];
    const tops = dots.map((d) => {
      const r = d.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    const now = row.querySelector('.practice-now');
    const card = document.querySelector('.practice-card').getBoundingClientRect();
    const last = dots.at(-1)?.getBoundingClientRect();
    return {
      cards: dots.length,
      answered: row.querySelectorAll('.practice-dot.done, .practice-dot.missed').length,
      rowHeight: box.height,
      // One line: every dot's middle on the row's middle.
      oneLine: tops.every((t) => Math.abs(t - (box.top + box.height / 2)) < 2),
      // Every card in the row, or, when even the smallest dots cannot hold them, the cards to come fading out at the row's end.
      lastInside: last ? last.left < box.right || row.querySelector('.practice-run.ahead')?.hasAttribute('data-cut') === true : true,
      name: now?.querySelector('.practice-step')?.textContent ?? null,
      nameInsideNow: now ? now.contains(now.querySelector('.practice-dot.now')) : false,
      namesOnCard: document.querySelectorAll('.practice-card .practice-step').length,
      digits: /\d/.test(row.textContent),
      cardTop: Math.round(card.top),
    };
  });

async function answer(page) {
  if (await page.evaluate(() => document.querySelectorAll('.practice-choice').length > 0)) {
    await page.key('1');
    await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right answer shown' });
    await page.key('Enter');
  } else {
    await page.key(' ');
    await page.key('2');
  }
  await settle(page, 300);
}

export async function phonePracticeRowStaysOneLine(ctx) {
  const { page, most } = await startSession(ctx, { width: 360, height: 740 });
  const first = await rowNow(page);
  assert.ok(first.cards >= 12, `a long session (${first.cards} cards, start offered ${most})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-row-0.png`);
  for (let i = 1; i <= 8; i++) {
    const row = await rowNow(page);
    if (await page.evaluate(() => document.querySelector('.practice-end-title'))) break;
    assert.ok(row.oneLine, `card ${i}: the dots stand on one line`);
    assert.ok(row.rowHeight <= 28, `card ${i}: the row is one line high (${row.rowHeight} px)`);
    assert.ok(row.lastInside, `card ${i}: the last card's dot is in the row, or the row fades out where the cards to come go on`);
    assert.ok(STEPS.includes(row.name), `card ${i}: the dot shown now names its step (${row.name})`);
    assert.ok(row.nameInsideNow, `card ${i}: the name is beside the dot shown now`);
    assert.equal(row.namesOnCard, 0, `card ${i}: the card does not repeat the step under the word`);
    assert.equal(row.digits, false, `card ${i}: no count`);
    assert.equal(row.cardTop, first.cardTop, `card ${i}: the card under the row has not moved`);
    await answer(page);
    if (i === 3 && process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-row-3.png`);
  }
  const after = await rowNow(page);
  assert.ok(after.answered >= 5, `the cards answered close into a run (${after.answered})`);
  await page.close();
}
