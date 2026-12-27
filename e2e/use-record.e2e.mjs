/**
 * The use record (src/app/use-record.ts): off until the switch on Settings'
 * Data page is turned on, then counts what is done (kept on the device, not
 * shown in Settings: settings hold choices only), and can be deleted. Phone
 * size with touch.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const storedRecord = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-use-record') ?? 'null'));

const openSettings = (page) => openSettingsAt(page, 'privacy');

async function closeSettings(page) {
  await page.escapeOut({ message: 'Settings closed' });
}

const scrollToButton = (page, name) =>
  page.evaluate((n) => [...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === n)?.scrollIntoView({ block: 'center' }), name);

/** Today's counts in the stored record. */
const todaysCounts = async (page) => {
  const record = await storedRecord(page);
  const days = Object.keys(record?.days ?? {}).sort();
  return days.length ? record.days[days.at(-1)] : {};
};

/** Today's counts, once they are stored: a few seconds after what was done. */
async function countsKept(page) {
  for (const deadline = Date.now() + 10_000; Date.now() < deadline; await sleep(200)) {
    const counts = await todaysCounts(page);
    if (Object.keys(counts).length > 0) return counts;
  }
  return {};
}

export async function recordIsOffThenCountsThenDeletes(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);

  // Off: an action leaves nothing behind.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('Close', { within: '#toc-panel', partial: true }).catch(() => page.key('Escape'));
  await page.settled({ atLeast: 300 });
  assert.equal((await storedRecord(page))?.days ?? null, null, 'nothing is kept while the switch is off');

  // Turn it on.
  await openSettings(page);
  const rect = await page.waitFor(
    () => {
      const input = [...document.querySelectorAll('.modal input.tick-box')].find((i) => i.closest('.book-switch')?.textContent.includes('Keep usage statistics'));
      if (!input) return null;
      input.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(input);
    },
    { message: 'the Use record switch' },
  );
  await page.click(rect.x, rect.y);
  assert.equal((await storedRecord(page)).on, true, 'the switch is stored');
  await closeSettings(page);

  // Do a few things: a tap on a word (its level changes), a long press (its definition opens), the contents panel.
  const word = await page.evaluate(() => {
    const span = window.__e2e.firstVisible();
    return span ? window.__e2e.rect(span) : null;
  });
  assert.ok(word, 'a word on the page');
  await page.click(word.x, word.y);
  await page.settled();
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition' });
  await page.tapOutsidePopup();
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.key('Escape');
  await page.settled();

  const counts = await countsKept(page);
  assert.ok(Object.values(counts).some((n) => n >= 1), `what was done is counted: ${JSON.stringify(counts)}`);
  for (const [key, n] of Object.entries(counts)) assert.ok(typeof key === 'string' && Number.isInteger(n), 'only counts are kept');
  await openSettings(page);

  // Delete, with one confirmation.
  await scrollToButton(page, 'Delete the statistics');
  await page.clickButton('Delete the statistics');
  await page.waitFor(() => /Delete all your usage statistics/.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the question' });
  assert.ok(Object.keys((await storedRecord(page)).days).length > 0, 'nothing is deleted before the answer');
  await scrollToButton(page, 'Delete');
  await page.waitFor(() => document.querySelector('.try-actions .btn-danger:not([aria-disabled])') !== null, { message: 'Delete takes a press' });
  await page.clickButton('Delete', { within: '.modal' });
  await page.waitFor(() => !/Delete all your usage statistics/.test(document.querySelector('.modal')?.textContent ?? ''), { message: 'the question answered' });
  assert.deepEqual((await storedRecord(page)).days, {}, 'the record is empty');
  assert.equal((await storedRecord(page)).on, true, 'the switch stays on');
}
