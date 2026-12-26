/** A level given while trying out taps in Settings is a real change. */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/**
 * R16 S1: a word given a level while trying Taps in Settings is a real change. Its mark shows it; no message follows a
 * level (Ane, 9 Dec), and a second tap changes it again.
 */
export async function phoneALevelSetWhileTryingTapsIsSaid(ctx) {
  // A reader who has set a tap to mark a word, so that a tap on the card gives it a level.
  const page = await openTestBook(ctx, { gestures: 'ring' });
  await openSettingsAt(page, 'try', 'page');
  // The card's text is set in a shadow root, as the book's is.
  const WORDS = `[...(document.querySelector('.book-card-text > div')?.shadowRoot?.querySelectorAll('.hl-word[data-word]') ?? [])]`;
  await page.waitFor(`${WORDS}.length > 0`, { message: "the card's words" });
  const target = await page.evaluate(() => {
    const word = [...document.querySelector('.book-card-text > div').shadowRoot.querySelectorAll('.hl-word[data-word]')].find((w) => w.dataset.level === '0' && w.getBoundingClientRect().height > 0);
    const box = word.getBoundingClientRect();
    return { word: word.dataset.word, x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  // Taps set to "Marks it": a tap on an unknown word makes it Learning.
  await page.click(target.x, target.y);
  await page.waitFor((word) => document.querySelector('.book-card-text > div').shadowRoot.querySelector(`[data-word="${word}"]`)?.dataset.level === '1', { message: 'the word is Learning' }, target.word);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.toast, .placed-message').length), 0, 'no message after a level');
  await shot(page, 'try-taps-said');
  await page.close();
}
