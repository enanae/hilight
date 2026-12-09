/**
 * The word panel's Forms tab shows the piece of the word's table that holds the form in the book (Ane, 9 Dec: "more
 * informative than just 'inflection of'"): the tense with this form picked out, and the form told in plain words.
 */
import assert from 'node:assert/strict';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

export const knownDefects = {};

const STARTER = (lang) => new URL(`../public/starters/${lang}.epub`, import.meta.url).pathname;
const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;

/** A phone with the language's starter book open, and the panel of `word` on its Forms tab. */
async function formsOf(ctx, lang, word, size = { width: 375, height: 812 }) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'upload screen' });
  await page.openBook(STARTER(lang), { timeout: 60_000 });
  const at = await page.evaluate((w) => {
    const span = window.__e2e.words().find((s) => s.textContent === w);
    span?.scrollIntoView({ block: 'center' });
    return span ? window.__e2e.rect(span) : null;
  }, word);
  assert.ok(at, `${word} is on the book's first page`);
  await page.settled({ atLeast: 400 });
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the panel for ${word}` });
  await page.waitFor(() => !window.__e2e.popup().querySelector('.hl-popup-loading'), { timeout: 30_000, message: 'the lookup finished' });
  if (size.mobile !== false) await page.wholeSheet();
  await page.clickButton('Forms', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.forms-card'), { message: 'the piece of the table', timeout: 20_000 });
  return page;
}

const shown = (page) =>
  page.evaluate(() => {
    const panel = window.__e2e.popup();
    return {
      what: panel.querySelector('.forms-what')?.textContent.trim(),
      title: panel.querySelector('.forms-card-title')?.textContent.trim(),
      picked: [...panel.querySelectorAll('.forms-card .forms-this')].map((el) => el.textContent.trim()),
      forms: [...panel.querySelectorAll('.forms-card-form')].map((el) => el.textContent.trim()),
      chips: panel.querySelector('.forms-chips') !== null,
    };
  });

export async function aVerbShowsItsTenseWithTheFormPickedOut(ctx) {
  const page = await formsOf(ctx, 'es', 'puedo');
  const got = await shown(page);
  assert.equal(got.title, 'Present (indicative)');
  assert.deepEqual(got.picked, ['puedo']);
  assert.deepEqual(got.forms, ['puedo', 'podemos', 'puedes', 'podéis', 'puede', 'pueden'], 'the singular beside the plural');
  assert.match(got.what, /puedo is the yo form of poder, in the present \(indicative\)\./);
  assert.equal(got.chips, false, 'the table stands in for the list of forms');
}

export async function aVagueDictionaryLineIsToldInPlainWords(ctx) {
  // The recorded dictionary says only "inflection of lesen".
  const got = await shown(await formsOf(ctx, 'de', 'lese'));
  assert.match(got.what, /lese is the ich form of lesen, in the present \(indicative\)\./);
}

export async function anAdjectiveShowsItsGrid(ctx) {
  const got = await shown(await formsOf(ctx, 'es', 'ocupadas'));
  assert.deepEqual(got.picked, ['ocupadas']);
  assert.match(got.what, /ocupadas is the feminine plural form of ocupado\./);
}

export async function aLaptopCardGrowsUpForTheWholeTenseAndKeepsItsControlsInPlace(ctx) {
  const page = await formsOf(ctx, 'es', 'puedo', { width: 1280, height: 800, mobile: false });
  await page.settled({ atLeast: 800 });
  const got = await page.evaluate(() => {
    const p = window.__e2e.popup();
    const body = p.querySelector('.hl-popup-body');
    return { cut: body.scrollHeight - body.clientHeight, tabs: Math.round(p.querySelector('.word-panel-tabs').getBoundingClientRect().top) };
  });
  assert.ok(got.cut <= 1, `the whole tense shows: ${got.cut} px cut`);
  await page.clickButton('Context', { within: '.hl-popup' });
  await page.settled({ atLeast: 800 });
  const back = await page.evaluate(() => Math.round(window.__e2e.popup().querySelector('.word-panel-tabs').getBoundingClientRect().top));
  assert.equal(back, got.tabs, 'the tabs stay where they were (press in place)');
}

export async function thePhonesFullPanelTabsAreWordsInALowerRow(ctx) {
  const page = await formsOf(ctx, 'de', 'lese');
  const got = await page.evaluate(() => {
    const p = window.__e2e.popup();
    const box = (el) => el.getBoundingClientRect();
    const controls = box(p.querySelector('.word-panel-controls'));
    return {
      band: Math.round(controls.bottom - controls.top),
      icons: [...p.querySelectorAll('.word-panel-tabs .place-tab-icon')].filter((el) => el.getClientRects().length > 0).length,
      words: [...p.querySelectorAll('.word-panel-tabs .place-tab')].map((el) => el.textContent.trim()),
    };
  });
  assert.deepEqual(got.words, ['Context', 'Define', 'Forms']);
  assert.equal(got.icons, 0, 'the tabs are their words alone');
  assert.ok(got.band <= 220, `the tabs, levels and moves take at most 220 px (were 240): ${got.band}`);
}
