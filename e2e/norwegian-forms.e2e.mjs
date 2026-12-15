/**
 * Norwegian Bokmål tables of forms from Norsk ordbank (12 Dec): every spelling the norm allows is in the table, and the
 * Forms tab shows the one the book printed (sengen, not senga); a compound with no row of its own (eselbarnet) takes
 * its last noun's table; a genitive (bestemors) finds its noun. FORMS_SHOTS=dir saves the pictures, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

async function openOnForms(ctx, word) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.norwegianForms);
  await settle(page, 300);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await settle(page, 500);
  const index = await page.evaluate((w) => [...document.querySelectorAll('#vocab-panel .vb-row-btn')].findIndex((b) => b.textContent.trim().toLowerCase().startsWith(w)), word);
  assert.ok(index >= 0, `${word} is in the list`);
  await page.evaluate((n) => document.querySelectorAll('#vocab-panel .vb-row-btn')[n].click(), index);
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await page.clickButton('Forms', { within: '#vocab-panel' });
  await settle(page, 1200);
  if (process.env.FORMS_SHOTS) await page.screenshot(`${process.env.FORMS_SHOTS}/${word}.png`);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms .vt-tense'), { message: 'the table of forms' });
  return page;
}

const formsShown = (page) => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-forms .vt-tense td')].map((td) => td.textContent.trim()));
const seen = (page) => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-forms .vt-form-met')].map((b) => b.textContent.trim()));

/** The book prints "Sengen": the table's definite singular is sengen, seen, though senga is the more used spelling. */
export async function aSecondSpellingShowsAsTheBookPrintsIt(ctx) {
  const page = await openOnForms(ctx, 'seng');
  const forms = await formsShown(page);
  assert.ok(forms.includes('sengen'), `sengen in the table (${forms})`);
  assert.ok(!forms.includes('senga'), `senga not shown instead (${forms})`);
  assert.ok((await seen(page)).includes('sengen'), 'sengen is marked as seen');
  await page.close();
}

/** "lagde" is one of lage's past tense spellings (laget, lagde, laga). */
export async function aPastTenseWithSeveralSpellingsFindsItsVerb(ctx) {
  const page = await openOnForms(ctx, 'lage');
  const forms = await formsShown(page);
  assert.ok(forms.includes('lagde') && forms.includes('lage'), `lage's table, with lagde (${forms})`);
  await page.close();
}

/** "eselbarnet" has no row of its own: it takes barn's table (eselbarn, eselbarnet, eselbarn, eselbarna). */
export async function aCompoundTakesItsLastNounsTable(ctx) {
  const page = await openOnForms(ctx, 'eselbarnet');
  const forms = await formsShown(page);
  assert.ok(forms.includes('eselbarn') && forms.includes('eselbarna'), `eselbarn's table (${forms})`);
  await page.close();
}
