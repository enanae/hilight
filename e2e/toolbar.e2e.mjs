/** The reader's toolbar at the bottom of a phone screen (Settings, "Toolbar at the bottom"). */
import assert from 'node:assert/strict';

const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

/** The toolbar's and the count bar's boxes, and the viewport's height. */
const bars = (page) =>
  page.evaluate(() => {
    const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    return {
      toolbar: box(document.querySelector('.reader-toolbar').getBoundingClientRect()),
      counts: box(document.querySelector('#bottom-bar').getBoundingClientRect()),
      scroller: box(window.__e2e.scroller().getBoundingClientRect()),
      height: innerHeight,
    };
  });

export async function toolbarAtTheBottomOnAPhone(ctx) {
  // The same book with the setting off, for the height of the text.
  const top = await ctx.newPage();
  await top.goto(ctx.appUrl);
  await top.openBook(ctx.books.spanish);
  const before = await bars(top);
  assert.ok(before.toolbar.bottom < before.height / 4, `by default the toolbar is at the top (${before.toolbar.bottom})`);

  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-toolbar-bottom', 'on'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  assert.ok(await page.evaluate(() => document.querySelector('.app.toolbar-bottom') !== null), 'the app container has the class');
  const after = await bars(page);
  assert.ok(after.toolbar.top > after.height * 0.85, `the toolbar is in the lower part of the screen (top ${after.toolbar.top} of ${after.height})`);
  assert.ok(Math.abs(after.toolbar.bottom - after.height) < 1, `the toolbar ends at the screen's bottom (${after.toolbar.bottom})`);
  assert.ok(after.counts.bottom <= after.toolbar.top + 0.5, `the count bar is above it (${after.counts.bottom} ≤ ${after.toolbar.top})`);
  assert.ok(after.scroller.top < 1, `the text starts at the top of the screen (${after.scroller.top})`);
  const textHeight = (b) => b.scroller.bottom - b.scroller.top;
  // A pixel taller: the toolbar's line goes, the count bar's line divides the text from both.
  assert.ok(textHeight(after) >= textHeight(before) - 0.5, `the text is at least as tall as with the toolbar at the top (${textHeight(after)} and ${textHeight(before)})`);

  // The More menu opens upward, inside the screen.
  await page.clickButton('More', { within: '.reader-toolbar' });
  const menu = await page.waitFor(() => {
    const m = document.querySelector('#overflow-menu.open');
    return m ? { ...m.getBoundingClientRect().toJSON() } : null;
  }, { message: 'the More menu open' });
  assert.ok(menu.bottom <= after.toolbar.top + 0.5 && menu.top >= 0, `the menu opens above the toolbar (${JSON.stringify(menu)})`);
  await page.key('Escape');

  // A long press opens the definition sheet above both bars.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with the canned definition "house"' });
  const shown = await page.waitFor(() => {
    const popup = window.__e2e.popup();
    const word = window.__e2e.root().querySelector('.hl-word.hl-pressed');
    if (!popup || !word) return null;
    const p = popup.getBoundingClientRect();
    const w = word.getBoundingClientRect();
    // Once the word has been scrolled clear of the sheet.
    if (w.bottom > p.top) return null;
    return { popup: { top: p.top, bottom: p.bottom, left: p.left, right: p.right }, sheet: popup.classList.contains('hl-popup-sheet') };
  }, { message: 'the sheet clear of the pressed word' });
  const now = await bars(page);
  assert.ok(shown.sheet, 'the popup is the phone sheet');
  assert.ok(shown.popup.bottom <= now.counts.top + 0.5, `the sheet sits above the count bar and the toolbar (${shown.popup.bottom} ≤ ${now.counts.top})`);
  assert.ok(shown.popup.top >= 0, `the sheet is inside the screen (${shown.popup.top})`);
  assert.deepEqual(box(now.toolbar), box(after.toolbar), 'the toolbar stays where it was');
}
