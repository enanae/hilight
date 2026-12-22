/**
 * "No definition found" never shows while the sentence translation can stand in (Ane, 10 Dec 2026: acordarse showed
 * "acordar · No definition found"). Wiktionary has acordarse only as "verb form of acordar", and acordar's own page
 * could not be fetched: the entry said whose form the word is and nothing it means.
 * - The low panel shows the word's part of the sentence translation instead.
 * - The half-empty entry is not kept: the next look fetches the dictionary form again.
 * With a stand-in for the browser's own translator (word by word, from a small list), as in sense-fit.e2e.mjs.
 * SHOT_DIR=<dir> saves the low panel as stand-in.png there.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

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

/** Wiktionary's markup for a line that only says whose form the word is. */
const formOf = (link) =>
  `<span class="form-of-definition use-with-mention">verb form of <span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/${link}">${link}</a></i></span></span>`;

export async function phoneLowPanelStandsInWhenTheDictionaryFormCouldNotBeFetched(ctx) {
  const saved = { word: ctx.fixtures.definitions['húmedo'], lemma: ctx.fixtures.definitions.humedecer };
  ctx.fixtures.definitions['húmedo'] = { es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition: formOf('humedecer') }] }] };
  ctx.fixtures.definitions.humedecer = 429;
  try {
    const page = await ctx.newPage(PHONE);
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.spanish);
    const rect = await page.wordRect('húmedo', 0, { scroll: true });
    assert.ok(rect, '"húmedo" is in the book');
    await new Promise((resolve) => setTimeout(resolve, 150));
    const fresh = await page.wordRect('húmedo', 0);
    await page.longPress(fresh.x, fresh.y);
    await page.waitFor(() => /damp/.test(document.querySelector('.word-panel-low-line')?.textContent ?? ''), {
      message: 'the low panel shows "damp" from the sentence translation',
      timeout: 8000,
    });
    const line = await page.evaluate(() => document.querySelector('.word-panel-low-line').textContent);
    assert.doesNotMatch(line, /No definition was found./);
    if (process.env.SHOT_DIR) await page.screenshot(join(process.env.SHOT_DIR, 'stand-in.png'));
    await page.close();
  } finally {
    for (const [key, value] of [['húmedo', saved.word], ['humedecer', saved.lemma]]) {
      if (value === undefined) delete ctx.fixtures.definitions[key];
      else ctx.fixtures.definitions[key] = value;
    }
  }
}
