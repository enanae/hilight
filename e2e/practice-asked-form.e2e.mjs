/**
 * Produce names the form its gap asks for (Ane, 10 Dec: "tengo" also fit "No ___ nada que hacer aquí", which asked
 * for "tenemos"), with the real Spanish form tables: hablar saved from the book and set at Produce, so the session is
 * one Produce card for "hablaba". The gap says "yo, él · imperfect" before the word shows; once it shows, the
 * imperfect stands under it with hablaba picked out.
 *
 * E2E_SHOTS=<dir> also writes screenshots there; E2E_THEME=sepia|dark takes them in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

/** Written for the settings tests started with before 7 Dec 2026 (a tap changes the level), as practice.e2e.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;
const shot = (page, name) => (shotsDir ? page.screenshot(join(shotsDir, `${process.env.E2E_THEME ? `${process.env.E2E_THEME}-` : ''}${name}.png`)) : Promise.resolve());

/** A stand-in for the browser's translator: each word through the list, others as they are (as sense-fit.e2e.mjs). */
const TRANSLATOR = `
  const WORDS = { su: 'his', hermano: 'brother', hablaba: 'spoke', poco: 'little' };
  globalThis.Translator = {
    availability: async () => 'available',
    create: async () => ({
      translate: async (text) => text.split(/(\\s+)/).map((w) => {
        const m = w.match(/^([\\p{L}]+)(.*)$/u);
        if (!m) return w;
        const t = WORDS[m[1].toLowerCase()];
        return (t === undefined ? m[1] : t) + m[2];
      }).join(''),
    }),
  };
`;

/** Open the Spanish book, save hablaba as Learning and set hablar at Produce (stored code 2, src/practice/steps.ts). */
async function oneProduceCard(page, ctx, { record = { box: 1, due: 0, step: 2, level: 1 }, chapter = null, translator = false } = {}) {
  if (translator) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  // The table of forms is indexed in a worker since PR 834 and can come after the first tap: wait until it is in use
  // (the app measures its load as "hilight forms es"), so that hablaba is saved under hablar, where its record is.
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('hablaba', 0, { scroll: true });
  assert.ok(rect, '"hablaba" is in the chapter');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('hablaba')[0] === '1', { message: '"hablaba" set to Learning' });
  if (chapter) await page.goToChapter(chapter);
  await page.evaluate((hablar) => localStorage.setItem('hilight-practice', JSON.stringify({ es: { hablar } })), record);
  await page.evaluate(() => document.querySelector('#btn-practice')?.click());
  if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 1 word', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card .practice-meaning:not(.hl-placeholder)'), { timeout: 15_000, message: 'a Produce card' });
}

async function asksForTheForm(page) {
  await page.waitFor(() => document.querySelector('.practice-blank-hint'), { message: 'the hint in the gap' });
  // The persons as chips, the tense in words (tense-hint round, 10 Dec).
  const hint = await page.evaluate(() => ({
    persons: [...document.querySelectorAll('.practice-person')].map((chip) => chip.textContent),
    form: document.querySelector('.practice-blank-form')?.textContent,
    said: document.querySelector('.practice-blank').getAttribute('aria-label'),
  }));
  assert.deepEqual(hint, { persons: ['yo', 'él'], form: 'imperfect', said: 'missing word, yo, él · imperfect' });
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.practice-sentence').textContent), /hablaba/, 'the word stays hidden');
  // The hint fits in its line: the gap is no wider than the card.
  const fits = await page.evaluate(() => {
    const gap = document.querySelector('.practice-blank').getBoundingClientRect();
    const card = document.querySelector('.practice-card').getBoundingClientRect();
    return gap.left >= card.left - 1 && gap.right <= card.right + 1;
  });
  assert.ok(fits, 'the gap fits the card');
}

async function showsTheTense(page) {
  await page.clickButton('Show the word', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-answer .forms-card'), { message: 'the tense with the answer' });
  const card = await page.evaluate(() => ({
    title: document.querySelector('.practice-answer .forms-card-title').textContent,
    picked: [...document.querySelectorAll('.practice-answer .forms-this')].map((e) => e.textContent),
    sentence: document.querySelector('.practice-sentence').textContent,
  }));
  assert.equal(card.title, 'Imperfect (indicative)');
  assert.deepEqual(card.picked, ['hablaba', 'hablaba'], 'hablaba picked out for yo and for él');
  assert.match(card.sentence, /hablaba/);
}

export async function produceNamesTheFormOnAPhone(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await oneProduceCard(page, ctx);
  await asksForTheForm(page);
  await shot(page, 'phone-front');
  await showsTheTense(page);
  await shot(page, 'phone-shown');
}

export async function produceNamesTheFormOnALaptop(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, formTables: 'real' });
  await oneProduceCard(page, ctx);
  await asksForTheForm(page);
  await shot(page, 'laptop-front');
  await showsTheTense(page);
  await shot(page, 'laptop-shown');
}

/** The one hint: a button under the sentence that shows the sentence in English and leaves the word hidden. */
async function hintShowsTheSentence(page) {
  await page.clickButton('Show a hint', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-hint-word'), { message: 'the sentence in English, the word picked out' });
  const english = await page.evaluate(() => ({ text: document.querySelector('.practice-hint').textContent, word: document.querySelector('.practice-hint-word').textContent }));
  assert.deepEqual(english, { text: 'his brother Tomás spoke little.', word: 'spoke' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-hint-button')), null, 'the button gives way to the hint');
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.practice-sentence').textContent), /hablaba/, 'the word stays hidden');
  assert.equal(await page.evaluate(() => document.querySelector('.practice-answer')), null, 'the hint grades nothing');
}

export async function produceHintOnAPhone(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await oneProduceCard(page, ctx, { translator: true });
  await asksForTheForm(page);
  await hintShowsTheSentence(page);
  await shot(page, 'phone-hint');
}

/**
 * Rotating forms (Ane, 10 Dec): hablaba was answered right last time, and the reader has read on to the chapter with
 * "hablando": the card asks for hablando, a form met in the chapters read, not hablaba again.
 */
export async function produceAsksForAnotherFormMet(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await oneProduceCard(page, ctx, { record: { box: 1, due: 0, step: 2, level: 1, forms: { hablaba: 'r' }, lastForm: 'hablaba' }, chapter: 'El puente' });
  await page.waitFor(() => document.querySelector('.practice-blank-hint'), { message: 'the hint in the gap' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-blank-form')?.textContent), 'gerund');
  await shot(page, 'phone-rotated');
  await page.clickButton('Show the word', { within: '.practice' });
  assert.match(await page.evaluate(() => document.querySelector('.practice-sentence').textContent), /hablando/);
  await page.clickButton('Knew it', { within: '.practice', partial: true });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-practice')).es.hablar);
  assert.deepEqual(kept.forms, { hablaba: 'r', hablando: 'r' });
  assert.equal(kept.lastForm, 'hablando');
}
