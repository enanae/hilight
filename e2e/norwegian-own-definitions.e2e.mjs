/**
 * Common Norwegian words English Wiktionary has no entry for (nødt, dit, tvert, samvittighet) have English
 * definitions of the app's own, written from Bokmålsordboka (12 Dec, src/dictionary/word-glosses.ts). Before, the word
 * panel said it found no definition. OWN_SHOTS=dir saves a picture, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function definitionOf(page, word, shot) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  assert.ok(rect, `${word} is on the page`);
  await page.longPress(rect.x, rect.y);
  const line = '.hl-popup .word-panel-low-row > .word-panel-low-gloss';
  await page.waitFor((selector) => document.querySelector(selector)?.textContent.trim() || null, { timeout: 15_000, message: `the definition of ${word}` }, line);
  await page.settled();
  if (shot && process.env.OWN_SHOTS) await page.screenshot(`${process.env.OWN_SHOTS}/${shot}.png`);
  const text = await page.evaluate((selector) => document.querySelector(selector)?.textContent ?? '', line);
  await page.keyboard?.press?.('Escape');
  return text;
}

export async function aWordWiktionaryLacksHasADefinition(ctx) {
  const page = await ctx.newPage({ width: 390, height: 760, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.norwegianOwnGlosses);
  assert.match(await definitionOf(page, 'samvittighet', 'samvittighet'), /conscience/u);
  assert.match(await definitionOf(page, 'dit', null), /there/u);
  await page.close();
}
