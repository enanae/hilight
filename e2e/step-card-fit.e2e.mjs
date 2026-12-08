/**
 * Press in place while stepping with Next on a laptop, when the next word's card needs more room than the box it keeps
 * (fit check, 8 Dec 2026). Run with a new reader's settings, as the screenshot library's "review" scene is.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function openBook(ctx, path, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(path);
  return page;
}

export async function nextStaysPutWhenTheNextWordsCardNeedsMoreRoom(ctx) {
  // Fit check (8 Dec): stepping with Next, the card keeps the box it had, so that Next stays under the pointer (press
  // in place). A word with no definition then had "Look it up online / Add my own" half under the fade. The card now
  // grows upwards for its body, the book scrolling the word up when the card is under it, and Next does not move.
  const page = await openBook(ctx, ctx.books.spanish, { width: 1280, height: 800, mobile: false });
  // As the screenshot library's "review" scene: a word a third of the way down the screen, its card under it, then Next.
  // casa has a definition (house, home), and the words after it in the test dictionary have none.
  const start = await page.wordRect('casa', 3, { scroll: true });
  await page.evaluate((y) => window.__e2e.scroller().scrollBy(0, y), start.y - 260);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 400)));
  const casa = await page.wordRect('casa', 3);
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => /house/.test(window.__e2e.popup()?.textContent ?? '') && window.__e2e.popup().querySelector('[aria-label="Next word"]'), { message: 'the card of "casa"' });
  const wait = (ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
  await wait(500);
  let next = await page.buttonCenter('Next word', { within: '.hl-popup' });
  let checked = 0;
  for (let i = 0; i < 12; i++) {
    await page.click(next.x, next.y);
    await wait(700);
    const now = await page.buttonCenter('Next word', { within: '.hl-popup' });
    const kept = Math.abs(now.x - next.x) < 1 && Math.abs(now.y - next.y) < 1;
    const fit = await page.evaluate(() => {
      const popup = window.__e2e.popup();
      const body = popup.querySelector('.hl-popup-body');
      return { hidden: body.scrollHeight - body.clientHeight, height: popup.getBoundingClientRect().height, none: popup.querySelector('.here-actions') !== null };
    });
    if (kept && fit.none) {
      checked++;
      // The card shows its whole body, or has grown as tall as a card may be (60 % of the visible height).
      assert.ok(fit.hidden <= 1 || fit.height >= 0.6 * 800 - 1, `step ${i + 1}: the card grows for its body (${fit.hidden} px hidden, card ${fit.height} px)`);
    }
    assert.ok(kept, `step ${i + 1}: Next stays put (moved ${now.x - next.x}, ${now.y - next.y})`);
    next = now;
  }
  assert.ok(checked > 0, 'at least one step kept its card for a word with no definition');
  // The word stays clear above its card.
  const word = await page.evaluate(() => document.querySelector('.book-host').shadowRoot.querySelector('.hl-word-selected, .hl-focus, .hl-active')?.getBoundingClientRect().bottom ?? null);
  const top = await page.evaluate(() => window.__e2e.popup().getBoundingClientRect().top);
  if (word !== null) assert.ok(word <= top, `the word stays clear of its card (${word} vs ${top})`);
}
