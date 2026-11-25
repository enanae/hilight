/** The keyboard at desktop size: reaching the toolbar, the contents panel, and review by keys. */
import assert from 'node:assert/strict';

const activeId = (page) => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? null);

export async function keyboardToolbarContentsAndReview(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);

  // From the text, Shift+Tab goes back to the toolbar (a plain Tab starts review, see Help); Tab then moves along it.
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.key('Tab', { shift: true });
    reached = (await activeId(page)) === 'btn-toc';
  }
  assert.ok(reached, `Shift+Tab reaches the Contents button (focus is on ${await activeId(page)})`);
  await page.key('Tab');
  assert.equal(await activeId(page), 'btn-mark-known', 'Tab moves along the toolbar');
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-toc');

  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Enter opened the contents' });
  assert.equal(await page.evaluate(() => document.querySelector('#btn-toc').getAttribute('aria-expanded')), 'true');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Escape closed the contents' });
  assert.equal(await activeId(page), 'btn-toc', 'focus is back on the Contents button');

  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: '"t" opened the contents' });
  await page.key('t');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: '"t" closed the contents' });

  // Focus away from the buttons (a click on the count bar), then Tab starts review and 3 grades the word in focus.
  const bar = await page.evaluate(() => window.__e2e.rect(document.querySelector('#bottom-bar .stat-unknown')));
  await page.click(bar.x, bar.y);
  await page.key('Tab');
  const focused = await page.waitFor(() => {
    const f = window.__e2e.root().querySelector('.hl-focused');
    return f ? { index: window.__e2e.words().indexOf(f), level: f.dataset.level, inView: window.__e2e.inView(f) } : null;
  }, { message: 'Tab started review' });
  assert.equal(focused.level, '0');
  assert.ok(focused.inView, 'the word in focus is on screen');
  await page.key('3');
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: '3 made the word known' }, focused.index);
  await page.key('ArrowRight');
  await page.waitFor((i) => {
    const f = window.__e2e.root().querySelector('.hl-focused');
    return f && window.__e2e.words().indexOf(f) > i;
  }, { message: 'the right arrow moved to the next word' }, focused.index);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-focused') === null && document.querySelector('.review-controls') === null, { message: 'Escape left review' });
}
