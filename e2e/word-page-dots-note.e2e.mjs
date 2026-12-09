/**
 * R21 D (M3): a word's page in Vocabulary draws the word's last practice answers as dots under its definition, a miss
 * as a larger hollow ring, and keeps the reader's note in a Note tab, the same field as the book's word panel.
 */
import assert from 'node:assert/strict';
import { PHONE, openFullReader, openPlace, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

export async function aWordPageShowsItsPracticeDotsAndANoteTab(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, mobile: true });
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row-btn') || null, { timeout: 15_000, message: 'the list' });
  // Three answers kept for the first word of the list: right, missed, right.
  const word = await page.evaluate(() => {
    const row = document.querySelector('#vocab-panel .vb-row');
    const key = row.dataset.key;
    const all = JSON.parse(localStorage.getItem('hilight-practice') ?? '{}');
    all.es = { ...(all.es ?? {}), [key]: { box: 1, due: Date.now() + 86_400_000, answers: 'rmr' } };
    localStorage.setItem('hilight-practice', JSON.stringify(all));
    row.querySelector('.vb-row-btn').click();
    return key;
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-top') || null, { message: `the page of ${word}` });
  await settle(page, 400);
  const dots = await page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vt-word-top .vt-word-dots .practice-dot')].map((d) => ({ missed: d.classList.contains('missed'), size: Math.round(d.getBoundingClientRect().width) })),
  );
  assert.deepEqual(dots.map((d) => (d.missed ? 'm' : 'r')).join(''), 'rmr', `the dots under ${word}'s definition`);
  assert.ok(dots[1].size > dots[0].size, `a miss is a larger ring (${JSON.stringify(dots)})`);
  await shot(page, 'word-page-dots');

  // Note is a tab; what is typed there is kept with the word.
  await page.clickButton('Note', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field') || null, { message: 'the Note tab' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'Think of a clock.';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle(page, 600);
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.clickButton('Note', { within: '#vocab-panel .vt-tabs' });
  const kept = await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field')?.value || null, { message: 'the note kept' });
  assert.equal(kept, 'Think of a clock.');
  await shot(page, 'word-page-note-tab');
  await page.close?.();
}
