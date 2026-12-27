/**
 * How far the reader is with Practice today (27 Dec 2026): a ticked page of a calendar and "Done for today" at the end of
 * Practice, on Home and when Practice is opened again; and, while words still wait, what was practised and which come next.
 */
import assert from 'node:assert/strict';
import { LAPTOP, PHONE, openFullReader, openPlace } from './lib/full-reader.mjs';
import { answerToTheEnd } from './lib/practice-session.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};
export const timeouts = { phoneSaysWhichWordsComeNext: 240_000 };

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${process.env.E2E_THEME ?? 'light'}-${name}.png`) : null);
const START = '.practice-content:is([open], .practice-column) .practice-make';
const PRACTICE_ROW = '#upload-area .start-group-card[aria-label="Your words"]';

/** A book with four of its words marked, in the colours of E2E_THEME. */
async function openWithWords(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río', 'era']) await page.markWord(word);
  await page.escapeOut();
  return page;
}

async function openStart(page) {
  await page.openPlace('Practice');
  await page.waitFor((start) => document.querySelector(start), { message: "Practice's start" }, START);
  await page.settled({ atLeast: 400 });
}

const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('.practice-actions > button:not(.practice-prev)')].map((b) => ({ text: b.textContent.trim(), main: b.classList.contains('btn-primary') })));

async function doneForToday(ctx, size, name) {
  const page = await openWithWords(ctx, size);
  await openStart(page);
  await shot(page, `${name}-1-start`);
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await answerToTheEnd(page);
  await page.settled({ atLeast: 1200 });
  await shot(page, `${name}-2-end`);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-done')?.innerText.replace(/\s+/gu, ' ')), 'Today Done for today');
  assert.deepEqual(await buttons(page), [{ text: 'Continue reading', main: true }]);
  await page.clickButton('Continue reading', { within: '.practice' });
  await page.waitFor(() => !document.querySelector('.practice'), { message: 'back at the book' });

  await openStart(page);
  await shot(page, `${name}-4-again`);
  assert.ok(await page.evaluate(() => document.querySelector('.practice-done')), 'opened again, Practice says that today is done');
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.practice').textContent), /Words due today/);
  assert.equal((await buttons(page))[0].text, 'Continue reading');

  await page.escapeOut();
  await page.key('h');
  await page.waitFor((row) => document.querySelector(row)?.textContent.includes('Done for today'), { message: 'Home says that today is done' }, PRACTICE_ROW);
  await page.settled({ atLeast: 400 });
  await shot(page, `${name}-3-home`);
  // From Home, Continue reading opens the book again.
  await page.clickButton('Practice', { within: '#upload-area', partial: true });
  await page.waitFor((start) => document.querySelector(start), { message: "Practice's start over Home" }, START);
  await page.clickButton('Continue reading', { within: '.practice' });
  await page.waitForBook({ timeout: 15_000 });
  assert.equal(await page.evaluate(() => document.querySelector('.practice')), null, 'Practice is closed');
  await page.close();
}

export async function phoneDoneForToday(ctx) {
  await doneForToday(ctx, PHONE, 'phone');
}

export async function laptopDoneForToday(ctx) {
  await doneForToday(ctx, LAPTOP, 'laptop');
}

/** Many words are due: no tick after a round. Choosing how many shows as many of the warm-up's words, under a still finger. */
export async function phoneSaysWhichWordsComeNext(ctx) {
  const page = await openFullReader(ctx, PHONE);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
    await page.waitForBook({ timeout: 30_000 });
  }
  await openPlace(page, 'Practice', START);
  await shot(page, 'phone-many-1-start');
  const sizeAt = (size) =>
    page.evaluate((text) => {
      const cell = [...document.querySelectorAll('.practice-size button')].find((b) => b.textContent.trim() === text);
      const { left, top, width, height } = cell.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    }, size);
  const shown = () => page.evaluate(() => document.querySelectorAll('.practice-source')[0].querySelectorAll('.practice-source-sample').length);
  assert.equal(await shown(), 5);
  for (const [size, words] of [['12', 12], ['20', 12], ['5', 5]]) {
    const before = await sizeAt(size);
    await page.click(before.x, before.y);
    await page.settled({ atLeast: 300 });
    if (size !== '5') await shot(page, `phone-many-size-${size}`);
    const after = await sizeAt(size);
    assert.ok(Math.abs(after.y - before.y) <= 1, `${size} stays under the finger (${before.y} -> ${after.y})`);
    assert.equal(await shown(), words, `the words of a warm-up of ${size}`);
  }
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await answerToTheEnd(page);
  await page.settled({ atLeast: 1200 });
  await shot(page, 'phone-many-2-end');
  assert.match(await page.evaluate(() => document.querySelector('.practice-end-title').textContent), /practised today$/);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-done')), null, 'no tick while words wait');
  const [main, more] = await buttons(page);
  assert.deepEqual(main, { text: 'Continue reading', main: true });
  assert.match(more.text, /^Practise 5 more/);
  await page.clickButton('Close', { within: '.practice-content' });
  await page.key('h');
  await page.waitFor((row) => /Review \d+ other words/.test(document.querySelector(row)?.textContent ?? ''), { message: 'Home offers other words' }, PRACTICE_ROW);
  await page.settled({ atLeast: 400 });
  await shot(page, 'phone-many-3-home');
  await page.close();
}
