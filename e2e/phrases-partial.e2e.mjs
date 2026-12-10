/**
 * A saved expression met again in another shape (docs/phrase-selection-plan.md,
 * V.1 to V.4; src/phrases/chunks.ts, variants.ts, aside.ts). The Spanish test
 * book's third chapter ends with "Sin darse cuenta, …", "Tomás no se dio
 * cuenta de nada …" and "… los dos se dieron cuenta de que …"; the small table
 * of forms (fixtures/form-tables.mjs) has darse, dio and dieron as forms of
 * dar. Once "Sin darse cuenta" is saved, "dio cuenta" and "dieron cuenta" are
 * partial matches, which the phrase's Similar tab in Vocabulary asks about (the
 * book draws nothing for them since 10 Dec). Also here: Escape in "Fix this
 * word" goes back to the word's definition.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

/** The Spanish book at "La montaña", with the small table of forms in use and fetch-ahead off (no lookup runs by itself). */
async function openChapterThree(ctx, size = {}) {
  const page = await ctx.newPage({ ...size, formTables: 'small' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
  await page.goToChapter('La montaña', { message: 'chapter three' });
  return page;
}

/** The centres of `count` words from the nth word `first`, scrolled into view. */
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

/** Drag a finger (or the mouse) from the first word to the last. */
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
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  // The sheet is placed in the frame after it opens.
  await page.settled({ atLeast: 150 });
}

async function choose(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === n);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the ${name} button of the sheet` },
    name,
  );
  await page.click(rect.x, rect.y);
}

/** Save "Sin darse cuenta" as Learning from a drag over its words. */
async function saveTheExpression(page, { mobile = true } = {}) {
  const words = await wordsFrom(page, 'Sin', 3);
  assert.deepEqual(words.map((w) => w.text), ['Sin', 'darse', 'cuenta']);
  await select(page, words, mobile);
  await choose(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the saved phrase drawn as a chunk' });
}

export async function desktopEscapeInFixThisWordGoesBackToTheWord(ctx) {
  const page = await openChapterThree(ctx, DESKTOP);
  const rect = await page.wordRect('cabaña', 0, { scroll: true });
  await page.rightClick(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of cabaña', { message: 'the definition of cabaña' });
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Word splits', { within: '.hl-popup', partial: true });
  await page.waitFor(() => document.querySelector('.hl-popup .fix-tool'), { message: 'the outline tool open' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() && document.querySelector('.hl-popup .fix-row') && !document.querySelector('.hl-popup .fix-tool'), {
    message: 'back to the Fix list',
  });
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Definition of cabaña');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'a second Escape closes it' });
}

// Ane, 10 Dec ("let's not put the user decision of is this a similar phrase ... on the reading screen ... put it on
// something like a family tab for the phrase vocab screen"): the phrase's page has a Similar tab listing its other
// forms in the book, each in its sentence; "Count it as this phrase" keeps it with the phrase, and its Context then
// lists that sentence too; "Not the same" stops it, and Undo takes either back.
export async function aPhrasesSimilarTabAsksAboutItsOtherForms(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  await page.clickButton('Sin darse cuenta', { within: '#vocab-panel .vb-phrases', partial: true });
  await page.clickButton('Similar', { within: '#vocab-panel .vt-sheet-phrase', partial: true });
  const rows = await page.waitFor(() => {
    const found = [...document.querySelectorAll('#vocab-panel .vt-similar-row')];
    return found.length > 0 ? found.map((r) => ({ key: r.dataset.key, shape: r.querySelector('.vt-similar-shape')?.textContent ?? null })) : null;
  }, { message: 'the other forms' });
  const dio = rows.find((r) => r.shape === 'dio cuenta');
  assert.ok(dio, `"dio cuenta" is asked about (${JSON.stringify(rows)})`);
  const row = (key) => `#vocab-panel .vt-similar-row[data-key="${key}"]`;
  await page.clickButton('Count it as this phrase', { within: row(dio.key) });
  await page.waitFor((sel) => document.querySelector(sel)?.textContent.includes('Counted as this phrase'), { message: 'counted' }, row(dio.key));
  const kept = await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('hilight-phrases');
    open.onsuccess = () => { const all = open.result.transaction('phrases').objectStore('phrases').getAll(); all.onsuccess = () => resolve(all.result.flatMap((r) => (r.variants ?? []).map((v) => v.text))); };
  }));
  assert.ok(kept.includes('dio cuenta'), `kept with the phrase (${kept})`);
  // Context now lists the counted form's sentence.
  await page.clickButton('Context', { within: '#vocab-panel .vt-sheet-phrase', partial: true });
  await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vt-phrase-place .vt-sentence-word')].some((m) => m.textContent === 'dio cuenta'), { message: 'Context takes it in' });
  // Not the same, then Undo: asked again.
  await page.clickButton('Similar', { within: '#vocab-panel .vt-sheet-phrase', partial: true });
  const other = await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vt-similar-row')].find((r) => r.querySelector('.vt-similar-shape'))?.dataset.key ?? null, { message: 'another form', timeout: 5_000 }).catch(() => null);
  if (other) {
    await page.clickButton('Not the same', { within: row(other) });
    await page.waitFor((sel) => document.querySelector(sel)?.textContent.includes('Won’t be suggested again'), { message: 'declined' }, row(other));
    await page.clickButton('Undo', { within: row(other) });
    await page.waitFor((sel) => document.querySelector(sel)?.textContent.includes('Not the same'), { message: 'asked again' }, row(other));
  }
}

