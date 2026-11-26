/** The keyboard at desktop size: reaching the toolbar, the contents panel, and review by keys. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
  assert.equal(await activeId(page), 'btn-text', 'Tab moves along the toolbar');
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

  // Focus away from the buttons (a click on the count bar's key hints; the counts are buttons), then Tab starts review and 3 grades the word in focus.
  const bar = await page.evaluate(() => window.__e2e.rect(document.querySelector('#bottom-bar .bottom-bar-hints')));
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

/** Settings, a modal <dialog>, by keyboard: focus moves in, Tab stays in, Escape closes and focus goes back to the opener (or to More when it was a menu item). */
export async function keyboardDialogFocus(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  const inDialog = () => page.evaluate(() => document.activeElement?.closest('dialog[open]') !== null);
  // Past the dialog's last control Tab goes to the browser's own toolbar and from there back into the dialog: never to the page.
  const where = () => page.evaluate(() => {
    const a = document.activeElement;
    if (a?.closest('dialog[open]')) return 'dialog';
    return !document.hasFocus() ? 'browser' : `page: ${a?.outerHTML.slice(0, 80)}`;
  });

  let reached = false;
  for (let i = 0; i < 15 && !reached; i++) {
    await page.key('Tab');
    reached = (await activeId(page)) === 'btn-settings';
  }
  assert.ok(reached, `Tab reaches the Settings button (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog[open]')?.matches(':modal'), { message: 'Enter opened Settings as a modal dialog' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Close', 'focus starts on the close button');
  const visits = [];
  for (let i = 0; i < 40; i++) {
    await page.key('Tab', { shift: i >= 20 });
    visits.push(await where());
    assert.ok(!visits.at(-1).startsWith('page'), `Tab ${i + 1} kept focus off the page behind the dialog (${visits.at(-1)})`);
  }
  assert.ok(visits.indexOf('dialog', visits.indexOf('browser')) > 0, 'after the browser\'s toolbar, Tab came back into the dialog');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('dialog') === null, { message: 'Escape closed Settings' });
  assert.equal(await activeId(page), 'btn-settings', 'focus is back on the Settings button');

  // Opened from an item of the More menu, which closes: focus goes back to More.
  await page.openBook(ctx.books.spanish);
  reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.key('Tab', { shift: true });
    reached = (await activeId(page)) === 'btn-overflow';
  }
  assert.ok(reached, `Shift+Tab reaches More (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'Enter opened the menu' });
  reached = false;
  for (let i = 0; i < 10 && !reached; i++) {
    await page.key('Tab');
    reached = (await activeId(page)) === 'btn-overflow-settings';
  }
  assert.ok(reached, `Tab reaches the menu's Settings item (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'the menu item opened Settings' });
  assert.ok(await inDialog(), 'focus is inside the dialog');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('dialog') === null, { message: 'Escape closed Settings' });
  assert.equal(await activeId(page), 'btn-overflow', 'focus is back on More');
}

/** The page behind a modal dialog is inert, so a toast that appears while Settings is open is shown inside the dialog, where it can be reached. */
export async function dialogShowsToasts(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.clickButton('Settings');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'Settings open' });
  const notEpub = join(await ctx.tempDir(), 'notes.txt');
  writeFileSync(notEpub, 'not a book');
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [notEpub]);
  const shown = await page.waitFor(() => {
    const toast = document.querySelector('dialog[open] .error-toast');
    if (!toast) return null;
    const r = toast.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const pageCopy = document.querySelector('.app > .toast-area');
    return { onTop: toast.contains(hit), pageCopyHidden: getComputedStyle(pageCopy).display === 'none' };
  }, { message: 'the error toast inside the dialog' });
  assert.ok(shown.onTop, 'the toast is drawn above the dialog and takes taps');
  assert.ok(shown.pageCopyHidden, "the page's own copy of the toasts is hidden behind the dialog");
}
