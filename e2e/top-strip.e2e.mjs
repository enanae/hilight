/**
 * The top strip (top-strip.ts, BookStrip.tsx): the whole book's text in its levels, above the book's name, inside the
 * running head's own height. A mark of a common word grows its level's part; Settings turns it off.
 */
import assert from 'node:assert/strict';

/** The running head's box, the strip's box and each part's level and width share of the strip. */
const head = (page) =>
  page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
    };
    const strip = document.querySelector('.book-strip');
    return {
      head: box(document.querySelector('.running-head-title')),
      name: box(document.querySelector('#book-title')),
      strip: box(strip),
      parts: [...(strip?.querySelectorAll('i') ?? [])].map((i) => ({ level: i.dataset.level, share: parseFloat(i.style.width) / 100 })),
    };
  });

const scanned = (page) => page.waitFor(() => document.querySelector('.book-strip i') && !window.__e2e.busy(), { timeout: 30_000, message: 'the book counted and the strip drawn' });

export async function topStripShowsTheWholeBookAndGrowsWithAMark(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await scanned(page);
  const before = await head(page);
  // The head keeps its height (Ane, 14 Dec): the strip and the name both fit inside it.
  assert.ok(Math.abs(before.head.height - 32) < 1, `the head is as tall as before (${before.head.height})`);
  assert.ok(before.strip.top >= before.head.top && before.strip.bottom < before.name.top, `the strip above the name (${JSON.stringify(before)})`);
  assert.ok(before.name.bottom <= before.head.bottom + 0.5, `the name inside the head (${JSON.stringify(before.name)})`);
  assert.equal(before.parts[0]?.level, '2', 'Known first');

  // Marking a word that comes up often grows Known's part.
  const word = await page.wordRect('la');
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.clickButton('Known', { within: '.hl-popup' });
  await page.waitFor((was) => parseFloat(document.querySelector('.book-strip i[data-level="2"]')?.style.width ?? '0') > was * 100 + 0.5, { message: "Known's part grew" }, before.parts[0].share);
  const after = await head(page);
  assert.ok(Math.abs(after.head.height - before.head.height) < 0.5, 'the head did not grow');
  // The same count as the whole book counted again (known-share.ts), through Vocabulary's top line.
  const known = after.parts.find((part) => part.level === '2').share;
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await scanned(page);
  await page.waitFor(() => document.querySelector('#footline .footline-known'), { timeout: 30_000, message: '"% known" in the bottom bar' });
  const said = await page.evaluate(() => parseInt(document.querySelector('#footline .footline-known').textContent, 10));
  assert.equal(said, Math.round(known * 100), 'the strip and "% known" agree');
}

export async function topStripTurnsOffInSettings(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await scanned(page);
  const on = await head(page);
  await page.evaluate(() => localStorage.setItem('hilight-top-strip', 'hide'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#book-title')?.textContent && !window.__e2e.busy(), { timeout: 30_000, message: 'the book again' });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const off = await head(page);
  assert.equal(off.strip, null, 'no strip');
  assert.ok(Math.abs(off.head.height - on.head.height) < 0.5, 'the head as tall either way');
}
