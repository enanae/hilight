/**
 * A Norwegian book with Nynorsk in it (12 Dec): gjekk is read as gå and kjem as komme (Nynorsk forms the Bokmål tables
 * lack, or know only as rare words), so they share those words' levels; gå's table shows gjekk, as the book printed it.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

export async function nynorskFormsAreReadAsTheirDictionaryWords(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.norwegianNynorsk);
  await page.settled({ atLeast: 300 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await page.settled({ atLeast: 800 });
  const keys = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].map((row) => row.getAttribute('data-key')));
  assert.ok(keys.includes('gå') && !keys.includes('gjekk'), `gjekk is listed as gå (${keys})`);
  assert.ok(keys.includes('komme') && !keys.includes('kjem'), `kjem is listed as komme (${keys})`);
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="gå"] .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: 'the entry' });
  await page.clickButton('Forms', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-forms .vt-tense'), { message: 'the table of forms' });
  await page.settled({ atLeast: 500 });
  if (process.env.NYNORSK_SHOTS) await page.screenshot(`${process.env.NYNORSK_SHOTS}/nynorsk-gaa.png`);
  const forms = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-forms .vt-tense td')].map((td) => td.textContent.trim()));
  assert.ok(forms.includes('gjekk'), `gå's table shows gjekk (${forms})`);
  await page.close();
}
