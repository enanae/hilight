/**
 * Example sentences come from the story only (design check, 17 Dec 2026): in the Spanish starter book, whose title page
 * reads "Cuentos de Global Storybooks", Sort's cards never show the title page as the sentence for a common word such
 * as "de". The rule itself, for every place that picks a sentence, is tested in tests/story-blocks.test.ts.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const STARTER = new URL('../public/starters/es.epub', import.meta.url).pathname;

export async function sortNeverShowsTheTitlePage(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(STARTER);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Most common in this book'), { message: 'the start screen' });
  await page.clickButton('Most common in this book', { within: '.sort' });
  await page.evaluate(() => [...document.querySelectorAll('.modal button')].find((b) => /^Sort \d+ words/.test(b.textContent.trim()))?.click());
  const sentences = [];
  for (let i = 0; i < 6; i++) {
    const card = await page.waitFor(() => {
      const top = document.querySelector('.sort-pass .sort-card:not(.under)');
      return top ? { word: top.querySelector('.sort-word, h3, .sort-card-word')?.textContent ?? '', text: top.innerText } : null;
    }, { timeout: 15_000, message: `card ${i + 1}` });
    sentences.push(card.text);
    assert.ok(!card.text.includes('Global Storybooks'), `card ${i + 1} shows the title page as its sentence: ${card.text}`);
    await page.clickButton('Know it', { within: '.modal', partial: true });
    await page.waitFor((before) => document.querySelector('.sort-pass .sort-card:not(.under)')?.innerText !== before || document.querySelector('.sort-check, .sort-end'), { timeout: 10_000, message: 'the next card' }, card.text);
    if (await page.evaluate(() => !document.querySelector('.sort-pass .sort-card:not(.under)'))) break;
  }
  assert.ok(sentences.length >= 3, 'some cards were shown');
}