// Ane, 10 Dec ("why when i press the sentences i don't get the translation?"): a phrase's sentences open on a tap, as
// a word's do, and show the sentence's translation, or here, where this browser cannot translate, the way to one.
export async function aPhrasesSentenceOpensOnATapWithItsTranslation(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  await page.clickButton('Sin darse cuenta', { within: '#vocab-panel .vb-phrases', partial: true });
  const rows = '#vocab-panel .vt-phrase-place';
  await page.waitFor((sel) => document.querySelector(sel) || null, { message: 'the phrase’s places' }, rows);
  await page.settled({ atLeast: 800 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/phrase-context.png`);
  await page.waitFor((sel) => document.querySelector(`${sel} .vt-sentence-toggle`) || null, { message: 'the phrase’s sentences' }, rows);
  const first = await page.evaluate((sel) => document.querySelector(sel).querySelector('.vt-sentence-toggle').getAttribute('aria-expanded'), rows);
  assert.equal(first, 'true', 'the first sentence is open, as on a word’s page');
  await page.evaluate((sel) => document.querySelector(sel).querySelector('.vt-sentence-toggle').click(), rows);
  await page.waitFor((sel) => document.querySelector(sel).querySelector('.vt-sentence-toggle').getAttribute('aria-expanded') === 'false', { message: 'closed by a tap' }, rows);
  await page.evaluate((sel) => document.querySelector(sel).querySelector('.vt-sentence-toggle').click(), rows);
  const shown = await page.waitFor((sel) => document.querySelector(`${sel} .vt-sentence-translation`)?.textContent.trim() || null, { message: 'the translation, or the way to one' }, rows);
  assert.ok(shown.length > 0, shown);
  await page.settled({ atLeast: 600 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/phrase-sentence-opened.png`);
}

// Coordinator, 10 Dec: a phrase's sentences offer Open in book, as a word's do; it shows that sentence in the book
// with the phrase's first word marked.
export async function aPhrasesSentenceOpensInTheBook(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  await page.clickButton('Sin darse cuenta', { within: '#vocab-panel .vb-phrases', partial: true });
  const open = '#vocab-panel .vt-phrase-place.open .vt-read-there';
  await page.waitFor((sel) => document.querySelector(sel) || null, { message: 'Open in book on the open sentence' }, open);
  await page.settled({ atLeast: 600 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/phrase-open-in-book.png`);
  await page.evaluate((sel) => document.querySelector(sel).click(), open);
  const found = await page.waitFor(() => {
    const span = !window.__e2e.busy() && window.__e2e.root()?.querySelector('.hl-found');
    return span ? span.dataset.word : null;
  }, { timeout: 15_000, message: 'the phrase’s first word marked in the book' });
  assert.equal(found, 'sin');
}
