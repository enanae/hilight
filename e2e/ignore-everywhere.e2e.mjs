/**
 * Ignore on a word that is all over a chapter: the word is ignored in every paragraph
 * (src/reader/split-behind.ts: those away from the screen are split again a moment later, together). And Ignore on one
 * form of a word takes the others with it, in the book, Vocabulary and Practice (Ane, 28 Dec 2026).
 */
import assert from 'node:assert/strict';
import { clear } from './lib/answers.mjs';
import { LAPTOP, openFullReader, PHONE } from './lib/full-reader.mjs';

/** The words on screen printed most often in the chapter, each with where to press it. */
const commonWords = (page) =>
  page.evaluate(() => {
    const words = window.__e2e.words();
    const times = new Map();
    for (const w of words) times.set(w.textContent, (times.get(w.textContent) ?? 0) + 1);
    const seen = words.filter((w) => window.__e2e.inView(w) && w.dataset.name === undefined && w.textContent === w.textContent.toLowerCase() && !w.closest('.hl-chunk'));
    return [...new Set(seen.sort((a, b) => times.get(b.textContent) - times.get(a.textContent)).map((w) => w.textContent))].slice(0, 2);
  });

/** On its own, not in a saved phrase, whose panel would open instead. */
const press = async (page, text) => {
  const at = await page.evaluate((t) => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w) && w.textContent === t && !w.closest('.hl-chunk'))), text);
  await (page.mobile ? page.click(at.x, at.y) : page.rightClick(at.x, at.y));
  await page.waitFor(() => window.__e2e.popup(), { message: `the panel of "${text}"` });
};

/** How often the word is printed in the chapter, and how many of those are ignored. */
const ignored = (page, text) =>
  page.evaluate((t) => {
    const all = window.__e2e.words().filter((w) => w.textContent === t);
    return { all: all.length, ignored: all.filter((w) => w.dataset.name !== undefined || w.dataset.skip !== undefined).length };
  }, text);

const chapterText = (page) => page.evaluate(() => window.__e2e.words().map((w) => w.textContent).join(' '));

async function ignoreReachesTheWholeChapter(ctx, size) {
  const page = await openFullReader(ctx, size);
  const [first, second] = await commonWords(page);
  const text = await chapterText(page);
  const before = await ignored(page, first);
  assert.ok(before.all > 40 && before.ignored === 0, `"${first}" is all over the chapter (${before.all} times)`);

  // Two corrections in a row: the second comes while the first is still on its way through the chapter.
  await press(page, first);
  await page.clickButton('Ignore', { within: '.hl-popup', partial: true });
  await clear(page);
  await press(page, second);
  await page.clickButton('Ignore', { within: '.hl-popup', partial: true });
  for (const word of [first, second]) {
    await page.waitFor((t) => window.__e2e.words().filter((w) => w.textContent === t).every((w) => w.dataset.skip !== undefined), { message: `"${word}" ignored in every paragraph` }, word);
  }
  assert.equal(await chapterText(page), text, 'the chapter holds the same words');

  await clear(page);
  await press(page, first);
  await page.clickButton('Undo', { within: '.hl-popup', partial: true });
  await page.waitFor((t) => window.__e2e.words().filter((w) => w.textContent === t).every((w) => w.dataset.skip === undefined), { message: `"${first}" back in every paragraph` }, first);
  // The word whose panel is open is on the page still, so that Next goes on from it.
  const open = await page.evaluate(() => window.__e2e.popup()?.textContent ?? '');
  assert.ok(open.includes(first), 'the panel stays on the word');
  await page.clickButton('Next word', { partial: true });
  await page.waitFor((was) => window.__e2e.popup() && window.__e2e.popup().textContent !== was, { message: 'the next word' }, open);
}

export async function phoneIgnoreReachesTheWholeChapter(ctx) {
  await ignoreReachesTheWholeChapter(ctx, PHONE);
}

export async function laptopIgnoreReachesTheWholeChapter(ctx) {
  await ignoreReachesTheWholeChapter(ctx, LAPTOP);
}

/** The level of a word printed in the book, or "ignored". */
const stateOf = (page, text) =>
  page.evaluate((t) => {
    const span = window.__e2e.words().find((w) => w.textContent === t);
    return span.dataset.skip !== undefined ? 'ignored' : span.dataset.level;
  }, text);

export async function ignoringOneFormIgnoresTheWholeWordAndStopIgnoringGivesItsLevelBack(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true, gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const learning = await page.wordRect('bajó', 0, { scroll: true });
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__e2e.words().find((w) => w.textContent === 'bajaba').dataset.level === '1', { message: '"bajaba" Learning with "bajó"' });

  const other = await page.wordRect('bajaba', 0, { scroll: true });
  await page.rightClick(other.x, other.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel of "bajaba"' });
  await page.clickButton('Ignore', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.words().find((w) => w.textContent === 'bajó').dataset.skip !== undefined, { message: '"bajó" ignored too' });
  assert.equal(await stateOf(page, 'bajaba'), 'ignored');
  await clear(page);

  await page.openPlace('Vocabulary');
  const list = await page.waitFor(() => document.querySelector('.vt-level-row button[aria-label^="Ignored"]') && [...document.querySelectorAll('.vb-row')].map((row) => row.dataset.key), { message: 'the ignored words beside the levels' });
  assert.ok(!list.includes('bajar'), `bajar is not among the words (${list})`);
  await page.evaluate(() => document.querySelector('.vt-level-row button[aria-label^="Ignored"]').click());
  await page.clickButton('Stop ignoring');
  await page.clickButton('Show all', { within: '#vocab-panel' });
  await page.waitFor(() => [...document.querySelectorAll('.vb-row')].some((row) => row.dataset.key === 'bajar'), { message: 'bajar is among the words again' });
  assert.equal(await stateOf(page, 'bajó'), '1', 'Learning, as before');
  await page.close();
}
