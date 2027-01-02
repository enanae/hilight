/** A backup says what it saved, and pressing its button twice makes one file. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { openCopies } from './lib/settings.mjs';
import { DESKTOP, PHONE, open, shot } from './lib/open-counting-lookups.mjs';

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
  const notice = await page.waitFor(
    () => {
      const said = document.querySelector('.copies-place .data-row-message')?.textContent;
      return said !== 'Making the backup file…' && said;
    },
    { message: 'the backup notice' },
  );
  // Where it went first (R16 D3).
  assert.match(notice, /^(If you see Download, tap it\. The file goes to the Files app, in Downloads|The file goes to Downloads|The file goes to your Downloads folder, unless you are asked where to save it)\. HiLight words, .+, \d{1,2} \w{3} \d{4}, \d{2}\.\d{2}\.json holds 2 words, 0 phrases, 0 notes and 1 book \(\d+ KB\)\.$/);
  await shot(page, 'phone-03-backup-notice');
  await page.waitFor((d) => readdirSync(d).some((f) => f.endsWith('.json')), { message: 'the file' }, dir).catch(() => {});
  await page.settled({ atLeast: 300 });
  assert.ok(readdirSync(dir).some((f) => /^HiLight words, .*\.json$/.test(f)), `the file was written (${readdirSync(dir).join(', ')})`);
}

/** With a small list, the backup can be over before the second press of a double click comes. */
export async function aDoubleClickMakesOneBackup(ctx) {
  await pressTwice(ctx, DESKTOP);
}

export async function twoQuickTapsMakeOneBackup(ctx) {
  await pressTwice(ctx, PHONE);
}

async function pressTwice(ctx, size) {
  const page = await open(ctx, { size });
  await page.allowDownloads(ctx.tempDir('downloads'));
  await page.markWord('casa');
  await page.key('Escape');
  await openCopies(page);
  // Counted as the page hands them over: Chrome here writes a second file of the same name over the first.
  await page.evaluate(() => {
    window.__made = { files: 0, presses: 0 };
    const make = URL.createObjectURL;
    URL.createObjectURL = (file) => (window.__made.files++, make.call(URL, file));
    addEventListener('click', (e) => e.isTrusted && window.__made.presses++, true);
  });
  const button = await page.buttonCenter('Back up now', { within: '.copies-place' });
  await page.click(button.x, button.y);
  await page.click(button.x, button.y, { quick: true });
  await page.waitFor(() => /holds 1 word/.test(document.querySelector('.copies-place .data-row-message')?.textContent ?? ''), { message: 'the backup notice' });
  await page.settled({ atLeast: 1000 });
  assert.deepEqual(await page.evaluate(() => window.__made), { files: 1, presses: 2 }, 'two presses came and one backup was made');
}
