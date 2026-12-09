/**
 * Controls for one thumb and for low vision (R23): the text size dots are a slider, as they look (leif-4, youssef-18),
 * and the book behind the Text sheet takes each size at once (margit-4); Practice says why its larger numbers are greyed
 * out (margit-9).
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const PHONE = { width: 375, height: 667 };

const bookSize = (page) => page.evaluate(() => getComputedStyle(window.__e2e.words()[0]).fontSize);
const dot = (page, stop) =>
  page.evaluate((s) => {
    const r = document.querySelector(`#text-sheet .size-stops [data-stop="${s}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, stop);
const shownSize = (page) => page.evaluate(() => document.querySelector('#text-sheet .try-value')?.textContent);

export async function textSizeDotsTakeATapAndASlide(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open .size-stops'), { message: 'the Text sheet' });
  const before = await bookSize(page);

  // A tap on a dot takes that size, and the book behind the sheet takes it at once.
  const at24 = await dot(page, 24);
  await page.click(at24.x, at24.y);
  await page.waitFor(() => document.querySelector('#text-sheet .try-value')?.textContent === '24 px', { message: 'a tap on the 24 dot' });
  await page.waitFor((b) => getComputedStyle(window.__e2e.words()[0]).fontSize !== b, { message: 'the book takes the new size' }, before);

  // A finger slid along the dots takes each size it passes, down to where it lets go.
  const from = await dot(page, 24);
  const to = await dot(page, 14);
  await page.touch('touchStart', [{ x: from.x, y: from.y }]);
  for (let i = 1; i <= 8; i++) await page.touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y }]);
  await page.touch('touchEnd', []);
  await page.waitFor(() => document.querySelector('#text-sheet .try-value')?.textContent === '14 px', { message: 'a slide down to the 14 dot' });

  // The slider is said as one, with its value, and the arrow keys step it.
  const slider = await page.evaluate(() => {
    const s = document.querySelector('#text-sheet [role="slider"]');
    s.focus();
    return { name: s.getAttribute('aria-label'), value: s.getAttribute('aria-valuetext') };
  });
  assert.deepEqual(slider, { name: 'Text size', value: '14 px' });
  await page.key('ArrowRight');
  assert.equal(await shownSize(page), '16 px', 'the right arrow steps up one size');
  await page.close();
}

export async function practiceSaysWhyNumbersAreGreyedOut(ctx) {
  const page = await ctx.newPage({ ...PHONE, newReaderDefaults: true, gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'río']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the practice start' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  const note = await page.waitFor(() => document.querySelector('.practice-size-note')?.textContent || null, { message: 'the line under How many' });
  assert.equal(note, 'There are only 2 words to practise.');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.practice-size button:disabled').length), 3, '5, 12 and 20 greyed out');
  await page.close();
}
