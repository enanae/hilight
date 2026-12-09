/**
 * Probe (situation 5): device B read further than the backup from device A says, then restores A's backup.
 * Where is B's place afterwards, and what is the reader told? Prints PROBE lines.
 */
export const onlyWhenNamed = true;
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, settle, READER_CHAPTER } from './lib/full-reader.mjs';
import { openCopies } from './lib/settings.mjs';
import { FULL_CHAPTERS } from './fixtures/full-book.mjs';

const chapterShown = (page) =>
  page.evaluate(async () => {
    const shelf = await new Promise((res) => {
      const r = indexedDB.open('hilight-library');
      r.onsuccess = () => {
        const db = r.result;
        const tx = db.transaction('books', 'readonly');
        const g = tx.objectStore('books').getAll();
        g.onsuccess = () => { res(JSON.stringify(g.result.filter((v) => Array.isArray(v)).flat().map((b) => [b.sectionIndex, Math.round(b.scrollFraction * 100) / 100]))); db.close(); };
      };
      r.onerror = () => res('err');
    });
    const ls = JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]').map((p) => p.sectionIndex);
    const heading = window.__e2e.content()?.querySelector('h1, h2')?.textContent.trim().slice(0, 30);
    return { shelf, positions: ls, heading, foot: document.querySelector('#footline')?.innerText.replace(/\s+/g, ' ').trim() };
  });

export async function olderBackupOnAFurtherDevice(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  const later = FULL_CHAPTERS[12].title;
  for (let i = 0; i < 18; i++) {
    await page.click(365, 450);
    await sleep(250);
    if (await page.evaluate(() => /Next chapter|Continue/.test(document.querySelector('.chapter-end, [class*="chapter-end"]')?.innerText ?? ''))) {
      await page.clickButton('Next chapter', { partial: true }).catch(() => {});
      await sleep(800);
    }
  }
  await sleep(1500);
  if (await page.evaluate(() => !!document.querySelector('#toc-panel.open'))) await page.clickButton('Close', { within: '#footline' }).catch(() => {});
  await settle(page, 1500);
  // B marks a word Known that A has at another level.
  const out = { backupChapter: READER_CHAPTER, bReadTo: later, bFootline: await chapterShown(page) };
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(800);
  // Restore A's (older) backup on B, from Settings > Data > Backups.
  await openCopies(page);
  await page.setInputFiles('.copies-place .backup-open-input', [ctx.books.fullProfile]);
  await page.waitFor(() => window.__e2e.button('Add from this backup') !== null, { timeout: 15_000 });
  out.beforeAdd = await page.evaluate(() => document.querySelector('.copies-place')?.innerText.replace(/\s+/g, ' ').slice(0, 900));
  await page.clickButton('Add from this backup', { within: '.copies-place', reveal: true });
  out.told = await page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.innerText.replace(/\s+/g, ' ') ?? null, { timeout: 30_000 });
  await page.escapeOut();
  await page.clickButton('Continue reading', { timeout: 3_000 }).catch(() => {});
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 1500);
  out.afterFootline = await chapterShown(page);
  // And after a reload.
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 1500);
  out.afterReloadFootline = await chapterShown(page);
  out.shelf = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-positions') ?? 'null'));
  console.log('PROBE', JSON.stringify(out, null, 1));
}
