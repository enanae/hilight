/**
 * A name on the phone's low line (17 Dec 2026, panel kinds on main): Tomás showed "el Tomás" and Ximena "la Ximena",
 * with Wiktionary's note in brackets on where the name came from ("[in turn from Basque]"). A name has no article,
 * also when the device kept its head facts from before, and the bracketed note is not shown.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const DEFINITION = 'a male given name from Hebrew [in turn from Aramaic], equivalent to English Thomas';

export async function aNameHasNoArticleAndNoOriginNote(ctx) {
  // Head facts kept on the device before the fix: Tomás's page, a masculine proper noun.
  const facts = [{ partOfSpeech: 'Proper noun', genders: ['m'], pluralNoun: false, plural: null, hanja: null }];
  const kept = JSON.stringify({ 'es\nTomás': facts, 'es\ntomás': facts });
  const page = await ctx.newPage();
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('hilight-head-facts-3', ${JSON.stringify(kept)});` });
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    if (!url.pathname.includes('/page/definition/')) return null;
    const word = decodeURIComponent(url.pathname.split('/').pop());
    if (word !== 'Tomás') return null;
    return [200, JSON.stringify({ es: [{ partOfSpeech: 'Proper noun', language: 'Spanish', definitions: [{ definition: DEFINITION, examples: [] }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('Tomás', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => /given name/.test(window.__e2e.popup()?.querySelector('.word-panel-low')?.textContent ?? '') || null, { message: 'the definition of Tomás on the low line' });
  await page.settled({ atLeast: 600 });
  const line = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    return {
      text: popup.querySelector('.word-panel-low')?.textContent ?? '',
      article: [...popup.querySelectorAll('.word-panel-low-article, .word-panel-low-article-inline')].map((el) => el.textContent),
    };
  });
  assert.deepEqual(line.article, [], `no article before the name (${line.text})`);
  assert.doesNotMatch(line.text, /\bel\s*Tomás/, 'not "el Tomás"');
  assert.doesNotMatch(line.text, /\[|in turn from/, `no note in brackets (${line.text})`);
  assert.match(line.text, /a male given name from Hebrew, equivalent to English Thomas/);
  await page.close();
}
