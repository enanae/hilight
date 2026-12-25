/** A backup says what it saved. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { openCopies } from './lib/settings.mjs';
import { open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

export async function backupSaysWhatItSaved(ctx) {
  const page = await open(ctx);
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  for (const word of ['Marta', 'casa']) await page.markWord(word);
  await page.key('Escape');
  // Saved in Copies of your words (story KW5).
  await openCopies(page);
  await page.clickButton('Back up now', { within: '.copies-place' });
  // Said under the buttons (round A, MA4), not as a toast.
  const notice = await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent, { message: 'the backup notice' });
  // Where it went first (R16 D3).
  assert.match(notice, /^(If Safari asks, tap Download\. The file goes to the Files app, in Downloads|The file goes to Downloads|The file goes to your Downloads folder, unless your browser asks where to save it)\. HiLight words, .+, \d{1,2} \w{3} \d{4}, \d{2}\.\d{2}\.json holds 2 words, 0 phrases, 0 notes and 1 book \(\d+ KB\)\.$/);
  await shot(page, 'phone-03-backup-notice');
  await page.waitFor((d) => readdirSync(d).some((f) => f.endsWith('.json')), { message: 'the file' }, dir).catch(() => {});
  await page.settled({ atLeast: 300 });
  assert.ok(readdirSync(dir).some((f) => /^HiLight words, .*\.json$/.test(f)), `the file was written (${readdirSync(dir).join(', ')})`);
}
