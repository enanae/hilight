/**
 * R21 D (M3): a word's page in Vocabulary draws the word's last practice answers as dots under its definition, a miss
 * as a larger hollow ring, and keeps the reader's note at the top of Define, the same field as the book's word panel.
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
    [...document.querySelectorAll('#vocab-panel .vt-word-top .vt-word-dots .practice-dot')].map((d) => ({
      missed: d.classList.contains('missed'),
      size: Math.round(d.getBoundingClientRect().width),
      filled: getComputedStyle(d).getPropertyValue('--dot-part').trim() !== '0%',
    })),
  );
  assert.deepEqual(dots.map((d) => (d.missed ? 'm' : 'r')).join(''), 'rmr', `the dots under ${word}'s definition`);
  // Answered dots are all one size and carry no colour (Ane, 10 Dec, PR 733): a right answer is a filled ink dot, a
  // miss an empty ink ring.
  assert.deepEqual(dots.map((d) => d.filled), [true, false, true], `a miss is an empty ring, a right answer filled (${JSON.stringify(dots)})`);
  assert.ok(dots.every((d) => d.size === dots[0].size), `every dot is one size (${JSON.stringify(dots)})`);
  await shot(page, 'word-page-dots');

  // The note is at the top of Define, the page's first tab (10 Dec): "Add a note" opens the field; what is typed there
  // is kept with the word.
  await page.clickButton('Add a note', { within: '#vocab-panel .vt-define' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .note-tab-field') || null, { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'Think of a clock.';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle(page, 600);
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.clickButton('Define', { within: '#vocab-panel .vt-tabs' });
  const kept = await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .note-tab-field')?.value || null, { message: 'the note kept' });
  assert.equal(kept, 'Think of a clock.');
  await shot(page, 'word-page-note-tab');
  await page.close?.();
}

/**
 * A word's history is drawn as its steps back in time, oldest at the top, each word with its language under it and a
 * word in another script with its reading beside it (Ane, 10 Dec: azabache's history showed as one paragraph). The
 * history is kept on the device as the page's reading of it, so the drawing is checked without Wiktionary.
 */
export async function aWordPageDrawsItsHistoryAsSteps(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, mobile: true });
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row-btn') || null, { timeout: 15_000, message: 'the list' });
  const word = await page.evaluate(() => {
    const row = document.querySelector('#vocab-panel .vb-row');
    const key = row.dataset.key;
    const steps = [
      { language: 'Proto-Indo-European', word: '*kʷséps' },
      { language: 'Middle Persian', word: "špk'", reading: '/šabag/' },
      { language: 'Arabic', word: 'سَبَج', reading: 'sabaj' },
      { language: 'Andalusian Arabic', word: 'سبج', reading: 'sabáj' },
    ];
    const history = { first: 'Borrowed from Andalusian Arabic سبج (sabáj), from Arabic سَبَج (sabaj), ….', more: false, steps, parts: [] };
    localStorage.setItem('hilight-word-histories-4', JSON.stringify({ [`es\n${key}`]: [{ history, partsOfSpeech: [] }] }));
    row.querySelector('.vb-row-btn').click();
    return key;
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-top') || null, { message: `the page of ${word}` });
  await page.clickButton('History', { within: '#vocab-panel .vt-tabs' });
  const drawn = await page.waitFor(
    () => {
      const steps = [...document.querySelectorAll('#vocab-panel .vt-history-step')];
      return steps.length > 0 ? steps.map((s) => [s.querySelector('.vt-history-word')?.textContent, s.querySelector('.vt-history-reading')?.textContent ?? '', s.querySelector('.vt-history-language')?.textContent]) : null;
    },
    { message: 'the history drawn' },
  );
  assert.deepEqual(drawn.slice(0, 4).map(([w]) => w), ['*kʷséps', "špk'", 'سَبَج', 'سبج'], 'oldest at the top');
  assert.equal(drawn[3][1], 'sabáj', 'the reading beside a word in another script');
  assert.equal(drawn.at(-1)[0], word, 'the word itself last');
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-history-line')), null, 'no paragraph under the drawing');
  await shot(page, 'word-page-history');
  await page.close?.();
}
