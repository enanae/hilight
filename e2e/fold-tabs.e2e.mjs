/**
 * Tab words fold to their icons while the reader scrolls down into a place, and come back on scrolling up
 * (src/app/fold-tab-labels.ts; style guide 2.13; design guidelines 16). Checked with a finger on a phone, in the
 * well-used reader's Vocabulary (Words / Phrases in the title row), and with a press on the folded Words: a press
 * never folds or unfolds the row, so the pressed tab stays under the finger (style guide 2.1).
 */
import assert from 'node:assert/strict';
import { closeAll, openFullReader, openPlace, PHONE, scrollBy, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

const row = (page) =>
  page.evaluate(() => {
    const kind = document.querySelector('#vocab-panel .vt-kind');
    const words = kind?.querySelector('button');
    const label = kind?.querySelector('.vt-kind-label');
    const r = words?.getBoundingClientRect();
    return kind ? { folded: kind.hasAttribute('data-folded'), labelOpacity: Number(getComputedStyle(label).opacity), words: { x: r.left, y: r.top, width: r.width } } : null;
  });

export async function tabWordsFoldWhileScrollingDownAndComeBackGoingUp(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const list = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel .vocab-scroll').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
  });
  const start = await row(page);
  assert.equal(start.folded, false, 'the words show when Vocabulary opens');

  await scrollBy(page, list, 600);
  const down = await row(page);
  assert.equal(down.folded, true, 'scrolled down, the tab words fold');
  assert.ok(down.labelOpacity < 0.05, `and are drawn away (opacity ${down.labelOpacity})`);

  await scrollBy(page, list, -120);
  const up = await row(page);
  assert.equal(up.folded, false, 'scrolled back up a little, the words come back');
  assert.ok(up.labelOpacity > 0.95, `and show (opacity ${up.labelOpacity})`);

  // Folded again, then Phrases pressed: the list starts at its top, and the row stays as it was under the finger.
  await scrollBy(page, list, 400);
  const before = await row(page);
  assert.equal(before.folded, true, 'folded again');
  const phrases = await page.evaluate(() => {
    const r = document.querySelectorAll('#vocab-panel .vt-kind > button')[1].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left };
  });
  await page.click(phrases.x, phrases.y);
  await settle(page, 500);
  const after = await page.evaluate(() => {
    const kind = document.querySelector('#vocab-panel .vt-kind');
    return { folded: kind.hasAttribute('data-folded'), left: kind.querySelectorAll('button')[1].getBoundingClientRect().left };
  });
  assert.equal(after.folded, true, 'a press does not unfold the row');
  assert.ok(Math.abs(after.left - phrases.left) <= 1, `Phrases stays under the finger (${phrases.left} → ${after.left})`);
  await closeAll(page);
}
