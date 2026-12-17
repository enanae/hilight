/**
 * Replace with an older backup, then Undo, then a backup (R22, stefan-1 and stefan-2): every word comes back with its
 * level and the date it had, so the next backup carries no word as today's change, and the count of words changed
 * since the last backup is where it was.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { addFromCopy, openCopies } from './lib/settings.mjs';

export const knownDefects = {};

const DAY = 86_400_000;

/** A backup file of these Spanish words, saved at `created`. */
function backupFile(dir, name, created, words) {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify({ app: 'hilight', backup: 1, created: new Date(created).toISOString(), words: words.map((w) => ({ language: 'es', ...w })), settings: {} }));
  return path;
}

/** Back up now, and the words of the file it saved, word to { level, changed }. */
async function backUp(page, downloads) {
  for (const f of readdirSync(downloads)) rmSync(join(downloads, f));
  await page.clickButton('Back up now', { within: '.copies-place', reveal: true });
  let file = null;
  for (const deadline = Date.now() + 10_000; !file && Date.now() < deadline; await sleep(100)) file = readdirSync(downloads).find((f) => f.endsWith('.json'));
  assert.ok(file, 'the backup was downloaded');
  await sleep(200);
  const backup = JSON.parse(readFileSync(join(downloads, file), 'utf8'));
  return Object.fromEntries(backup.words.filter((w) => w.language === 'es').map((w) => [w.word, { level: w.level, changed: w.changed }]));
}

const lastBackupLine = (page) => page.evaluate(() => document.querySelector('.copies-place .copies-last')?.textContent ?? '');

export async function replaceThenUndoLeavesDatesAndTheCountAsTheyWere(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const files = ctx.tempDir('files');
  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  const now = Date.now();
  // The reader's words, set weeks ago: brought in from a backup, which keeps their dates.
  const mine = [
    { word: 'casa', level: 1, changed: now - 20 * DAY },
    { word: 'perro', level: 2, changed: now - 18 * DAY },
    { word: 'gato', level: 1, changed: now - 15 * DAY },
    { word: 'luna', level: 2, changed: now - 12 * DAY },
    { word: 'sol', level: 1, changed: now - 10 * DAY },
  ];
  await openCopies(page);
  const added = await addFromCopy(page, backupFile(files, 'mine.json', now - 9 * DAY, mine));
  assert.match(added, /^Added from the backup: 5 words in 1 language\./, `added: "${added}"`);
  const before = await backUp(page, downloads);
  assert.deepEqual(before, Object.fromEntries(mine.map(({ word, level, changed }) => [word, { level, changed }])), 'the first backup holds the words with their own dates');
  await page.waitFor(() => document.querySelector('.copies-place .copies-last')?.textContent.includes('No word levels have changed since then.'), { message: 'no words changed since the backup' });

  // An older backup: other levels for three of them, without two, and one word more.
  const old = [
    { word: 'casa', level: 2, changed: now - 40 * DAY },
    { word: 'perro', level: 1, changed: now - 40 * DAY },
    { word: 'gato', level: 2, changed: now - 40 * DAY },
    { word: 'mesa', level: 1, changed: now - 40 * DAY },
  ];
  await page.setInputFiles('.copies-place .backup-open-input', [backupFile(files, 'old.json', now - 35 * DAY, old)]);
  await page.clickButton('Replace my words with this backup…', { within: '.copies-place', reveal: true });
  await page.clickButton('Replace with ', { within: '.copies-place', partial: true, reveal: true });
  await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent.includes('now match the backup'), { message: 'the words replaced' });
  await page.waitFor(() => /^Your last backup was on .*\. Since then, 6 words have changed\.$/.test(document.querySelector('.copies-place .copies-last')?.textContent ?? ''), {
    message: 'six words differ from the backup after Replace',
  });

  // Undo, from Recent changes.
  await page.clickButton('Undo', { within: '.copies-change', reveal: true });
  await page.clickButton('Undo 6', { within: '.copies-change', reveal: true });
  await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent.includes('Undid the change to 6 words'), { message: 'the change undone' });
  await page.waitFor(() => document.querySelector('.copies-place .copies-last')?.textContent.includes('No word levels have changed since then.'), {
    message: `no words changed since the backup after Undo (says "${await lastBackupLine(page)}")`,
  });

  // The next backup holds every word as the first did: levels and dates.
  const after = await backUp(page, downloads);
  assert.deepEqual(after, before, 'after Replace and Undo, the backup holds the same levels and dates');
}
