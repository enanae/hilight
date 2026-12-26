/**
 * Ane's rule (18 Dec, "Back just above Close"): pressing Back never leaves Close under the finger. On every step of a
 * place Close keeps one place, a full-width bottom row, and a step back stands in a row of its own just above it. So
 * once Back has gone back, what is under the finger is the place's own page, never Close. On a phone, where the rule
 * was broken: Settings' pages, a word's page in Vocabulary, and a running Practice session.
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

const pressedAt = (page, { x, y, w, h }) =>
  page.evaluate(
    ({ px, py }) => {
      const b = document.elementFromPoint(px, py)?.closest('button');
      return b ? (b.getAttribute('aria-label') ?? b.textContent.trim()) : null;
    },
    { px: x + w / 2, py: y + h / 2 },
  );

/** In `place`: Close where it was before the step, the step back above it, and no Close where Back was once it went back. */
async function stepInAndBack(page, place, stepIn, back, wentBack) {
  const close = `${place} .frame-close`;
  const before = await box(page, close);
  assert.ok(before, `${place}: Close before the step`);
  await stepIn();
  await settle(page, 500);
  const step = await box(page, close);
  const backBox = await box(page, back);
  assert.ok(backBox, `${place}: the step back`);
  assert.deepEqual(step, before, `${place}: Close keeps its place one step in`);
  assert.ok(backBox.y + backBox.h <= step.y, `${place}: the step back is above Close`);
  await page.click(backBox.x + backBox.w / 2, backBox.y + backBox.h / 2);
  await page.waitFor(wentBack, { message: `${place}: back` });
  await settle(page, 500);
  assert.deepEqual(await box(page, close), before, `${place}: Close in the same place after going back`);
  assert.notEqual(await pressedAt(page, backBox), 'Close', `${place}: Close is not where Back was`);
}

export async function vocabularyBackToTheListLeavesNoCloseUnderTheFinger(ctx) {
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
    '#vocab-panel .vt-word-back',
    () => document.querySelector('#vocab-panel.showing-entry') === null,
  );
}

export async function settingsBackLeavesNoCloseUnderTheFinger(ctx) {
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
  );
}

export async function practiceBackLeavesNoCloseUnderTheFinger(ctx) {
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
