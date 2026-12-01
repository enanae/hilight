/**
 * The use record (src/app/use-record.ts): off until the switch in Settings is
 * turned on, then counts what is done, shows the last days as a table, and
 * can be deleted. Phone size with touch.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const storedRecord = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-use-record') ?? 'null'));

async function openSettings(page) {
  await page.clickButton('More', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'the More menu open' });
  await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
  await page.waitFor(() => document.querySelector('.modal .settings-section'), { message: 'Settings open' });
}

async function closeSettings(page) {
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

const scrollToButton = (page, name) =>
  page.evaluate((n) => [...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === n)?.scrollIntoView({ block: 'center' }), name);

/** The rows of the table: label to the counts of the seven days. */
const tableRows = (page) =>
  page.evaluate(() => {
    const table = document.querySelector('.use-record-table');
    if (!table) return null;
    return Object.fromEntries([...table.querySelectorAll('tbody tr')].map((tr) => [tr.querySelector('th').textContent, [...tr.querySelectorAll('td')].map((td) => td.textContent)]));
  });

export async function recordIsOffThenCountsThenDeletes(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);

  // Off: an action leaves nothing behind.
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('Close', { within: '#toc-panel', partial: true }).catch(() => page.key('Escape'));
  await sleep(300);
  assert.equal((await storedRecord(page))?.days ?? null, null, 'nothing is kept while the switch is off');

  // Turn it on.
  await openSettings(page);
  const rect = await page.waitFor(
    () => {
      const section = [...document.querySelectorAll('.settings-section')].find((s) => s.querySelector('h3')?.textContent === 'Use record');
      const input = section?.querySelector('input[role="switch"]');
      if (!input) return null;
      input.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(input);
    },
    { message: 'the Use record switch' },
  );
  await page.click(rect.x, rect.y);
  await page.waitFor(() => document.querySelector('.settings-section input[aria-describedby]')?.checked !== undefined, { message: 'switch settled' });
  assert.equal((await storedRecord(page)).on, true, 'the switch is stored');
  await closeSettings(page);

  // Do a few things: a tap on a word (its level changes), a long press (its definition opens), the contents panel.
  const word = await page.evaluate(() => {
    const span = window.__e2e.firstVisible();
    return span ? window.__e2e.rect(span) : null;
  });
  assert.ok(word, 'a word on the page');
  await page.click(word.x, word.y);
  await sleep(400);
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition' });
  await page.tapOutsidePopup();
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.key('Escape');
  await sleep(300);

  await openSettings(page);
  await page.waitFor(() => document.querySelector('.use-record-table'), { message: 'the table', timeout: 8000 });
  const rows = await tableRows(page);
  const today = (label) => rows[label]?.at(-1);
  assert.ok(Number(today('Definitions opened')) >= 1, `a definition opened is counted: ${JSON.stringify(rows)}`);
  assert.ok(Number(today('Level changed by a tap')) >= 1, `a tap on a word is counted: ${JSON.stringify(rows)}`);
  assert.ok(Number(today('Contents opened')) >= 1, 'the contents panel is counted');
  assert.equal(rows['Practice sessions'], undefined, 'a count of zero has no row');
  const days = await page.evaluate(() => document.querySelectorAll('.use-record-table thead th').length);
  assert.equal(days, 8, 'a label column and seven days');
  await sleep(3500);
  const stored = await storedRecord(page);
  for (const counts of Object.values(stored.days)) for (const [key, n] of Object.entries(counts)) assert.ok(typeof key === 'string' && Number.isInteger(n), 'only counts are kept');

  // Delete, with one confirmation.
  await scrollToButton(page, 'Delete the record');
  await page.clickButton('Delete the record');
  await page.waitFor(() => /Delete every count/.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the question' });
  assert.ok(Object.keys((await storedRecord(page)).days).length > 0, 'nothing is deleted before the answer');
  await scrollToButton(page, 'Delete');
  await page.clickButton('Delete', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.use-record-table') === null, { message: 'the table gone' });
  assert.deepEqual((await storedRecord(page)).days, {}, 'the record is empty');
  assert.equal((await storedRecord(page)).on, true, 'the switch stays on');
}
