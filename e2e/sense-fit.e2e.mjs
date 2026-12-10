/**
 * Follow-up F1, with a stand-in for the browser's own translator (word by word, from a small list):
 * - The low panel's line shows the definition the sentence's translation fits: "era" in "la letra era elegante" is
 *   "was", a form of "be", so ser's "to be" is shown, not the noun "era, age"; the line names ser.
 * - A word with no dictionary entry shows its part of the sentence's translation, labelled as a machine translation.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** The stand-in translator: each word through the list, others as they are. */
const TRANSLATOR = `
  const WORDS = { el: 'the', sobre: 'envelope', estaba: 'was', 'húmedo': 'damp', y: 'and', la: 'the', letra: 'handwriting', era: 'was', elegante: 'elegant', casi: 'almost', demasiado: 'too', cuidadosa: 'careful' };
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

const SER = {
  es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition: 'to be (essentially or identified as)' }, { definition: 'to happen, to take place' }] }],
};

async function openBook(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

async function define(page, text) {
  const rect = await page.wordRect(text, 0, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const fresh = await page.wordRect(text, 0);
  await page.longPress(fresh.x, fresh.y);
  await page.waitFor((t) => window.__e2e.popupLabel() === `Definition of ${t}`, { message: `the panel of ${text}` }, text);
}

export async function phoneTheLineShowsTheDefinitionTheTranslationFits(ctx) {
  const saved = ctx.fixtures.definitions.ser;
  ctx.fixtures.definitions.ser = SER;
  try {
    const page = await openBook(ctx);
    await define(page, 'era');
    await page.waitFor(() => /to be/.test(window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent ?? ''), {
      message: 'the line shows "to be"',
      timeout: 8000,
    });
    const shown = await page.evaluate(() => ({
      sense: window.__e2e.popup().querySelector('.word-panel-low-gloss').textContent,
      head: window.__e2e.popup().querySelector('.word-panel-low-base')?.textContent ?? null,
    }));
    assert.doesNotMatch(shown.sense, /era, age/);
    assert.equal(shown.head, 'ser', 'the line names the dictionary form');
    await page.close();
  } finally {
    if (saved === undefined) delete ctx.fixtures.definitions.ser;
    else ctx.fixtures.definitions.ser = saved;
  }
}

export async function phoneWordWithoutAnEntryShowsItsPartOfTheTranslation(ctx) {
  const page = await openBook(ctx);
  await define(page, 'húmedo');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss .from-sentence') !== null, { message: 'the machine translation', timeout: 8000 });
  const text = await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-gloss').textContent);
  assert.match(text, /damp/, `the word's part of the translation (${text})`);
  assert.match(text, /From the sentence translation/, "labelled as coming from the sentence translation");
  await page.close();
}
