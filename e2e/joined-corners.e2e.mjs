/**
 * Every pick-one row and column (joined-row.css) draws its chosen cell the same way: inside the track by the track's
 * inset, with the track's corner less that inset, so the chosen fill and its outline follow the rounded corners. A
 * component that took the inset or the corners away (Practice's sources, until 10 Dec) showed a square frame clipped by
 * a round card, which Ane called unfinished and a recurring issue.
 */
import assert from 'node:assert/strict';
import { closeAll, openFullReader, openPlace, PHONE } from './lib/full-reader.mjs';

export const knownDefects = {};

/** Each visible joined row's chosen cell, measured against its track. */
const chosenCells = (page) =>
  page.evaluate(() => {
    const px = (v) => parseFloat(v) || 0;
    const root = getComputedStyle(document.documentElement);
    const inset = px(root.getPropertyValue('--track-inset'));
    const corner = px(root.getPropertyValue('--radius-track')) - inset;
    return [...document.querySelectorAll('.joined-row')]
      .filter((row) => row.getClientRects().length > 0)
      .flatMap((row) => {
        const cell = row.querySelector(":scope > :is(button[aria-pressed='true'], button.active, .current, label:has(> input:checked))");
        if (!cell) return [];
        const r = row.getBoundingClientRect();
        const c = cell.getBoundingClientRect();
        const style = getComputedStyle(cell);
        const radii = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius].map(px);
        return [{
          name: `${row.className} › ${cell.textContent.trim().slice(0, 30)}`,
          insideBy: Math.min(c.left - r.left, r.right - c.right, c.top - r.top, r.bottom - c.bottom),
          radii,
          inset,
          corner,
        }];
      });
  });

function check(cells, where) {
  assert.ok(cells.length > 0, `${where}: a chosen cell to check`);
  for (const cell of cells) {
    assert.ok(cell.insideBy >= cell.inset - 0.5, `${where}: ${cell.name} sits inside its track by the inset (${cell.insideBy} px)`);
    assert.ok(cell.radii.every((r) => Math.abs(r - cell.corner) < 0.5), `${where}: ${cell.name} has the track's corner less the inset (${cell.radii})`);
  }
}

export async function phonePracticeStartsChosenCellsFollowTheCorners(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content:is([open], .practice-column) .practice-sources');
  check(await chosenCells(page), 'Practice');
  await closeAll(page);
  await openPlace(page, 'Text', '#text-sheet.open');
  check(await chosenCells(page), 'Text');
  await closeAll(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  check(await chosenCells(page), 'Vocabulary');
  await closeAll(page);
}
