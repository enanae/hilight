/**
 * R21 D (M4): the way home. The reader's ⋯ menu ends, at its far end, with a "Home" row wearing the Hi mark,
 * and the shelf under the book's name starts with a Start page tile with the same mark; on a computer, H. Each goes to
 * the start page, and the book keeps its place.
 */
import assert from 'node:assert/strict';

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);
const atStart = (page) => page.waitFor(() => window.__e2e.button('Continue reading') || null, { message: 'the start page', timeout: 15_000 });

export async function theMenuAndTheShelfLeadToTheStartPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openDesk();
  const row = await page.evaluate(() => {
    const home = [...document.querySelectorAll('#desk .desk-place')].at(-1);
    // On top of its own group: the group beside it has had one row more since the word panel got its row (2.6.0).
    const top = Math.min(...[...home.parentElement.children].map((p) => p.getBoundingClientRect().top));
    return { name: home.textContent, mark: home.querySelector('.home-mark .house-letters') !== null, atTop: home.getBoundingClientRect().top === top };
  });
  assert.deepEqual(row, { name: 'Home', mark: true, atTop: true }, 'Start page with the Hi mark heads the far group');
  await shot(page, 'menu-start-page');
  await page.clickButton('Home', { within: '#desk' });
  await atStart(page);

  // The shelf's first tile: the same mark and name.
  await page.clickButton('Continue reading');
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#btn-shelf') || null, { message: 'the book again' });
  const name = await page.evaluate(() => window.__e2e.rect(document.querySelector('#btn-shelf')));
  await page.click(name.x, name.y);
  await page.waitFor(() => document.querySelector('#shelf:not([hidden]) .shelf-tile'), { message: 'the shelf' });
  const tile = await page.evaluate(() => {
    const first = document.querySelector('#shelf .shelf-tile');
    return { name: first.textContent, mark: first.querySelector('.home-mark .house-letters') !== null };
  });
  assert.deepEqual(tile, { name: 'Home', mark: true }, 'the shelf starts with Start page');
  await shot(page, 'shelf-start-page');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#shelf[hidden]'), { message: 'the shelf folded' });

  // H on a computer.
  await page.key('h');
  await atStart(page);
  await page.close?.();
}
