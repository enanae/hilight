/**
 * Pressing Back must never close the place by mistake (Ane, 18 Dec, "Back just above Close"). Since 29 Dec (number 22)
 * the step back stands before Close in one row, so Close, or another button of the place, lies where Back was once the step
 * has gone back. A second press there, right after the first, does nothing (press-guard.ts). In Settings Back is in a row
 * of its own above Close. On a phone: a Settings page, a word's page in Vocabulary, and a running Practice session.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace, settle, PHONE } from './lib/full-reader.mjs';

const box = (page, selector) =>
  page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().height > 0);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  }, selector);

/** In `place`: Close ends where it did before the step, the step back `where` it belongs, and a second press closes nothing. */
async function stepInAndBack(page, place, stepIn, back, wentBack, where = 'before') {
  const close = `${place} .frame-close`;
  const before = await box(page, close);
  assert.ok(before, `${place}: Close before the step`);
  await stepIn();
  await settle(page, 500);
  const step = await box(page, close);
  const backBox = await box(page, back);
  assert.ok(backBox, `${place}: the step back`);
  assert.deepEqual([step.y, step.h, step.x + step.w], [before.y, before.h, before.x + before.w], `${place}: Close keeps its row and its end one step in`);
  if (where === 'above') assert.ok(backBox.y + backBox.h <= step.y, `${place}: the step back is above Close`);
  else assert.deepEqual([backBox.y, backBox.x + backBox.w + 16], [step.y, step.x], `${place}: the step back is before Close, 16 px from it`);
  // Two presses, as fast as a finger that presses twice by mistake.
  await page.click(backBox.x + backBox.w / 2, backBox.y + backBox.h / 2);
  await page.click(backBox.x + backBox.w / 2, backBox.y + backBox.h / 2, { quick: true });
  await page.waitFor(wentBack, { message: `${place}: back` });
  await settle(page, 500);
  assert.deepEqual(await box(page, close), before, `${place}: Close in the same place after going back`);
  const again = await box(page, close);
  await page.click(again.x + again.w / 2, again.y + again.h / 2);
  await page.waitFor((sel) => ![...document.querySelectorAll(sel)].some((e) => e.checkVisibility()), { message: `${place}: Close closes a moment later` }, place.replace('#vocab-panel', '#vocab-panel.open'));
}

export async function vocabularyBackPressedTwiceClosesNothing(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
  await stepInAndBack(
    page,
    '#vocab-panel',
    async () => {
      const row = await box(page, '#vocab-panel .vb-row .vb-row-btn');
      await page.click(row.x + row.w - 12, row.y + row.h / 2);
      await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "the word's page" });
    },
    '#vocab-panel .frame-back',
    () => document.querySelector('#vocab-panel.showing-entry') === null,
  );
}

export async function settingsBackPressedTwiceClosesNothing(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.modal .frame-close'), { message: 'Settings open' });
  await settle(page, 500);
  await stepInAndBack(
    page,
    '.modal',
    async () => {
      await page.clickButton('Page and text', { within: '.modal', partial: true });
      await page.waitFor(() => document.querySelector('.modal .frame-back'), { message: 'a page of Settings' });
    },
    '.modal .frame-back',
    () => document.querySelector('.modal .frame-back') === null,
    'above',
  );
}

export async function practiceBackPressedTwiceClosesNothing(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await stepInAndBack(
    page,
    '.practice-content[open]',
    async () => {
      const start = await box(page, '.practice-content[open] .btn-primary');
      await page.click(start.x + start.w / 2, start.y + start.h / 2);
      await page.waitFor(() => document.querySelector('.practice-content[open] .frame-back'), { message: 'a running session' });
    },
    '.practice-content[open] .frame-back',
    () => document.querySelector('.practice-content[open] .frame-back') === null,
  );
}
