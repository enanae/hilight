#!/usr/bin/env node
/**
 * Gives a simulated reader months of use before they start (round R20, life over time): opens the app on that
 * reader's device at that date, opens one of their books, opens their backup file in Settings > Data as a reader
 * would, and saves the browser's state (localStorage and IndexedDB) for simulated-reader-setups.mjs --storage.
 *
 *   node e2e/seed-reader-state.mjs --app http://127.0.0.1:4173/hilight/ --backup <file.json> --book <file.epub>
 *     --setup android --language es --theme light --date 2026-12-07T19:00:00Z --out <state.json>
 */
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const { devices } = playwright;

const SETUPS = {
  'iphone-15': { device: 'iPhone 15' },
  'iphone-home-screen': { device: 'iPhone 15', viewport: { width: 393, height: 852 } },
  'ipad-portrait': { device: 'iPad (gen 11)' },
  'ipad-home-screen': { device: 'iPad (gen 11)' },
  android: { device: 'Pixel 7' },
  'laptop-chrome': { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
};

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const opts = { app: value('--app'), backup: value('--backup'), book: value('--book'), setup: value('--setup', 'iphone-15'), language: value('--language', 'es'), theme: value('--theme', 'light'), date: value('--date'), out: value('--out') };

const { device, ...custom } = SETUPS[opts.setup];
const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ ...(device ? { ...devices[device], ...custom } : custom), deviceScaleFactor: 1, locale: 'en-GB', colorScheme: opts.theme === 'dark' ? 'dark' : 'light', extraHTTPHeaders: { 'Accept-Language': `en-GB,${opts.language};q=0.9` } });
await ctx.addInitScript((language) => Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', language] }), opts.language);
await ctx.route('**/*', (route) => (new URL(route.request().url()).origin === new URL(opts.app).origin || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort('blockedbyclient')));
if (opts.date) await ctx.clock.install({ time: new Date(opts.date) });
const page = await ctx.newPage();
const button = (name, within) => page.locator(within).getByRole('button', { name, exact: true }).first();

await page.goto(opts.app, { waitUntil: 'load' });
await page.setInputFiles('input[type="file"][accept*=".epub"]', [opts.book]);
await page.waitForSelector('#footline', { timeout: 20_000 });
await sleep(1500);
// Whatever the first visit puts over the book (a question, a tip) is left alone: Menu is in the bottom bar.
// Menu in today's bottom bar; Desk in builds before 4 Dec (the updater's older version).
const menu = page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first();
await menu.click();
await button('Settings', '#desk').click();
await page.waitForSelector('.modal .book-tabs');
await page.locator('.book-tabs').getByRole('tab', { name: /Data/ }).first().click().catch(async () => button('Data', '.book-tabs').click());
// Today a button there opens Copies of your words, which shows what the copy would do first (KW3, KW5);
// older builds have Open a backup on the Data page itself.
const copies = page.locator('.modal').getByRole('button', { name: 'Copies of your words' });
if (await copies.count()) {
  await copies.first().click();
  await page.waitForSelector('.copies-place .backup-open-input', { state: 'attached' });
}
await page.waitForSelector('.backup-open-input', { state: 'attached' });
await page.setInputFiles('.backup-open-input', [opts.backup]);
const add = page.getByRole('button', { name: 'Add from this copy' });
await add.waitFor({ timeout: 5_000 }).then(() => add.click()).catch(() => {});
// Said under the buttons today; in a toast in older builds.
const said = await page.waitForFunction(() => document.querySelector('.modal .data-row-message, .copies-place .data-row-message')?.textContent || document.body.innerText.match(/(Restored|Added from the copy|Imported)[^\n]*/)?.[0] || null, null, { timeout: 30_000 });
console.log('restore said:', await said.jsonValue());
await sleep(1000);
await page.reload({ waitUntil: 'load' });
await sleep(3000);
await ctx.storageState({ path: opts.out, indexedDB: true });
console.log('saved', opts.out);
await browser.close();
