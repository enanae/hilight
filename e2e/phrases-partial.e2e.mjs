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
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La montaña', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'chapter three shown' });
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
  // The sheet is placed in the frame after it opens.
  await sleep(150);
}

async function choose(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.status-choice button') ?? [])].find((x) => window.__e2e.text(x).trim() === n);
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

/** Save "Sin darse cuenta" as Learning from a drag over its words; with `aside`, set those words aside first. */
async function saveTheExpression(page, { aside = [], mobile = true } = {}) {
  const words = await wordsFrom(page, 'Sin', 3);
  assert.deepEqual(words.map((w) => w.text), ['Sin', 'darse', 'cuenta']);
  await select(page, words, mobile);
  if (aside.length > 0) {
    // The "Set aside" links show once the menu's "Set words aside" is chosen.
    assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.phrase-word-set-aside')), null, 'no "Set aside" before the menu');
    await page.clickButton('More', { within: '.hl-popup' });
    await page.clickButton('Set words aside', { within: '.hl-popup', partial: true });
  }
  for (const word of aside) {
    const rect = await page.waitFor(
      (w) => {
        const line = [...window.__e2e.popup().querySelectorAll('.phrase-words > li')].find((li) => li.querySelector('.phrase-word-head')?.textContent.startsWith(w));
        const button = line?.querySelector('.phrase-word-set-aside');
        // The sheet's body scrolls: the line is brought into its view first.
        button?.scrollIntoView({ block: 'nearest' });
        return button ? window.__e2e.rect(button) : null;
      },
      { message: `the "Set aside" button of ${word}` },
      word,
    );
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => [...window.__e2e.popup().querySelectorAll('.phrase-word-aside .phrase-word-head')].some((h) => h.textContent.startsWith(w)), { message: `${word} set aside` }, word);
  }
  await choose(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the saved phrase drawn as a chunk' });
}

/** Long-press a word and wait for its definition. */
async function define(page, word, nth = 0) {
  const rect = await page.wordRect(word, nth, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor((w) => window.__e2e.popupLabel() === `Definition of ${w}`, { message: `the definition of ${word}` }, word);
}

const stateLine = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.hl-popup-state')?.textContent ?? null);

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
  assert.equal(await stateLine(page), 'Like your phrase: Sin darse cuentaSame expressionNot the same');
  await page.key('Escape');
  await define(page, 'cuenta', 2);
  assert.match(await stateLine(page), /^Like your phrase: Sin darse cuenta/);
  await page.clickButton('Sin darse cuenta', { within: '.hl-popup-state' });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Sin darse cuenta', { message: 'the saved phrase opened' });
  await page.key('Escape');

  // Selecting those words as a phrase says the same in the sheet.
  await select(page, await wordsFrom(page, 'dio', 2, DIO));
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: dio cuenta');
  assert.match(await stateLine(page), /^Like your phrase: Sin darse cuenta/);
}

export async function phoneSameExpressionMakesFullChunksThatSurviveAReload(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the partial matches drawn' });
  await define(page, 'dio', DIO);
  await page.clickButton('Same expression', { within: '.hl-popup' });
  // "dio cuenta" and the third inflection, "dieron cuenta", are full chunks; the undo is in the state line.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length === 0, { message: 'no partial match left' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta', 'dieron cuenta', 'dio cuenta'], partials: [] });
  assert.equal(await stateLine(page), 'Kept as the same expressionUndo');
  assert.ok((await page.evaluate(() => window.__e2e.levelsOf('dio'))).every((l) => l === '0'), 'the words keep their own levels');
  await page.key('Escape');

  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.root()?.querySelectorAll('.hl-chunk[data-level="1"]').length >= 3, { timeout: 15_000, message: 'the chunks after a reload' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta', 'dieron cuenta', 'dio cuenta'], partials: [] });

  // The variant shows under the phrase in the vocabulary panel.
  await page.clickButton('Vocab');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel' });
  const row = await page.waitFor(() => document.querySelector('#vocab-panel .vb-phrase-variant')?.textContent ?? null, { message: 'the variant under the phrase' });
  assert.equal(row, 'Also as dio cuentaTomás no se dio cuenta de nada hasta que se apagó la linterna.');
}

export async function phoneNotTheSameStopsTheSuggestionWithUndo(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page);
  await page.tapOutsidePopup();
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the partial matches drawn' });
  await define(page, 'dio', DIO);
  await page.clickButton('Not the same', { within: '.hl-popup' });
  // The pair dar + cuenta is not suggested again: both occurrences go.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length === 0, { message: 'the suggestion gone' });
  assert.equal(await stateLine(page), 'Not suggested here againUndo');
  await page.clickButton('Undo', { within: '.hl-popup-state' });
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'the suggestion back after Undo' });
  await page.key('Escape');
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.root()?.querySelectorAll('.hl-partial').length >= 2, { timeout: 15_000, message: 'still suggested after a reload' });
}

export async function phoneSettingAWordAsideMakesTheRestTheExpression(ctx) {
  const page = await openChapterThree(ctx);
  await saveTheExpression(page, { aside: ['Sin'] });
  await page.tapOutsidePopup();
  // The expression is "darse cuenta": it matches in full wherever dar and cuenta follow each other.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-chunk').length >= 3, { message: 'the expression drawn in full' });
  assert.deepEqual(await drawn(page), { chunks: ['darse cuenta', 'dieron cuenta', 'dio cuenta'], partials: [] });

  // Brought back, the phrase is "Sin darse cuenta" again and the others are partial matches.
  const sin = await page.wordRect('Sin', 0, { scroll: true });
  await page.longPress(sin.x, sin.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of Sin', { message: 'the definition of sin (outside the chunk)' });
  await page.key('Escape');
  await select(page, await wordsFrom(page, 'Sin', 3));
  // In the sheet's scrolling body: brought into its view first.
  // Each is named with its word ("Bring back darse"), so that a screen reader tells them apart.
  await page.waitFor(() => window.__e2e.button('Bring back', document.querySelector('.hl-popup'), true)?.scrollIntoView({ block: 'nearest' }) ?? window.__e2e.button('Bring back', document.querySelector('.hl-popup'), true), { message: 'Bring back' });
  assert.match(await page.evaluate(() => window.__e2e.button('Bring back', document.querySelector('.hl-popup'), true).getAttribute('aria-label')), /^Bring back \S+/);
  await page.clickButton('Bring back', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-partial').length >= 2, { message: 'partial matches again' });
  assert.deepEqual(await drawn(page), { chunks: ['Sin darse cuenta'], partials: ['dieron cuenta', 'dio cuenta'] });
}

export async function desktopEscapeInFixThisWordGoesBackToTheWord(ctx) {
  const page = await openChapterThree(ctx, DESKTOP);
  const rect = await page.wordRect('cabaña', 0, { scroll: true });
  await page.rightClick(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of cabaña', { message: 'the definition of cabaña' });
  await page.clickButton('More', { within: '.hl-popup' });
  await page.clickButton('Fix this word', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.hl-popup .word-fix'), { message: 'Fix this word open' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.hl-popup .word-fix'), { message: 'back to the definition' });
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Definition of cabaña');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'a second Escape closes it' });
}
