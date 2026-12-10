/**
 * Story R12, phrases in the same panel as words: the low panel (Ane, 10 Dec), with the phrase and its translation on
 * one line, Translate the sentence under it, the level buttons with none pressed, and ‹ Close ›. Picking any level
 * saves the phrase, Unknown included; a Learning phrase opens with its translation covered when the test on Learning
 * words is on; Forget stands beside Next word once it is saved. Its words, other shapes and note are on its page in
 * Vocabulary. The Spanish test book's third chapter has "Sin darse cuenta".
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** A screenshot for the mockup check, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openChapterThree(ctx, size, theme = null, settings = {}) {
  const page = await ctx.newPage({ ...size, formTables: 'small' });
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (t, s) => {
      localStorage.setItem('hilight-fetch-ahead', 'off');
      if (t) localStorage.setItem('hilight-theme', t);
      for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
    },
    theme,
    settings,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
  await page.goToChapter('La montaña', { message: 'chapter three' });
  return page;
}

function wordsFrom(page, first, count, nth = 0) {
  return page.evaluate(
    (f, n, k) => {
      const h = window.__e2e;
      const words = h.words();
      const at = words.indexOf(words.filter((s) => s.textContent === f)[k]);
      words[at].scrollIntoView({ block: 'center' });
      return words.slice(at, at + n).map((s) => ({ ...h.rect(s), text: s.textContent }));
    },
    first,
    count,
    nth,
  );
}

function path(a, b, step = 8) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

async function select(page, words, mobile = true) {
  const points = path(words[0], words.at(-1));
  if (mobile) {
    await page.touch('touchStart', [points[0]]);
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.touch('touchMove', [p]);
    }
    await sleep(16);
    await page.touch('touchEnd', []);
  } else {
    await page.mouse('mouseMoved', points[0].x, points[0].y);
    await page.mouse('mousePressed', points[0].x, points[0].y, { button: 'left', buttons: 1, clickCount: 1 });
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
    }
    const last = points.at(-1);
    await page.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1 });
  }
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase panel' });
  await page.settled({ atLeast: 300 });
}

/** The panel as a reader sees it. */
const panel = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const pressed = popup.querySelector('.level-band [aria-pressed="true"]');
    return {
      heading: popup.querySelector('.word-panel-low-word')?.textContent.trim() ?? null,
      tabs: [...popup.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim()),
      level: pressed ? pressed.getAttribute('aria-label') : null,
      close: popup.querySelector('.panel-nav-close') !== null,
      translate: window.__e2e.button('Translate the sentence', popup) !== null,
      covered: popup.querySelector('.word-panel-low-show') !== null,
    };
  });

async function level(page, name) {
  await page.clickButton(name, { within: '.hl-popup .level-band', partial: true });
}

async function close(page) {
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

/** The chunk's level for "Sin darse cuenta", or null when it is not drawn. */
const chunkLevel = (page) => page.evaluate(() => window.__e2e.root().querySelector('.hl-chunk')?.dataset.level ?? null);

export async function phoneNewPhraseOpensInTheWordPanelWithNoLevel(ctx) {
  for (const theme of ['light', 'dark']) {
    const page = await openChapterThree(ctx, PHONE, theme);
    await select(page, await wordsFrom(page, 'Sin', 3));
    const here = await panel(page);
    assert.equal(here.heading, 'Sin darse cuenta');
    assert.deepEqual(here.tabs, [], 'no tabs: the low panel');
    assert.equal(here.level, null, 'a new phrase opens with no level picked');
    assert.ok(here.close, '‹ Close › under the levels');
    assert.ok(here.translate, 'Translate the sentence');
    await shot(page, `phrase-new-${theme}`);
    await page.close();
  }
}

export async function phonePickingUnknownSavesThePhrase(ctx) {
  const page = await openChapterThree(ctx, PHONE);
  await select(page, await wordsFrom(page, 'Sin', 3));
  await level(page, 'Unknown');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="0"]'), { message: 'saved as Unknown and drawn as a chunk' });
  assert.equal((await panel(page)).level, 'Unknown');
  await page.settled({ atLeast: 300 });
  await shot(page, 'phrase-saved-unknown');
  // Forget sits where Ignore sits for a word (R19 Q9): on a phone's sheet beside Next word (Ane, 9 Dec).
  await page.clickButton('Forget this phrase', { within: '.hl-popup .panel-nav' });
  await page.waitFor(async () => window.__e2e.root().querySelector('.hl-chunk') === null, { message: 'forgotten' });
  assert.equal((await panel(page)).level, null, 'no level once forgotten');
  await page.close();
}

export async function phoneLearningPhraseOpensWithItsTranslationCovered(ctx) {
  // The test on Learning words is a setting, off unless turned on (Ane, 8 Dec).
  const page = await openChapterThree(ctx, PHONE, null, { 'hilight-test-learning-words': 'on' });
  await select(page, await wordsFrom(page, 'Sin', 3));
  await level(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'saved as Learning' });
  assert.equal((await panel(page)).covered, false, 'saving never covers the open translation');
  await close(page);
  // Opened again from the page: the translation covered.
  const rect = await page.wordRect('darse', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the saved phrase' });
  await page.settled({ atLeast: 300 });
  assert.ok((await panel(page)).covered, 'its translation covered');
  await shot(page, 'phrase-recall');
  await page.clickButton('Show translation', { within: '.hl-popup' });
  await page.settled({ atLeast: 200 });
  assert.equal((await panel(page)).covered, false);
  assert.equal(await chunkLevel(page), '1');
  await page.close();
}

/** RT6: a long phrase wraps in the line, whole, once it has a level (no message comes after it, Ane 9 Dec). */
export async function phoneLongPhraseKeepsItsLevelWhole(ctx) {
  const page = await openChapterThree(ctx, PHONE);
  await select(page, await wordsFrom(page, 'Sin', 7));
  // The jump to chapter three leaves its own message (Back to my place): what counts is that the level adds none.
  const messageBefore = await page.evaluate(() => document.querySelector('.panel-message-line')?.textContent ?? null);
  await level(page, 'Learning');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'Learning chosen' });
  await page.settled({ atLeast: 300 });
  const shape = await page.evaluate(() => {
    const phrase = window.__e2e.popup().querySelector('.word-panel-low-word');
    return {
      message: document.querySelector('.panel-message-line')?.textContent ?? null,
      phraseCut: phrase.scrollWidth > phrase.clientWidth + 1,
      phraseLines: Math.round(phrase.getBoundingClientRect().height / parseFloat(getComputedStyle(phrase).lineHeight)),
    };
  });
  await shot(page, 'phrase-long-header');
  assert.equal(shape.message, messageBefore, 'no message after the level');
  assert.equal(shape.phraseCut, false, 'the phrase not cut');
  assert.ok(shape.phraseLines >= 2, `the phrase wraps (${shape.phraseLines} lines)`);
  await page.close();
}
