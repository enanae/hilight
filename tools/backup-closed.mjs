#!/usr/bin/env node
/**
 * HiLight closed while a big backup is being added, in Safari's engine: at the next start the rest is added, and WebKit
 * stays within the memory limit. e2e/restore-stopped.e2e.mjs closes Chrome at each part of a backup; here the page is
 * closed at several moments, as a reader closes it, with the 30,000 words of webkit-memory.mjs. Each start is a browser
 * of its own on the same stored data, as on an iPhone, so that memory left from the time before is not counted.
 *
 *   node tools/backup-closed.mjs --app http://127.0.0.1:4173/hilight/ --words 30000 --backup-budget 450
 *
 * Fails (exit 1) when a part of the backup is missing after the next start, or when WebKit holds more than
 * --backup-budget MB above the start page while the rest is added. --engine chromium tries the check without WebKit,
 * and without the memory. Run on pull requests by .github/workflows/speed-budget.yml.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from '../e2e/fixtures/long-books.mjs';
import { memoryLimit } from './memory-limit.mjs';
import { webkitMb } from './webkit-mb.mjs';

const playwright = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://127.0.0.1:4173/hilight/');
const budget = args.includes('--backup-budget') ? Number(value('--backup-budget')) : null;

/** When HiLight is closed, as parts of the time that the whole backup takes. */
const CLOSED_AT = [0.15, 0.4, 0.6, 0.75, 0.9];
const REST_ADDED = 'The rest has now been added.';
const LONGEST_MS = 300_000;

const messageShown = (page, said) => page.waitForFunction((text) => document.body.innerText.includes(text), said, { timeout: LONGEST_MS });
/** Whether a backup is kept that is not all added, read from a page beside the app, before the app starts. */
async function underWay(browser) {
  const page = await browser.newPage();
  const beside = new URL('/beside-the-app', app).href;
  await page.route(beside, (route) => route.fulfill({ contentType: 'text/html', body: '<title>beside the app</title>' }));
  await page.goto(beside);
  const kept = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('hilight-backup-under-way');
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => resolve(false);
        request.onsuccess = () => {
          const counted = request.result.transaction('backup').objectStore('backup').count();
          counted.onsuccess = () => {
            request.result.close();
            resolve(counted.result > 0);
          };
        };
      }),
  );
  await page.close();
  return kept;
}

/** Start the browser on what is stored in `device`, a folder. */
const startBrowser = (device) => playwright[value('--engine', 'webkit')].launchPersistentContext(device, { viewport: { width: 393, height: 852 } });
const newDevice = () => mkdtempSync(join(tmpdir(), 'hilight-device-'));

async function openApp(browser) {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.log('page error:', error.message));
  await page.goto(app, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  return page;
}

async function startPage(browser) {
  const page = await openApp(browser);
  await page.locator('.start-back .backup-open-input').waitFor({ state: 'attached', timeout: 120_000 });
  // Drawn and settled, so that the memory above it is the backup's.
  await sleep(3000);
  return page;
}

/** Choose the backup and press Add. */
async function addBackup(page, file) {
  await page.locator('.start-back .backup-open-input').setInputFiles(file);
  await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((button) => button.click(), null, { timeout: 120_000 });
}

/** How many rows of each kind the device holds. */
const rows = (page) =>
  page.evaluate(async () => {
    const count = (name, store) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        // Never opened by the app: nothing is there, and no empty database is left behind.
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => resolve(0);
        request.onsuccess = () => {
          const counted = request.result.transaction(store).objectStore(store).count();
          counted.onsuccess = () => {
            request.result.close();
            resolve(counted.result);
          };
          counted.onerror = () => reject(counted.error);
        };
      });
    return { words: await count('hilight-vocab', 'words'), phrases: await count('hilight-phrases', 'phrases'), notes: await count('hilight-notes', 'notes'), practice: await count('hilight-practice', 'words'), places: localStorage.getItem('hilight-book-positions') };
  });

/** The most memory WebKit holds until `done`, stopping the check when that is over the limit. */
async function mostUntil(done, start) {
  const stopOver = memoryLimit({ from: start, allowed: budget, above: 'the start page', setting: '--backup-budget' });
  let most = start;
  for (let over = false; !over; ) {
    over = await Promise.race([done.then(() => true), sleep(500).then(() => false)]);
    const now = webkitMb().all;
    most = Math.max(most, now);
    stopOver(now, 'adding the rest of the backup');
  }
  return most;
}

/** What the device holds after the whole backup, how long adding it takes, and what WebKit holds on the start page before. */
async function addedWhole(file) {
  const browser = await startBrowser(newDevice());
  try {
    const page = await startPage(browser);
    const start = webkitMb().all;
    await addBackup(page, file);
    const began = Date.now();
    await messageShown(page, 'Added from the backup');
    return { start, took: Date.now() - began, held: await rows(page) };
  } finally {
    await browser.close();
  }
}

/** Closed after `ms`: whether anything was left to add, and what the device holds after the next start. */
async function closedAfter(file, ms, start) {
  const device = newDevice();
  const closed = await startBrowser(device);
  try {
    await addBackup(await startPage(closed), file);
    await sleep(ms);
  } finally {
    await closed.close();
  }
  const browser = await startBrowser(device);
  try {
    const left = await underWay(browser);
    const next = await openApp(browser);
    const done = left ? messageShown(next, REST_ADDED) : next.locator('.start-back .backup-open-input, .start-books').first().waitFor({ state: 'attached', timeout: LONGEST_MS });
    const most = await mostUntil(done, start);
    return { left, most, held: await rows(next) };
  } finally {
    await browser.close();
  }
}

/** The backup with what is added after the words: a practice record for every third word, and a note for every tenth. */
function withRecords(backup) {
  const updated = new Date().toISOString();
  const everyNth = (n) => backup.words.filter((_, i) => i % n === 0);
  const notes = everyNth(10).map(({ language, word }) => ({ language, word, text: `Seen beside ${word}.`, updated }));
  const practice = { es: Object.fromEntries(everyNth(3).map(({ word }) => [word, { box: 1, due: Date.now() }])) };
  return { ...backup, notes, practice };
}

async function main() {
  const backup = withRecords(longBookReader('es', { words: Number(value('--words', '30000')) }).backup);
  const file = join(mkdtempSync(join(tmpdir(), 'hilight-closed-')), 'backup.json');
  writeFileSync(file, JSON.stringify(backup));
  const whole = await addedWhole(file);
  console.log(`The whole backup took ${whole.took} ms: ${JSON.stringify(whole.held)}`);
  let wentOn = 0;
  for (const part of CLOSED_AT) {
    const ms = Math.round(whole.took * part);
    const { left, most, held } = await closedAfter(file, ms, whole.start);
    if (left) wentOn += 1;
    console.log(`Closed after ${ms} ms, ${left ? 'the rest added at the next start' : 'nothing was left to add'}: ${JSON.stringify(held)}, WebKit held at most ${most} MB, ${most - whole.start} MB above the start page`);
    // Closed before the reader's press was taken, nothing of the backup is there, and nothing was begun.
    const complete = JSON.stringify(held) === JSON.stringify(whole.held);
    if (!complete && (left || held.words > 0)) throw new Error(`Closed after ${ms} ms, part of the backup is missing: ${JSON.stringify(held)}, not ${JSON.stringify(whole.held)}`);
  }
  if (wentOn === 0) throw new Error('HiLight was never closed while the backup was being added: the check tried nothing.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
