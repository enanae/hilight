/**
 * Headings and the even right edge (bug check, 4 Dec): with the text justified (the default on a computer), a
 * chapter's heading is not spread over its lines; a heading the book aligns itself keeps that alignment.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

const POTTER = new URL('../public/starters/en.epub', import.meta.url).pathname;

export async function headingsAreNotJustifiedWithTheText(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(POTTER);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.root()?.querySelector('[data-hl-probed]'), { message: 'the book' });
  const aligns = await page.evaluate(() => {
    const root = window.__e2e.root();
    const of = (sel) => getComputedStyle(root.querySelector(sel)).textAlign;
    return { text: of('p'), headings: [...root.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => getComputedStyle(h).textAlign) };
  });
  assert.equal(aligns.text, 'justify', 'the text is justified on a computer');
  assert.ok(aligns.headings.length > 2, 'the book has headings');
  assert.ok(!aligns.headings.includes('justify'), `no heading is justified (${aligns.headings.join(', ')})`);
  assert.ok(aligns.headings.includes('center'), "the book's own centred title stays centred");
  await page.close();
}
