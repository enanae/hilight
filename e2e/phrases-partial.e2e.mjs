/**
 * A saved expression met again in another shape (docs/phrase-selection-plan.md,
 * V.1 to V.4; src/phrases/chunks.ts, variants.ts, aside.ts). The Spanish test
 * book's third chapter ends with "Sin darse cuenta, …", "Tomás no se dio
 * cuenta de nada …" and "… los dos se dieron cuenta de que …"; the small table
 * of forms (fixtures/form-tables.mjs) has darse, dio and dieron as forms of
 * dar. Once "Sin darse cuenta" is saved, "dio cuenta" and "dieron cuenta" are
 * partial matches, drawn as a dotted line. Also here: Escape in "Fix this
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

/** "dio" in "no se dio cuenta" (the first two are in "le dio a Tomás" and "el reloj dio cuatro campanadas"). */
const DIO = 2;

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
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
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

/** What is drawn for saved phrases, by kind: each chunk's or partial match's words. */
const drawn = (page) =>
  page.evaluate(() => {
    const out = { chunks: [], partials: [] };
    for (const [kind, cls] of [['chunks', '.hl-chunk'], ['partials', '.hl-partial']]) {
      const byId = new Map();
      for (const el of window.__e2e.root().querySelectorAll(cls)) {
        const words = [...el.querySelectorAll('.hl-word:not([data-cont])')].map((s) => s.textContent);
        byId.set(el.dataset.chunk, [...(byId.get(el.dataset.chunk) ?? []), ...words]);
      }
      out[kind] = [...byId.values()].map((w) => w.join(' ')).sort();
    }
    return out;
  });

/** Save "Sin darse cuenta" as Learning from a drag over its words. */
async function saveTheExpression(page, { mobile = true } = {}) {
  const words = await wordsFrom(page, 'Sin', 3);
  assert.deepEqual(words.map((w) => w.text), ['Sin', 'darse', 'cuenta']);
  await select(page, words, mobile);
  await choose(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the saved phrase drawn as a chunk' });
}

/** Long-press a word and wait for its definition. */
async function define(page, word, nth = 0) {
  const rect = await page.wordRect(word, nth, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor((w) => window.__e2e.popupLabel() === `Definition of ${w}`, { message: `the definition of ${word}` }, word);
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

/** The phrase sheet's state line; in the word panel, the header's message, else the near-match question on Here. */
// The question about a near match when there is one, else the panel's top row (always drawn since round A, MA1).
const stateLine = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    return (popup?.querySelector('.hl-popup-like') ?? popup?.querySelector('.hl-popup-state, .panel-message-line'))?.textContent ?? null;
  });

export async function phonePartialMatchIsADottedLineAndThePopupSaysSo(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the partial matches drawn' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta'], partials: ['dieron cuenta', 'dio cuenta'] });

  // A dotted line in the phrase's level colour, under the words and the space; the words keep their own marks.
  const style = await page.evaluate(() => {
    const partial = window.__e2e.root().querySelector('.hl-partial');
    const word = partial.querySelector('.hl-word');
    const s = getComputedStyle(partial);
    return { line: s.textDecorationLine, style: s.textDecorationStyle, level: partial.dataset.level, wordLine: getComputedStyle(word).textDecorationLine, wordLevel: word.dataset.level };
  });
  assert.deepEqual(style, { line: 'underline', style: 'dotted', level: '1', wordLine: 'underline', wordLevel: '0' }, 'dotted, the words underlined as unknown');

  // The popup of either word says which saved phrase it is like, and opens it.
  await define(page, 'dio', DIO);
  // Above the line that says which dictionary form the word's status follows.
  assert.equal(await stateLine(page), 'Another form of your phrase Sin darse cuenta?Yes, mark it as that phraseNo, don’t suggest it here');
  await page.key('Escape');
  await define(page, 'cuenta', 2);
  assert.match(await stateLine(page), /^Another form of your phrase Sin darse cuenta\?/);
  await page.clickButton('Sin darse cuenta', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Sin darse cuenta', { message: 'the saved phrase opened' });
  // A phone's phrase sheet opens low (Ane, 4 Dec); these tests are about the whole panel.
  await page.wholeSheet();
  await page.key('Escape');

  // Selecting those words as a phrase says the same in the sheet.
  await select(page, await wordsFrom(page, 'dio', 2, DIO));
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: dio cuenta');
  assert.match(await stateLine(page), /^Another form of your phrase Sin darse cuenta\?/);
}

export async function phoneSameExpressionMakesFullChunksThatSurviveAReload(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the partial matches drawn' });
  await define(page, 'dio', DIO);
  await page.clickButton('Yes, mark it as that phrase', { within: '.hl-popup' });
  // "dio cuenta" and the third inflection, "dieron cuenta", are full chunks; the undo is in the state line.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length === 0, { message: 'no partial match left' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta', 'dieron cuenta', 'dio cuenta'], partials: [] });
  assert.equal(await stateLine(page), 'Marked as your phraseUndo');
  assert.ok((await page.evaluate(() => window.__e2e.levelsOf('dio'))).every((l) => l === '0'), 'the words keep their own levels');
  await page.key('Escape');

  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.root()?.querySelectorAll('.hl-chunk[data-level="1"]').length >= 3, { timeout: 15_000, message: 'the chunks after a reload' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta', 'dieron cuenta', 'dio cuenta'], partials: [] });

  // The variant's places are listed on the phrase's own page in Vocabulary, with every other place of the phrase
  // (Context, Ane 10 Dec: every place the phrase panel counts), each wearing the phrase mark in its sentence.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  await page.clickButton('Sin darse cuenta', { within: '#vocab-panel .vb-phrases', partial: true });
  const places = await page.waitFor(() => {
    const rows = [...document.querySelectorAll('#vocab-panel .vt-phrase-place')];
    return rows.length > 0 ? rows.map((r) => ({ text: r.textContent, marked: r.querySelector('.vt-sentence-word')?.textContent ?? null })) : null;
  }, { message: 'the places on the phrase page' });
  const variant = places.find((p) => p.text === 'Tomás no se dio cuenta de nada hasta que se apagó la linterna.');
  assert.ok(variant, `the variant's sentence is listed (${places.map((p) => p.text).join(' | ')})`);
  assert.equal(variant.marked, 'dio cuenta', 'the variant wears the phrase mark in its sentence');
  assert.deepEqual(places.map((p) => p.marked).sort(), ['Sin darse cuenta', 'dieron cuenta', 'dio cuenta'].sort(), 'the three places drawn in the chapter');
}

export async function phoneNotTheSameStopsTheSuggestionWithUndo(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the partial matches drawn' });
  await define(page, 'dio', DIO);
  await page.clickButton('No, don’t suggest it here', { within: '.hl-popup' });
  // The pair dar + cuenta is not suggested again: both occurrences go.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length === 0, { message: 'the suggestion gone' });
  assert.equal(await stateLine(page), 'This won’t be suggested here againUndo');
  await page.clickButton('Undo', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the suggestion back after Undo' });
  await page.key('Escape');
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.root()?.querySelectorAll('.hl-partial').length >= 2, { timeout: 15_000, message: 'still suggested after a reload' });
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
