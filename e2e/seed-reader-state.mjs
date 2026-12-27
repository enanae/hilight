#!/usr/bin/env node
/**
 * Gives a simulated reader months of use before they start (round R20, life over time): opens the app on that
 * reader's device at that date, opens one of their books, opens their backup file in Settings > Data as a reader
 * would, and saves the browser's state (localStorage and IndexedDB) for simulated-reader.mjs --storage.
 *
 *   node e2e/seed-reader-state.mjs --app http://127.0.0.1:4173/hilight/ --backup <file.json> --book <file.epub>
 *     --setup android --language es --theme light --date 2026-12-07T19:00:00Z --out <state.json>
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { contextOptions, playwright, setupNamed } from './simulated-reader/setups.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const opts = { app: value('--app'), backup: value('--backup'), book: value('--book'), setup: value('--setup', 'iphone-15'), language: value('--language', 'es'), theme: value('--theme', 'light'), date: value('--date'), out: value('--out') };

const browser = await playwright().chromium.launch();
const ctx = await browser.newContext(contextOptions(setupNamed(opts.setup), opts));
await ctx.addInitScript((language) => Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', language] }), opts.language);
await ctx.route('**/*', (route) => (new URL(route.request().url()).origin === new URL(opts.app).origin || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort('blockedbyclient')));
if (opts.date) await ctx.clock.install({ time: new Date(opts.date) });
const page = await ctx.newPage();
const button = (name, within) => page.locator(within).getByRole('button', { name, exact: true }).first();

await page.goto(opts.app, { waitUntil: 'load' });
// Today's start page restores a backup itself (Restore from backup); builds before 8 Dec need a book open first
// and the backup opened from Settings > Data.
const startRestore = page.locator('.start-back .backup-open-input');
if (await startRestore.count().catch(() => 0)) {
  await startRestore.setInputFiles([opts.backup]);
} else {
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [opts.book]);
  await page.waitForSelector('#footline', { timeout: 20_000 });
  await sleep(1500);
  const menu = page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first();
  await menu.click();
  await button('Settings', '#desk').click();
  await page.waitForSelector('.modal .book-tabs');
  await page.locator('.book-tabs').getByRole('tab', { name: /Data/ }).first().click().catch(async () => button('Data', '.book-tabs').click());
  const copies = page.locator('.modal').getByRole('button', { name: 'Backups' });
  if (await copies.count()) {
    await copies.first().click();
    await page.waitForSelector('.copies-place .backup-open-input', { state: 'attached' });
  }
  await page.waitForSelector('.backup-open-input', { state: 'attached' });
  await page.setInputFiles('.backup-open-input', [opts.backup]);
}
const add = page.getByRole('button', { name: 'Add from this backup' });
await add.waitFor({ timeout: 15_000 }).then(() => add.click()).catch(() => {});
// Said under the buttons today; in a toast in older builds.
const said = await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent || document.body.innerText.match(/(Restored|Added from the (copy|backup)|Imported)[^\n]*/)?.[0] || null, null, { timeout: 30_000 });
console.log('restore said:', await said.jsonValue());
await sleep(1000);
await page.reload({ waitUntil: 'load' });
await sleep(3000);
await ctx.storageState({ path: opts.out, indexedDB: true });
console.log('saved', opts.out);
await browser.close();
