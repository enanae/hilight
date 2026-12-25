/**
 * The check a build passes before it is deployed (deploy.yml, docs/keeping-words-safe.md threat 1): run on the very
 * files that go live, with `node e2e/run.mjs --dist --files=release-check.e2e.mjs`. A new reader starts with the
 * starter book, marks a word, and the word and the book are there after a reload (the place has its own tests: a starter
 * book reopened at its chapter's end on 15 Dec, reported to the place thread); the app starts
 * without its safe start screen. Short on purpose: the full checks run on pull requests.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const safeStartShown = () => document.querySelector('#safe-start-screen') !== null;

export async function aNewReaderStartsMarksAndComesBack(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the start page' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });

  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 3 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent };
  });
  await page.markWord(word.text, 'Learning');
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  await page.settled({ atLeast: 500 });

  await page.reload();
  await page.waitForBook();
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" still learning after a reload` }, word.word);
  assert.equal(await page.evaluate(safeStartShown), false, 'no safe start screen');
}
