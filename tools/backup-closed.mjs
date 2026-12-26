#!/usr/bin/env node
/**
 * HiLight closed while a big backup is being added, in Safari's engine: at the next start the rest is added, and WebKit
 * stays within the memory limit. e2e/restore-stopped.e2e.mjs closes Chrome at each part of a backup; here the page is
 * closed at several moments, as a reader closes it, with the 30,000 words of webkit-memory.mjs.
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

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://127.0.0.1:4173/hilight/');
const budget = args.includes('--backup-budget') ? Number(value('--backup-budget')) : null;

/** When HiLight is closed, as parts of the time that the whole backup takes. */
const CLOSED_AT = [0.15, 0.4, 0.6, 0.75, 0.9];
const REST_ADDED = 'The rest has now been added.';
const LONGEST_MS = 300_000;

const messageShown = (page, said) => page.waitForFunction((text) => document.body.innerText.includes(text), said, { timeout: LONGEST_MS });
const underWay = (page) => page.evaluate(() => localStorage.getItem('hilight-backup-under-way') !== null);

async function openApp(context) {
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log('page error:', error.message));
  await page.goto(app, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  return page;
}

async function startPage(context) {
  const page = await openApp(context);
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

/** What the device holds after the whole backup, and how long adding it takes. */
async function addedWhole(browser, file) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await startPage(context);
  const start = webkitMb().all;
  await addBackup(page, file);
  const began = Date.now();
  await messageShown(page, 'Added from the backup');
  const took = Date.now() - began;
  const held = await rows(page);
  await context.close();
  return { start, took, held };
}

/** Closed after `ms`: whether anything was left to add, and what the device holds after the next start. */
async function closedAfter(browser, file, ms, start) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await startPage(context);
  await addBackup(page, file);
  await sleep(ms);
  await page.close();
  const next = await openApp(context);
  const left = await underWay(next);
  const done = left ? messageShown(next, REST_ADDED) : next.locator('.start-back .backup-open-input, .start-books').first().waitFor({ state: 'attached', timeout: LONGEST_MS });
  const most = await mostUntil(done, start);
  const held = await rows(next);
  await context.close();
  return { left, most, held };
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
  const browser = await createRequire(import.meta.url)('playwright')[value('--engine', 'webkit')].launch();
  try {
    const whole = await addedWhole(browser, file);
    console.log(`The whole backup took ${whole.took} ms: ${JSON.stringify(whole.held)}`);
    let wentOn = 0;
    for (const part of CLOSED_AT) {
      const ms = Math.round(whole.took * part);
      const { left, most, held } = await closedAfter(browser, file, ms, whole.start);
      if (left) wentOn += 1;
      console.log(`Closed after ${ms} ms, ${left ? 'the rest added at the next start' : 'nothing was left to add'}: ${JSON.stringify(held)}, WebKit held at most ${most} MB`);
      // Closed before the reader's press was taken, nothing of the backup is there, and nothing was begun.
      const complete = JSON.stringify(held) === JSON.stringify(whole.held);
      if (!complete && (left || held.words > 0)) throw new Error(`Closed after ${ms} ms, part of the backup is missing: ${JSON.stringify(held)}, not ${JSON.stringify(whole.held)}`);
    }
    if (wentOn === 0) throw new Error('HiLight was never closed while the backup was being added: the check tried nothing.');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
