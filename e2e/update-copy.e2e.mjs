/**
 * A copy of the reader's words from just before each update (src/app/update-copy.ts, docs/keeping-words-safe.md
 * threat 4): the first start of a new version keeps one, Backups lists it under "Before each update", and Restore
 * puts the words back as they were after an update changed them.
 */
import { join } from 'node:path';
import { openCopies } from './lib/settings.mjs';

export const knownDefects = {};

export async function aCopyFromBeforeAnUpdateBringsTheWordsBack(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent };
  });
  await page.markWord(word.text, 'Learning');
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  await page.settled({ atLeast: 500 });

  // The next start is a new version's first on this device.
  await page.evaluate(() => localStorage.setItem('hilight-version-seen', 'index-OLDVERSN.js'));
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => localStorage.getItem('hilight-version-seen') !== 'index-OLDVERSN.js', { timeout: 10_000, message: 'the copy kept and the version noted' });

  // Something in the new version changed the word.
  await page.markWord(word.text, 'Known');
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '4' || l === 'known'), { message: `"${word.word}" known` }, word.word).catch(() => {});

  await openCopies(page);
  await page.waitFor(() => document.querySelector('.copies-before-updates .copies-change'), { message: 'the copy listed under Before each update' });
  // UPDATE_COPY_SHOTS=<dir>: a picture of the section, for a review.
  if (process.env.UPDATE_COPY_SHOTS) {
    await page.evaluate(() => document.querySelector('.copies-before-updates').scrollIntoView({ block: 'center' }));
    await page.screenshot(join(process.env.UPDATE_COPY_SHOTS, 'before-each-update.png'));
  }
  await page.clickButton('Restore', { within: '.copies-before-updates', reveal: true });
  await page.clickButton('Replace my words with this backup…', { within: '.copies-place', reveal: true });
  await page.clickButton('Replace with ', { within: '.copies-place', partial: true, reveal: true });
  await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent.includes('now match the backup'), { message: 'the words replaced' });
  await page.clickButton('Close', { within: '.copies-place' });
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning again` }, word.word);
}
