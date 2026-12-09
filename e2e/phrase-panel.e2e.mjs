/**
 * Story R12, phrases in the same panel as words. A phrase opens in the word panel's layout: the phrase with ▶ and
 * "phrase" in the header, the tabs Here, Words, Also seen and Note, the level buttons with none pressed, and ‹ Close ›.
 * Picking any level saves the phrase, Unknown included; a Learning phrase opens on Recall; Words lists its words with
 * their own marks and opens them, and forgets the phrase; Also seen lists the other shapes of the phrase met in the
 * book with "Same phrase?"; Note saves a note with the phrase. The Spanish test book's third chapter has
 * "Sin darse cuenta", then "no se dio cuenta" and "se dieron cuenta" (forms of dar in the small table of forms).
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };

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
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
  await page.settled({ atLeast: 300 });
}

/** The panel as a reader sees it. */
const panel = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const pressed = popup.querySelector('.level-band [aria-pressed="true"]');
    return {
      heading: popup.querySelector('.word-panel-word')?.textContent.trim() ?? null,
      wordClass: popup.querySelector('.word-panel-class')?.textContent.trim() ?? null,
      tabs: [...popup.querySelectorAll('.word-panel-tabs button')].map((b) => b.textContent.trim()),
      tab: popup.querySelector('.word-panel-tabs [aria-selected="true"]')?.textContent.trim() ?? null,
      level: pressed ? pressed.getAttribute('aria-label') : null,
      close: popup.querySelector('.panel-nav-close') !== null,
      marked: popup.querySelector('.here-context mark')?.textContent ?? null,
      translate: popup.querySelector('.here-translate')?.innerText.trim() ?? null,
      recall: popup.querySelector('.recall-view') !== null,
      words: [...popup.querySelectorAll('.phrase-word-head')].map((w) => w.textContent.trim()),
      seen: [...popup.querySelectorAll('.also-seen-text')].map((w) => w.textContent.trim()),
      empty: popup.querySelector('.panel-empty-line')?.textContent ?? null,
    };
  });

async function tab(page, name) {
  await page.clickButton(name, { within: '.hl-popup .word-panel-tabs' });
  await page.settled({ atLeast: 200 });
}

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
    assert.equal(here.wordClass, 'phrase');
    assert.deepEqual(here.tabs, ['Context', 'Words', 'Forms', 'Note']);
    assert.equal(here.tab, 'Context');
    assert.equal(here.level, null, 'a new phrase opens with no level picked');
    assert.ok(here.close, '‹ Close › under the levels');
    assert.equal(here.marked, 'Sin darse cuenta', 'the sentence with the phrase marked');
    assert.equal(here.translate, 'Translate the sentence');
    await shot(page, `phrase-new-here-${theme}`);
    await tab(page, 'Words');
    const words = await panel(page);
    assert.deepEqual(words.words, ['Sin', 'darse', 'cuenta'].filter((w) => words.words.includes(w)), 'its words, in order');
    assert.ok(words.words.length >= 2, 'a line per word');
    await shot(page, `phrase-new-words-${theme}`);
    await tab(page, 'Forms');
    await page.waitFor(() => !/Looking through/.test(window.__e2e.popup()?.querySelector('.panel-empty-line')?.textContent ?? ''), { message: 'the book looked through', timeout: 15_000 });
    const seen = await panel(page);
    assert.ok(seen.seen.some((s) => /dio cuenta/.test(s)), `"dio cuenta" is another shape (${seen.seen.join(', ')})`);
    await shot(page, `phrase-new-also-seen-${theme}`);
    await tab(page, 'Note');
    await shot(page, `phrase-new-note-${theme}`);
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
  // Forget sits where Ignore sits for a word (R19 Q9): on a phone's sheet beside Next word (Ane, 9 Dec), on every tab.
  await tab(page, 'Words');
  await page.clickButton('Forget this phrase', { within: '.hl-popup .panel-nav' });
  await page.waitFor(async () => window.__e2e.root().querySelector('.hl-chunk') === null, { message: 'forgotten' });
  assert.equal((await panel(page)).level, null, 'no level once forgotten');
  await page.close();
}

export async function phoneLearningPhraseOpensOnRecall(ctx) {
  // The test on Learning words is a setting, off unless turned on (Ane, 8 Dec).
  const page = await openChapterThree(ctx, PHONE, null, { 'hilight-test-learning-words': 'on' });
  await select(page, await wordsFrom(page, 'Sin', 3));
  await level(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'saved as Learning' });
  const saved = await panel(page);
  assert.equal(saved.recall, false, 'saving never covers the open translation');
  await close(page);
  // Opened again from the page: Recall first.
  const rect = await page.wordRect('darse', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the saved phrase' });
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
  await page.settled({ atLeast: 300 });
  const again = await panel(page);
  assert.equal(again.tabs[0], 'Test');
  assert.ok(again.recall, 'its translation covered');
  await shot(page, 'phrase-recall');
  await page.clickButton('Show translation', { within: '.hl-popup' });
  await page.settled({ atLeast: 200 });
  const shown = await panel(page);
  assert.equal(shown.tabs[0], 'Context');
  assert.equal(shown.recall, false);
  assert.equal(await chunkLevel(page), '1');
  await page.close();
}

