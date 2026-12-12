/**
 * A Norwegian book in the spelling of before 1938 (12 Dec): its words are read as the modern words, so the reader's
 * list has gå, etter, gate, hva and kjøpe, with their levels and dictionary entries, not gik, efter or Gaden as
 * unknown words of their own. OLDER_SHOTS=dir saves a picture, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

export async function anOlderSpellingIsListedAsItsModernWord(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.norwegianOlder);
  await page.settled({ atLeast: 300 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await page.settled({ atLeast: 800 });
  if (process.env.OLDER_SHOTS) await page.screenshot(`${process.env.OLDER_SHOTS}/older-list.png`);
  const keys = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].map((row) => row.getAttribute('data-key')));
  for (const modern of ['gå', 'etter', 'gate', 'hva', 'kjøpe', 'på', 'øyeblikk']) assert.ok(keys.includes(modern), `${modern} in the list (${keys})`);
  for (const older of ['gik', 'efter', 'gaden', 'hvad', 'kjøbte', 'paa', 'øieblik']) assert.ok(!keys.includes(older), `${older} not in the list as a word of its own (${keys})`);
  await page.close();
}
