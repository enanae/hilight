/**
 * A word has the same definition everywhere (src/app/shown-definition.ts): the one the word panel showed in its sentence
 * is the one in Vocabulary's list, on the word's page and on its Practice card. "letra" in "la letra era elegante" is
 * "handwriting", by the sentence's translation; the dictionary's first is "letter", which Vocabulary showed until
 * 25 Dec 2026. With a stand-in for the browser's own translator, as in sense-fit.e2e.mjs.
 */
import assert from 'node:assert/strict';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** Translates the sentence of "letra" and that sentence without the word. */
const TRANSLATOR = `
  globalThis.Translator = {
    availability: async () => 'available',
    create: async () => ({ translate: async (text) => (/letra/u.test(text) ? 'the handwriting was elegant' : 'the was elegant') }),
  };
`;

const LETRA = { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'letter (of the alphabet)' }, { definition: 'handwriting' }] }] };

export async function phoneVocabularyAndPracticeShowTheDefinitionOfTheWordPanel(ctx) {
  const saved = ctx.fixtures.definitions.letra;
  ctx.fixtures.definitions.letra = LETRA;
  try {
    const page = await ctx.newPage(PHONE);
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.wordRect('letra', 0, { scroll: true });
    await page.settled();
    const at = await page.wordRect('letra', 0);
    await page.longPress(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent.includes('handwriting'), { message: 'the panel shows "handwriting"', timeout: 8000 });
    await page.clickButton('Learning', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.levelsOf('letra')[0] === '1', { message: '"letra" is Learning' });
    // What is kept with the look-up is written a moment later: it must be there after the app is opened again.
    await page.waitFor(() => localStorage.getItem('hilight-encounters')?.includes('handwriting'), { message: 'the definition is kept' });

    await page.openPlace('Vocabulary');
    const row = await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vb-row')].find((one) => one.dataset.key === 'letra')?.textContent ?? null, { message: 'the row of "letra"' });
    assert.match(row, /handwriting/, `the list: ${row}`);
    await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].find((one) => one.dataset.key === 'letra').querySelector('.vb-row-btn').click());
    const head = await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-head')?.textContent ?? null, { message: 'the page of "letra"' });
    assert.match(head, /handwriting/, `the word's page: ${head}`);

    await page.reload();
    await page.openPlace('Practice');
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
    await chooseDueOrNew(page);
    await page.clickButton('Start with 1 word', { within: '.practice' });
    // The card offers definitions to pick from once other words' are known on this device, and shows its own until then.
    const card = await page.waitFor(() => {
      const show = document.querySelector('.practice .practice-show');
      if (show) return void show.click();
      return document.querySelector('.practice-card .practice-def-main, .practice-choices:not(.practice-choices-waiting)')?.textContent;
    }, { message: 'the definition on the card' });
    assert.match(card, /handwriting/, `the Practice card: ${card}`);
    assert.doesNotMatch(card, /letter/, `the Practice card: ${card}`);
    await page.close();
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions.letra;
    else ctx.fixtures.definitions.letra = saved;
  }
}
