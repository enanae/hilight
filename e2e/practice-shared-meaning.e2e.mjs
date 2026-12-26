/**
 * Recognise never offers a wrong definition that lists one of the right one's meanings (Ane, 10 Dec: deslizar, "to slip
 * (to give discreetly)", had "to pass, to hand, to slip" as a wrong option, and picking it was marked wrong). Four verbs
 * are saved; deslizar's card offers the other two that share nothing with it.
 *
 * E2E_SHOTS=<dir> also writes a screenshot there; E2E_THEME=sepia|dark takes it in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;

const verb = (definition) => ({ es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition, examples: [] }] }] });
const VERBS = {
  deslizaba: verb('to slip (to give discreetly)'),
  pasaba: verb('to pass, to hand, to slip'),
  subía: verb('to go up or come up'),
  comía: verb('to eat'),
};

export async function recogniseNeverOffersASharedMeaning(ctx) {
  const before = Object.fromEntries(Object.keys(VERBS).map((w) => [w, ctx.fixtures.definitions[w]]));
  Object.assign(ctx.fixtures.definitions, VERBS);
  try {
    await deslizarCard(ctx);
  } finally {
    for (const [w, d] of Object.entries(before)) {
      if (d === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = d;
    }
  }
}

async function deslizarCard(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanishDeslizar);
  for (const word of Object.keys(VERBS)) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  const offered = {};
  for (let n = 0; n < Object.keys(VERBS).length; n++) {
    await page.waitFor(() => document.querySelector('.practice-choice:not(:disabled)'), { timeout: 15_000, message: 'a Recognise card' });
    const card = await page.evaluate(() => ({
      word: document.querySelector('.practice-card .practice-word')?.textContent.trim(),
      choices: [...document.querySelectorAll('.practice-choice .practice-choice-text')].map((c) => c.textContent),
    }));
    offered[card.word] = card.choices;
    if (card.word === 'deslizaba' && shotsDir) await page.screenshot(join(shotsDir, `${process.env.E2E_THEME ? `${process.env.E2E_THEME}-` : ''}deslizar.png`));
    await page.key('1');
    await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
    await page.key('Enter');
  }
  assert.ok(offered.deslizaba, 'deslizaba had a Recognise card');
  assert.deepEqual(offered.deslizaba.slice().sort(), ['to eat', 'to go up or come up', 'to slip (to give discreetly)']);
  assert.ok(!offered.pasaba.includes('to slip (to give discreetly)'), 'and pasaba never offers deslizar\'s');
}
