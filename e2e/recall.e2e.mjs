/**
 * Story R7, Recall: a Learning word opens with its definition covered. Its first tab is "Recall": a few words from a
 * sentence where the reader met it before, where that was, and Show definition just above the tabs, where Translate
 * the sentence is in Here. Show turns the tab into Here. Marking a word while its panel is open never covers its
 * definition. Settings, Study: "Cover the definition of Learning words", on by default.
 */
import assert from 'node:assert/strict';

const PHONE = { width: 375, height: 812, mobile: true };

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx, settings = {}) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate((s) => {
    for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
  }, { 'hilight-word-mode-move-on': 'off', 'hilight-test-learning-words': 'on', ...settings });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Long press the nth "text" and wait for its panel with its controls. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" (${nth}) is in the book`);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const fresh = await page.wordRect(text, nth);
  await page.longPress(fresh.x, fresh.y);
  await page.waitFor(
    (t) => {
      const popup = window.__e2e.popup();
      const pressed = window.__e2e.words().find((s) => s.classList.contains('hl-pressed'));
      return popup !== null && pressed?.textContent === t && popup.querySelector('.hl-popup-controls') !== null;
    },
    { message: `the panel of ${text}`, timeout: 8000 },
    text,
  );
  await new Promise((resolve) => setTimeout(resolve, 300));
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

const panel = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const first = popup.querySelector('.word-panel-tabs button');
    const show = popup.querySelector('.recall-show');
    const translate = popup.querySelector('.here-translate');
    return {
      tab: first?.textContent.trim() ?? null,
      recall: popup.querySelector('.recall-view') !== null,
      hint: popup.querySelector('.recall-hint')?.textContent ?? null,
      marked: popup.querySelector('.recall-hint mark')?.textContent ?? null,
      where: popup.querySelector('.recall-view .here-where')?.textContent ?? null,
      definition: popup.querySelector('.here-sense')?.textContent ?? null,
      show: show ? (show.getBoundingClientRect().top + show.getBoundingClientRect().bottom) / 2 : null,
      translate: translate ? { top: translate.getBoundingClientRect().top, bottom: translate.getBoundingClientRect().bottom } : null,
    };
  });

async function close(page) {
  // The Vocabulary word page has Back to the book where Close was (WP9): back low first.
  if (await page.evaluate(() => window.__e2e.button('Back to the book', '.hl-popup') !== null)) await page.clickButton('Back to the book', { within: '.hl-popup' });
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

export async function phoneLearningWordOpensOnRecallAndShowUncovers(ctx) {
  const page = await openBook(ctx);
  // A new word: Here, its definition showing. Marking it Learning while the panel is open does not cover it.
  await define(page, 'casa');
  const fresh = await panel(page);
  assert.equal(fresh.tab, 'Context');
  assert.ok(fresh.definition, 'the definition shows');
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa learning' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const marked = await panel(page);
  assert.equal(marked.recall, false, 'marking never covers the open definition');
  assert.ok(marked.definition, 'the definition still shows');
  await close(page);

  // The same word in another sentence: Recall, with a few words of the sentence met before.
  await define(page, 'casa', 1);
  const covered = await panel(page);
  assert.equal(covered.tab, 'Test', 'the first tab is Recall');
  assert.ok(covered.recall, 'the Recall view');
  assert.equal(covered.definition, null, 'the definition is covered');
  assert.equal(covered.marked, 'casa', 'the word marked in the hint');
  assert.ok(covered.hint.split(/\s+/).length <= 9 + 2, `a few words, not the whole sentence (${covered.hint})`);
  assert.match(covered.where, /^Seen before, /);

  // Show: the tab shows Here; Translate the sentence takes Show definition's place.
  await page.clickButton('Show definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.here-sense') !== null, { message: 'the definition shown' });
  const shown = await panel(page);
  assert.equal(shown.tab, 'Test', 'still the Recall tab');
  // Where the finger pressed Show, Translate the sentence is now: in the same place, above the tabs.
  assert.ok(shown.translate.top <= covered.show && covered.show <= shown.translate.bottom, `Translate under the finger that pressed Show (${JSON.stringify(shown.translate)}, ${covered.show})`);
  await page.close();
}

export async function phoneCoverSwitchedOffOpensLearningWordsOnHere(ctx) {
  const page = await openBook(ctx, { 'hilight-test-learning-words': 'off' });
  await define(page, 'casa');
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa learning' });
  await close(page);
  await define(page, 'casa', 1);
  const open = await panel(page);
  assert.equal(open.tab, 'Context');
  assert.equal(open.recall, false);
  assert.ok(open.definition, 'the definition shows');
  await page.close();
}
