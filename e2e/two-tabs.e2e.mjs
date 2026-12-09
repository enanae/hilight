/**
 * Two tabs of the app on one device (edge paths, rare paths finding 7): a word marked in one showed its old level in
 * the other until a reload. Each tab now tells the other the words it stored, and the other shows their levels.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** Mark the first word on screen with no level Learning from its panel, close the panel, and return the word. */
async function markAWord(page, nth) {
  const word = await page.evaluate((n) => {
    const h = window.__e2e;
    const span = h.words().filter((s) => h.inView(s) && s.dataset.level === '0' && s.closest('p') && s.textContent.length > 3)[n];
    return { ...h.rect(span), word: span.dataset.word };
  }, nth);
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: `the panel of ${word.word}` });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] !== '0', { message: `${word.word} marked` }, word.word);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  return word.word;
}

const levelIn = (page, word) => page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);

export async function aWordMarkedInOneTabShowsItsLevelInTheOther(ctx) {
  // Both tabs first: a new tab clears the app's storage (run.mjs), the first tab's book and words too.
  const b = await ctx.newPage();
  const a = await ctx.newPage();
  await a.goto(ctx.appUrl);
  await a.openBook(ctx.books.spanish);
  await settle(a, 300);
  // A tab's first page clears localStorage (run.mjs), the first tab's settings too: they are put back from the first
  // tab before the second opens the app.
  const kept = await a.evaluate(() => JSON.stringify({ ...localStorage }));
  await b.goto(`${ctx.appUrl}favicon-16.png`);
  await b.evaluate((k) => {
    for (const [key, value] of Object.entries(JSON.parse(k))) localStorage.setItem(key, value);
  }, kept);
  await b.goto(ctx.appUrl);
  await b.waitForBook();
  await settle(b, 300);

  const first = await markAWord(a, 0);
  const level = await levelIn(a, first);
  await b.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `${first} shows its level in the other tab` }, first, level);
  assert.equal(await b.evaluate((w) => window.__e2e.levelsOf(w).every((l) => l === window.__e2e.levelsOf(w)[0]), first), true, 'on every copy of the word');

  const second = await markAWord(b, 1);
  await a.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `${second} shows its level in the first tab` }, second, await levelIn(b, second));
  await a.close();
  await b.close();
}
