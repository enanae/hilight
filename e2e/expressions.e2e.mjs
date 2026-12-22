/**
 * A word read inside a fixed expression (src/phrases/expressions.ts). Ane, 10 Dec: Practice asked "través" in "a través
 * del vidrio" as "bend, turn", the rare meaning its own entry has; the expression "a través de" means "across, through".
 * With E2E_SHOTS=<dir>, it leaves a picture of the panel, for a before-and-after.
 */
import assert from 'node:assert/strict';
import { pressPhraseCard } from './lib/phrase-card.mjs';

export const knownDefects = {};

export async function phoneAWordInAFixedExpressionShowsTheExpressionsMeaning(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishTraves);
  await page.waitForBook();
  const rect = await page.wordRect('través', 0, { scroll: true });
  assert.ok(rect, '"través" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /a través de/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the expression', timeout: 10_000 });
  // Once its own page has arrived, the word keeps its own definition on the line, and the card under it says what the
  // expression means (Ane, 18 Dec: a card alone left the word without its definition). Read before, the line is empty.
  const shown = await page.waitFor(() => {
    const panel = window.__e2e.popup();
    const line = panel?.querySelector('.word-panel-low-line')?.textContent ?? '';
    return /bend, turn/.test(line) && { card: panel.querySelector('.pattern-card')?.textContent ?? '' };
  }, { message: "the word's own definition on the line", timeout: 10_000 });
  assert.match(shown.card, /a través de.*through, via/, 'the card gives the meaning of the expression');
  assert.doesNotMatch(shown.card, /bend, turn/, 'and not the rare meaning of the word alone');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/traves-panel.png`);
  // Offered as a phrase is when its words are selected: its sheet, where a level saves it.
  await pressPhraseCard(page);
  await page.waitFor(() => /a través del/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the phrase sheet for the expression', timeout: 10_000 });
}
