/** Probe (rare paths): odd backup files, restoring twice, restoring onto words, and reloads in the middle of things. Prints PROBE lines. */
export const onlyWhenNamed = true;
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, settle } from './lib/full-reader.mjs';

const log = (...a) => console.log('PROBE', ...a);
const seen = (page) =>
  page.evaluate(() => ({
    modal: document.querySelector('.modal')?.innerText.replace(/\s+/g, ' ').slice(0, 400) ?? null,
    msg: [...document.querySelectorAll('.data-row-message, .error-toast, .app > .toast-area > *, [role="alert"], [role="status"]')].map((e) => e.textContent.trim()).filter(Boolean),
    start: !!document.querySelector('#upload-area:not(.hidden)'),
  }));

export async function oddBackupsOnTheStartScreen(ctx) {
  const dir = ctx.tempDir();
  const full = JSON.parse(readFileSync(ctx.books.fullProfile, 'utf8'));
  const { check, ...unsealed } = full;
  const files = {
    'empty.json': '',
    'space.json': '   \n',
    'object.json': '{}',
    'array.json': '[]',
    'bare.json': JSON.stringify({ app: 'hilight', backup: 1 }),
    'newer.json': JSON.stringify({ app: 'hilight', backup: 2, words: [] }),
    'string-backup.json': JSON.stringify({ app: 'hilight', backup: '1', words: [] }),
    'words-not-array.json': JSON.stringify({ app: 'hilight', backup: 1, words: { a: 1 } }),
    'junk-rows.json': JSON.stringify({ app: 'hilight', backup: 1, words: [null, 5, 'x', { word: 1 }, { language: 'xx', word: 'a', level: 9 }] }),
    'cut.json': JSON.stringify(full).slice(0, 50000),
    'unsealed-old.json': JSON.stringify(unsealed),
    'one-word-list.json': JSON.stringify([{ language: 'es', word: 'casa', level: 2 }]),
    'big-level.json': JSON.stringify([{ language: 'es', word: 'casa', level: 99 }]),
    'null.json': 'null',
    'bom.json': '﻿' + JSON.stringify([{ language: 'es', word: 'perro', level: 2 }]),
  };
  const freshPage = async () => {
    const fresh = await ctx.newPage({ width: 375, height: 812 });
    await fresh.goto(ctx.appUrl);
    return fresh;
  };
  let page = await freshPage();
  const only = process.env.PROBE_ONLY?.split(',');
  for (const [name, body] of Object.entries(files)) {
    if (only && !only.includes(name)) continue;
    const path = join(dir, name);
    writeFileSync(path, body);
    // Restore from backup is on a new reader's start page only (PR 605): after a backup that did restore, the next
    // file goes to a new reader's page.
    if (!(await page.evaluate(() => !!document.querySelector('.start-back .backup-open-input')))) {
      await page.close();
      page = await freshPage();
    }
    await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore on the start screen' });
    await page.setInputFiles('.start-back .backup-open-input', [path]);
    await sleep(1500);
    const s = await seen(page);
    log(name, JSON.stringify(s));
    const add = await page.evaluate(() => !!window.__e2e.button('Add from this backup'));
    if (add) {
      await page.clickButton('Add from this backup', { reveal: true });
      await sleep(2500);
      log(name, 'after Add', JSON.stringify(await seen(page)));
    }
    await page.escapeOut().catch(() => {});
    await page.key('Escape');
    await sleep(300);
  }
}

export async function restoreTheSameBackupTwiceAndReload(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  const before = await page.evaluate(() => indexedDB.databases());
  log('dbs', JSON.stringify(before));
  // Restore the same backup again from Vocabulary's Backup place.
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const buttons = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()).filter(Boolean).slice(0, 40));
  log('vocab buttons', JSON.stringify(buttons));
}
