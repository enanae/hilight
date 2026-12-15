/**
 * A Norwegian spelling that is a noun's form and a verb's (frykter: the plural of frykt, fear, or "fears") is read by
 * the word before it, as counted in real text (12 Dec, the noun-after and verb-after lists of
 * tools/build-grammar-words.ts): after "Regjeringen" it is the verb. Before, the panel showed the noun. CLASS_SHOTS=dir
 * saves a picture, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const entry = (lines) => ({ nb: lines.map(([partOfSpeech, definition]) => ({ partOfSpeech, language: 'Norwegian Bokmål', definitions: [{ definition, examples: [] }] })) });

export async function aNounOrVerbSpellingIsReadByTheWordBefore(ctx) {
  const definitions = ctx.fixtures.definitions;
  const added = {
    frykter: entry([['Noun', 'indefinite plural of frykt'], ['Verb', 'present of frykte']]),
    frykt: entry([['Noun', 'fear']]),
    frykte: entry([['Verb', 'to fear']]),
  };
  Object.assign(definitions, added);
  try {
    const page = await ctx.newPage({ width: 390, height: 760, formTables: 'real' });
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.norwegianNounOrVerb);
    const rect = await page.wordRect('frykter', 0, { scroll: true });
    assert.ok(rect, 'frykter is on the page');
    await page.longPress(rect.x, rect.y);
    const line = '.hl-popup .word-panel-low-row > .word-panel-low-gloss';
    await page.waitFor((selector) => document.querySelector(selector)?.textContent.trim() || null, { timeout: 15_000, message: 'the definition of frykter' }, line);
    await page.settled({ atLeast: 400 });
    if (process.env.CLASS_SHOTS) await page.screenshot(`${process.env.CLASS_SHOTS}/frykter.png`);
    const text = await page.evaluate((selector) => document.querySelector(selector)?.textContent ?? '', line);
    assert.match(text, /frykte|to fear/u, `the verb's definition (${text})`);
    await page.close();
  } finally {
    for (const word of Object.keys(added)) delete definitions[word];
  }
}
