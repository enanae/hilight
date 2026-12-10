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

/** Open the Spanish book, save hablaba as Learning and set hablar at Produce (stored code 2, src/practice/steps.ts). */
async function oneProduceCard(page, ctx) {
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  const rect = await page.wordRect('hablaba', 0, { scroll: true });
  assert.ok(rect, '"hablaba" is in the chapter');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('hablaba')[0] === '1', { message: '"hablaba" set to Learning' });
  await page.evaluate(() => localStorage.setItem('hilight-practice', JSON.stringify({ es: { hablar: { box: 1, due: 0, step: 2, level: 1 } } })));
  await page.evaluate(() => document.querySelector('#btn-practice')?.click());
  if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 1 word', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card .practice-meaning:not(.hl-placeholder)'), { timeout: 15_000, message: 'a Produce card' });
}

async function asksForTheForm(page) {
  const hint = await page.waitFor(() => document.querySelector('.practice-blank-hint')?.textContent ?? null, { message: 'the hint in the gap' });
  assert.equal(hint, 'yo, él · imperfect');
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
