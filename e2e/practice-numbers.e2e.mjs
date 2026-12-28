/** Practice says why its larger numbers of words are greyed out. */
import assert from 'node:assert/strict';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 667 };

export async function practiceSaysWhyNumbersAreGreyedOut(ctx) {
  const page = await ctx.newPage({ ...PHONE, newReaderDefaults: true, gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'río']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the practice start' });
  await chooseDueOrNew(page);
  const note = await page.waitFor(() => document.querySelector('.practice-size-note')?.textContent || null, { message: 'the line under How many' });
  assert.equal(note, 'There are only 2 words that you have not practised yet.');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.practice-size button:disabled').length), 3, '5, 12 and 20 greyed out');
  await page.close();
}
