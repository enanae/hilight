/**
 * Notes: the first letters typed are kept, and Vocabulary lists the words with notes. A long entry stays inside
 * Vocabulary.
 */
import assert from 'node:assert/strict';
import { openNote } from './lib/open-note.mjs';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The word's note: on its page in Vocabulary, opened from the word panel (Ane, 10 Dec). */
async function openNoteTab(page) {
  await openNote(page);
}

/** R17 S11: the first letters typed into a word's Note tab are kept, typed as soon as the field shows. */
export async function phoneNoteKeepsTheFirstTyping(ctx) {
  const page = await openTestBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  // Straight away, as a reader does: a tap into the field and the keys.
  await page.evaluate(() => document.querySelector('#vocab-panel .note-tab-field').focus());
  for (const key of 'hogar') await page.session.send('Input.insertText', { text: key });
  await page.settled({ atLeast: 800 });
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .note-tab-field').value), 'hogar', 'every letter typed is in the field');
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  const again = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(again.x, again.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel again', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field')?.value === 'hogar', { message: 'the note kept' });
  await page.close();
}

/** R16 V4: a long note or a long word never runs past the edge of the word's page in Vocabulary. */
export async function phoneLongEntryStaysInsideVocabulary(ctx) {
  const page = await openTestBook(ctx);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band [aria-label="Learning"]'), { message: 'the word panel', timeout: 10_000 });
  await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-label="Learning"]').click());
  await page.settled({ atLeast: 400 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'https://example.org/a-very-long-address-without-any-spaces-at-all-that-goes-on-and-on-and-on-forever ' + 'Donaudampfschifffahrtsgesellschaftskapitänswitwe'.repeat(2);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 700 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="casa"]'), { message: 'casa in the list' });
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row[data-key="casa"]')));
  await page.click(row.x + 60, row.y);
  await page.settled({ atLeast: 600 });
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "casa's page" });
  await page.settled({ atLeast: 600 });
  await shot(page, 'vocab-long-note');
  const over = await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel').getBoundingClientRect();
    return [...document.querySelectorAll('#vocab-panel *')]
      .filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().right > panel.right + 1 && !e.closest('[hidden]'))
      .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${Math.round(e.getBoundingClientRect().right - panel.right)}px`)
      .slice(0, 8);
  });
  assert.deepEqual(over, [], 'nothing runs past the panel edge');
  await page.close();
}

/** R16 V3: Vocabulary's ⋯ lists the words with notes, and Show all lists every word again. */
export async function phoneVocabularyListsTheWordsWithNotes(ctx) {
  const page = await openTestBook(ctx);
  for (const word of ['río', 'casa']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  // A note on casa only.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-controls'), { message: 'the word panel', timeout: 10_000 });
  await openNoteTab(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = 'home, too';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 700 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'both words listed' });
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.clickButton('Words with notes', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'río, with no note, left out' });
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="casa"]')), 'casa, with a note, listed');
  assert.match(await page.evaluate(() => document.querySelector('#vocab-panel .vt-showing')?.textContent ?? ''), /Showing only words with notes · 1 word/);
  await shot(page, 'vocab-words-with-notes');
  await page.clickButton('Show all', { within: '#vocab-panel .vt-showing' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="río"]'), { message: 'every word again' });
  await page.close();
}
