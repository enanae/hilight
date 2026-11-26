/** What survives a reload, a backup round trip, and a reload with no network (phone size). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

async function openSpanish(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

async function marginTap(page, side) {
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  await page.click(side === 'right' ? box.right - 4 : box.left + 4, box.top + box.height / 2);
}

export const knownDefects = {};

export async function reloadRestoresBookPlaceAndWords(ctx) {
  const page = await openSpanish(ctx);
  // Into the second file, then two screens down.
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.clickButton('El puente', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#cap2') && !window.__e2e.busy(), { message: 'chapter 2 shown' });
  for (let i = 0; i < 2; i++) {
    const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
    await marginTap(page, 'right');
    await page.waitFor((b) => window.__e2e.scroller().scrollTop > b, { message: 'paged forward' }, before);
  }
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { ...h.rect(span), word: span.dataset.word };
  });
  await page.click(word.x, word.y);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  const before = await page.evaluate(() => ({ scrollTop: window.__e2e.scroller().scrollTop, first: window.__e2e.firstVisible().textContent }));
  // The level is written to IndexedDB in the background; a moment for it, as a reader would take.
  await sleep(300);

  await page.reload();
  await page.waitForBook();
  const after = await page.evaluate((w) => ({
    chapter2: window.__e2e.root().querySelector('#cap2') !== null,
    scrollTop: window.__e2e.scroller().scrollTop,
    levels: window.__e2e.levelsOf(w),
  }), word.word);
  assert.ok(after.chapter2, 'the second file is shown again');
  assert.ok(Math.abs(after.scrollTop - before.scrollTop) < 30, `the scroll position is kept (${Math.round(before.scrollTop)} before, ${Math.round(after.scrollTop)} after)`);
  assert.ok(after.levels.length > 0 && after.levels.every((l) => l === '1'), `"${word.word}" is still learning (${after.levels})`);
}

export async function backupAndImport(ctx) {
  const page = await openSpanish(ctx);
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '1'), { message: '"casa" learning' });

  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  // Back up and Import are in the panel's More menu.
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.clickButton('Back up', { within: '#vocab-panel', partial: true });
  let file = null;
  for (const deadline = Date.now() + 10_000; !file && Date.now() < deadline; await sleep(100)) {
    file = readdirSync(downloads).find((f) => f.endsWith('.json'));
  }
  assert.ok(file, `a .json download (folder holds: ${readdirSync(downloads).join(', ') || 'nothing'})`);
  assert.match(file, /^hilight-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(readFileSync(join(downloads, file), 'utf8'));
  const text = JSON.stringify(backup);
  assert.ok(text.includes('"casa"'), 'the backup holds "casa"');

  // Everything the app stored is cleared; the book is opened again and the backup imported.
  await page.clearStorage();
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen after clearing storage' });
  await page.openBook(ctx.books.spanish);
  assert.deepEqual([...new Set(await page.evaluate(() => window.__e2e.levelsOf('casa')))], ['0'], 'after clearing, "casa" is unknown');
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.waitFor(() => window.__e2e.button('Import', '#vocab-panel', true), { message: 'the Import button' });
  await page.setInputFiles('#vocab-panel input[type="file"]', [join(downloads, file)]);
  const notice = await page.waitFor(() => document.querySelector('.notice-toast, .error-toast')?.textContent ?? null, { message: 'a notice after importing' });
  assert.doesNotMatch(notice, /could not|not a backup/i, `the import succeeded: "${notice}"`);
  await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '1'), { message: `"casa" learning again after the import (notice: ${notice})` });
}

export async function offlineReload(ctx) {
  const page = await openSpanish(ctx);
  // The service worker installs its files and takes control of the page.
  await page.waitFor(() => navigator.serviceWorker?.controller !== null && navigator.serviceWorker?.controller !== undefined, {
    timeout: 15_000,
    message: 'the service worker controls the page',
  });
  await page.setOffline(true);
  await ctx.server.stop();
  await page.reload();
  await page.waitForBook();
  const shown = await page.evaluate(() => ({
    toolbar: window.__e2e.button('Contents', '.reader-toolbar') !== null,
    text: window.__e2e.content().textContent.includes('Marta vivía'),
  }));
  assert.ok(shown.toolbar, 'the app is shown');
  assert.ok(shown.text, 'the book is shown');
  await page.setOffline(false);
}
