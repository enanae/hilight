/**
 * Backups with odd values in their fields (red-team crash list, 21 Dec 2026): an old file, one edited by hand, or one a
 * sync service changed. After restoring one, the book opens, a word's panel and every place of the menu open, and the
 * same after a reload, with no part of the screen stopped and no error. The values are swapped by a fixed seed
 * (e2e/fixtures/odd-backups.mjs), so a failing file can be made again. tests/backup-odd-fields.test.ts restores many
 * more of them without a browser.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { asFileText, oddBackup, oddSettings, ODD_VALUES } from './fixtures/odd-backups.mjs';
import { closeAll, PHONE, PLACES, settle } from './lib/full-reader.mjs';

/** Each file is restored on a new page and every screen walked twice: about a minute a file. */
export const timeouts = { oddValuesAnywhereLeaveEveryScreenWorking: 300_000, oddSettingsLeaveEveryScreenWorking: 360_000 };

const PART_FAILED = 'Part of the screen stopped working';

/** The setting names a backup holds, from a backup the app made (the full reader's file holds only a few). */
const SETTING_NAMES = (() => {
  const source = readFileSync(new URL('../src/app/backup.ts', import.meta.url), 'utf8');
  const list = source.slice(source.indexOf('const SETTINGS: Setting[] = ['), source.indexOf('\n];', source.indexOf('const SETTINGS: Setting[] = [')));
  return [...list.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
})();

/** What went wrong on the page, as the reader would see it. */
const stopped = (page) =>
  page.evaluate((text) => ({
    stopped: [...document.querySelectorAll('.error-toast, .app > .toast-area > *, [role="alert"]')].some((e) => e.textContent.includes(text)),
    ran: window.__oddRan === 1,
  }), PART_FAILED);

/** Restore the file on a new reader's start page; Add when it asks. The answer is a message either way. */
async function restore(page, path) {
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [path]);
  await page.waitFor(
    () => window.__e2e.button('Add from this backup') || document.querySelector('.data-row-message')?.textContent || document.querySelector('.error-toast')?.textContent || null,
    { timeout: 30_000, message: 'the backup read' },
  );
  if (await page.evaluate(() => !!window.__e2e.button('Add from this backup'))) {
    await page.clickButton('Add from this backup', { reveal: true, timeout: 15_000 });
    await page.waitFor(() => document.querySelector('.data-row-message')?.textContent || document.querySelector('.error-toast')?.textContent || null, { timeout: 60_000, message: 'the backup added' });
  }
  await page.escapeOut({ message: 'Backups closed' });
}

/** Open the reader's book, as restored, or the book's file when the restore did not put it on the shelf. */
async function openTheBook(ctx, page) {
  if (await page.evaluate(() => !!window.__e2e.button('Continue reading'))) await page.clickButton('Continue reading', { timeout: 10_000 });
  else await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.fullBook]);
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
}

/** A word's panel, Next word twice, then every place of the menu, opened and closed. */
async function useEverything(page, problems, when) {
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup(), { message: `${when}: a word's panel`, timeout: 10_000 }).catch(() => problems.push(`${when}: no word's panel`));
  for (let i = 0; i < 2; i++) {
    await page.key('ArrowRight');
    await settle(page, 300);
  }
  await closeAll(page);
  for (const [name, selector] of PLACES) {
    await page.openPlace(name);
    const open = await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 15_000 }, selector).catch(() => null);
    if (!open) problems.push(`${when}: ${name} did not open`);
    await settle(page, 400);
    await closeAll(page);
  }
  const seen = await stopped(page);
  if (seen.stopped) problems.push(`${when}: "${PART_FAILED}"`);
  if (seen.ran) problems.push(`${when}: markup from the file ran`);
}

async function afterRestoring(ctx, name, backup) {
  const path = join(ctx.tempDir(), `HiLight words, ${name}.json`);
  writeFileSync(path, asFileText(backup));
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await restore(page, path);
  const problems = [];
  await openTheBook(ctx, page);
  await useEverything(page, problems, 'after restoring');
  // What was restored is read again from storage when the page starts.
  await page.reload({ timeout: 30_000 });
  if (await page.evaluate(() => !!window.__e2e.button('Continue reading'))) await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
  await useEverything(page, problems, 'after a reload');
  await page.close();
  assert.deepEqual(problems, [], `${name}: every screen opens`);
}

const good = (ctx) => JSON.parse(readFileSync(ctx.books.fullProfile, 'utf8'));

/** Odd values anywhere in the file (the book's own bytes kept), for two seeds. */
export async function oddValuesAnywhereLeaveEveryScreenWorking(ctx) {
  for (const seed of [1, 23]) await afterRestoring(ctx, `seed ${seed}`, oddBackup(good(ctx), seed));
}

/** Every setting set to one odd value: a huge text, an object that looks like a list, and a number too big for JSON. */
export async function oddSettingsLeaveEveryScreenWorking(ctx) {
  const files = oddSettings(good(ctx), SETTING_NAMES);
  const picked = ['x'.repeat(200_000), { length: 5 }, '__TOO_BIG__'].map((value) => ODD_VALUES.findIndex((v) => JSON.stringify(v) === JSON.stringify(value)));
  for (const i of picked) {
    // The file's own book stays on the shelf: settings alone are odd here.
    await afterRestoring(ctx, `settings ${i}`, { ...files[i], settings: { ...good(ctx).settings, ...files[i].settings } });
  }
}
