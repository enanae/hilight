/**
 * Replace with an older backup, then Undo, then a backup (R22, stefan-1 and stefan-2): every word comes back with its
 * level and the date it had, so the next backup carries no word as today's change, and the count of words changed
 * since the last backup is where it was.
 */
import assert from 'node:assert/strict';
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addFromCopy, openCopies, openSettingsAt } from './lib/settings.mjs';
import { downloadedJson } from './lib/downloads.mjs';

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
  const { contents: backup } = await downloadedJson(downloads);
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
  await page.waitFor(() => document.querySelector('.copies-place .copies-last')?.textContent.includes('All your words, phrases and notes are in it.'), { message: 'no words changed since the backup' });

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
  await page.waitFor(() => document.querySelector('.copies-place .copies-last')?.textContent.includes('All your words, phrases and notes are in it.'), {
    message: `no words changed since the backup after Undo (says "${await lastBackupLine(page)}")`,
  });

  // The next backup holds every word as the first did: levels and dates.
  const after = await backUp(page, downloads);
  assert.deepEqual(after, before, 'after Replace and Undo, the backup holds the same levels and dates');
}

/** `count` made-up Spanish words that start with `start`, set to Learning yesterday. */
function manyWords(start, count) {
  const letter = (n) => String.fromCharCode(97 + n);
  return Array.from({ length: count }, (_, i) => ({ word: `${start}${letter(Math.floor(i / 26))}${letter(i % 26)}`, level: 1, changed: Date.now() - DAY }));
}

/** Whether the middle of the button's lower edge is on screen with nothing over it. */
const buttonInSight = (page, text) =>
  page.evaluate((label) => {
    const button = [...document.querySelectorAll('.copies-undo-question button')].find((b) => b.textContent === label);
    const { left, width, bottom } = button.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, bottom - 2)?.closest('button') === button;
  }, text);

/**
 * Undo asks its question where the reader pressed: under a change's long list of words, out of sight, it was taken for
 * done (25 Dec 2026). So too for a change whose Undo is at the foot of the screen.
 */
export async function undoAsksItsQuestionInSight(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const files = ctx.tempDir('files');
  await openCopies(page);
  await addFromCopy(page, backupFile(files, 'older.json', Date.now(), manyWords('mesa', 30)));
  await addFromCopy(page, backupFile(files, 'newer.json', Date.now(), manyWords('silla', 80)));
  await page.escapeOut();
  await openSettingsAt(page, 'changes');

  await page.clickButton('Show words', { within: '.copies-change', reveal: true });
  await page.waitFor(() => document.querySelector('.copies-change-words'), { message: 'the words shown' });
  await page.clickButton('Undo', { within: '.copies-change:first-child' });
  await page.waitFor(() => document.querySelector('.copies-change:first-child .copies-undo-question'), { message: 'the question of the newer change' });
  await page.settled();
  assert.ok(await buttonInSight(page, 'Undo 80'), 'with the words shown, the answers to the question are on screen');

  await page.evaluate(() => window.__e2e.button('Undo', '.copies-change:last-child').scrollIntoView({ block: 'end' }));
  await page.clickButton('Undo', { within: '.copies-change:last-child' });
  await page.waitFor(() => document.querySelector('.copies-change:last-child .copies-undo-question'), { message: 'the question of the older change' });
  await page.settled();
  assert.ok(await buttonInSight(page, 'Undo 30'), 'pressed at the foot of the screen, the answers to the question are on screen');
}