export async function phoneSameExpressionInAlsoSeenCountsTheShape(ctx) {
  const page = await openChapterThree(ctx, PHONE);
  await select(page, await wordsFrom(page, 'Sin', 3));
  await level(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'saved as Learning' });
  await tab(page, 'Forms');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.also-seen-same'), { message: 'the shapes', timeout: 15_000 });
  await page.settled({ atLeast: 300 });
  const before = await page.evaluate(() => {
    const b = window.__e2e.popup().querySelector('.also-seen-same');
    return window.__e2e.rect(b);
  });
  await page.click(before.x, before.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.also-seen-same[aria-pressed="true"]'), { message: 'kept as the same expression' });
  await page.settled({ atLeast: 300 });
  const after = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.also-seen-same')));
  // Press in place: the button just pressed is still under the finger.
  assert.ok(Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2, `the button stays put (${JSON.stringify(before)} → ${JSON.stringify(after)})`);
  await shot(page, 'phrase-also-seen-kept');
  await page.close();
}

export async function phoneNoteSavesWithThePhrase(ctx) {
  const page = await openChapterThree(ctx, PHONE);
  await select(page, await wordsFrom(page, 'Sin', 3));
  await tab(page, 'Note');
  await page.evaluate(() => {
    const field = window.__e2e.popup().querySelector('.note-tab-field');
    field.value = 'without noticing';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.settled({ atLeast: 600 });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="0"]'), { message: 'the note saved the phrase, as Unknown' });
  await page.close();
}

export async function phraseBandStaysPutFromTabToTabOnPhoneAndDesktop(ctx) {
  for (const [label, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    const page = await openChapterThree(ctx, size);
    await select(page, await wordsFrom(page, 'Sin', 3), size.mobile);
    const here = await panel(page);
    assert.deepEqual(here.tabs, ['Context', 'Words', 'Forms', 'Note']);
    assert.equal(here.level, null);
    if (!size.mobile) await shot(page, 'phrase-desktop-here');
    // Press in place: the tabs, the levels and ‹ Close › stay under the finger or pointer from tab to tab.
    const at = () =>
      page.evaluate(() => {
        const p = window.__e2e.popup();
        return ['.word-panel-tabs', '.level-band', '.panel-nav-close'].map((sel) => p.querySelector(sel).getBoundingClientRect().top);
      });
    const first = await at();
    for (const name of ['Words', 'Forms', 'Note', 'Context']) {
      await tab(page, name);
      await page.settled({ atLeast: 300 });
      const now = await at();
      // Within a pixel: the card's held height is a fraction of a pixel, rounded by the layout.
      assert.ok(now.every((y, i) => Math.abs(y - first[i]) <= 1), `${label}: the band stays put on ${name} (${first} → ${now})`);
    }
    await page.close();
  }
}

/**
 * RT6: a long phrase wraps in the header. The level just set and its Undo sit in the message line above the panel (SP1):
 * the level name and Undo stay whole.
 */
export async function phoneLongPhraseKeepsItsLevelAndUndoWhole(ctx) {
  const page = await openChapterThree(ctx, PHONE);
  await select(page, await wordsFrom(page, 'Sin', 7));
  await level(page, 'Learning');
  await page.waitFor(() => /Learning/.test(window.__e2e.popup()?.querySelector('.panel-message-line')?.textContent ?? ''), { message: 'the level in the message line' });
  const shape = await page.evaluate(() => {
    const row = window.__e2e.popup().querySelector('.panel-message-line');
    const head = row;
    // On a phone the line is one wide Undo naming the phrase and its level (ergonomics round 3): the level stays whole.
    const state = row.querySelector('.message-line-state').getBoundingClientRect();
    const undo = row.querySelector('.undo-button');
    const phrase = window.__e2e.popup().querySelector('.word-panel-head .phrase-text');
    return {
      textCut: state.right > undo.getBoundingClientRect().right + 1 || state.width < 10,
      undoCut: undo.scrollWidth > undo.clientWidth + 1 || undo.getBoundingClientRect().right > head.getBoundingClientRect().right + 1,
      phraseCut: phrase.scrollWidth > phrase.clientWidth + 1,
      phraseLines: Math.round(phrase.getBoundingClientRect().height / parseFloat(getComputedStyle(phrase).lineHeight)),
    };
  });
  await shot(page, 'phrase-long-header');
  assert.equal(shape.textCut, false, 'the level name whole');
  assert.equal(shape.undoCut, false, 'Undo whole, inside the message line');
  assert.equal(shape.phraseCut, false, 'the phrase not cut');
  assert.ok(shape.phraseLines >= 2, `the phrase wraps (${shape.phraseLines} lines)`);
  await page.close();
}
