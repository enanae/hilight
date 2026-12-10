/**
 * The word page's Forms tab shows the forms of the word type chosen on Define (Ane, 10 Dec: with decir's noun
 * definition "saying" chosen, Forms still showed the verb's tenses under the noun's table). With the real Spanish
 * table of forms. With E2E_SHOTS=<dir>, it leaves pictures in dark mode, for a before-and-after.
 */
import assert from 'node:assert/strict';

/** These tests use the settings from before 7 Dec 2026 (a tap changes the level), see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);
const formsText = (page) => page.evaluate(() => document.querySelector('#vocab-panel .vt-forms')?.textContent ?? '');

export async function phoneDecirAsANounShowsNounForms(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, mobile: true, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishDecir);
  const rect = await page.wordRect('decir', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('decir')[0] === '1', { message: 'decir marked' });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="decir"] .vb-row-btn') || null, { timeout: 15_000, message: 'decir in the list' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="decir"] .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .meanings-pick') || null, { message: 'the page of decir' });
  await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-define .meanings-pick')].find((b) => b.textContent === 'saying').click());
  await page.clickButton('Forms', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms')?.textContent.includes('decires') || null, { timeout: 10_000, message: 'the noun table' });
  await page.settled({ atLeast: 400 });
  await shot(page, 'decir-noun-forms');
  assert.ok(!(await formsText(page)).includes('diciendo'), 'no verb forms under the noun "saying"');
  await page.clickButton('Define', { within: '#vocab-panel .vt-tabs' });
  await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-define .meanings-pick')].find((b) => b.textContent === 'to say, to tell').click());
  await page.clickButton('Forms', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms')?.textContent.includes('diciendo') || null, { message: 'the verb table' });
  await page.settled({ atLeast: 400 });
  await shot(page, 'decir-verb-forms');
  assert.ok(!(await formsText(page)).includes('decires'), 'no noun forms under the verb "to say"');
}
